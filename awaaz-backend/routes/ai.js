const express = require("express");
const router = express.Router();
const db = require("../db");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");
const geminiService = require("../services/geminiService");
const duplicateService = require("../services/duplicateService");

function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

/**
 * Access control helper: ensure user has rights to view/act on this complaint
 */
async function canUserAccessComplaint(user, complaint) {
    const role = String(user.role).toLowerCase();

    // Citizen can only access their own complaint
    if (role === "citizen") {
        return String(complaint.citizen_id) === String(user.id);
    }

    // Admin has global access
    if (role === "admin") {
        return true;
    }

    // Karamchari & JE: strictly assigned complaints only
    if (role === "karamchari" || role === "je") {
        const assignments = await queryAsync(
            "SELECT id FROM complaint_assignments WHERE complaint_id = ? AND officer_id = ? LIMIT 1",
            [complaint.id, user.id]
        );
        return assignments.length > 0;
    }

    // Senior: assigned or same department
    if (role === "senior") {
        const assignments = await queryAsync(
            "SELECT id FROM complaint_assignments WHERE complaint_id = ? AND officer_id = ? LIMIT 1",
            [complaint.id, user.id]
        );
        if (assignments.length > 0) return true;
        if (user.department_id && complaint.department_id && String(user.department_id) === String(complaint.department_id)) {
            return true;
        }
        return false;
    }

    return false;
}

// ============================================================================
// 1. GET /api/ai/analysis/:complaintId — Get AI analysis for a complaint
// ============================================================================
router.get("/analysis/:complaintId", authMiddleware, async (req, res) => {
    try {
        const complaintId = req.params.complaintId;

        const complaints = await queryAsync(
            "SELECT id, citizen_id, department_id, status FROM complaints WHERE id = ?",
            [complaintId]
        );

        if (complaints.length === 0) {
            return res.status(404).json({
                success: false,
                error: { code: "NOT_FOUND", message: "Complaint not found." }
            });
        }

        const complaint = complaints[0];
        const hasAccess = await canUserAccessComplaint(req.user, complaint);
        if (!hasAccess) {
            return res.status(403).json({
                success: false,
                error: { code: "FORBIDDEN", message: "You are not authorized to view AI analysis for this complaint." }
            });
        }

        const analyses = await queryAsync(
            "SELECT * FROM ai_analysis WHERE complaint_id = ? ORDER BY id DESC LIMIT 1",
            [complaintId]
        );

        if (analyses.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No AI analysis available for this complaint."
            });
        }

        return res.status(200).json({
            success: true,
            data: analyses[0]
        });

    } catch (error) {
        console.error("❌ Error in GET /api/ai/analysis/:complaintId:", error);
        return res.status(500).json({
            success: false,
            error: { code: "SERVER_ERROR", message: "Failed to retrieve AI analysis." }
        });
    }
});

// ============================================================================
// 2. POST /api/ai/analyze/:complaintId — Trigger on-demand AI triage analysis
// ============================================================================
router.post("/analyze/:complaintId", authMiddleware, async (req, res) => {
    try {
        const complaintId = req.params.complaintId;

        const complaints = await queryAsync(
            `SELECT c.*, d.name AS department_name
             FROM complaints c
             LEFT JOIN departments d ON c.department_id = d.id
             WHERE c.id = ?`,
            [complaintId]
        );

        if (complaints.length === 0) {
            return res.status(404).json({
                success: false,
                error: { code: "NOT_FOUND", message: "Complaint not found." }
            });
        }

        const complaint = complaints[0];
        const hasAccess = await canUserAccessComplaint(req.user, complaint);
        if (!hasAccess) {
            return res.status(403).json({
                success: false,
                error: { code: "FORBIDDEN", message: "You are not authorized to analyze this complaint." }
            });
        }

        // Run Gemini analysis safely
        const result = await geminiService.analyzeComplaint(complaint);

        // Also run duplicate check asynchronously
        duplicateService.checkDuplicates(complaint).catch(err => {
            console.error("Async duplicate check error:", err.message);
        });

        if (!result.success) {
            return res.status(502).json({
                success: false,
                error: {
                    code: "AI_SERVICE_UNAVAILABLE",
                    message: result.error || "AI service is currently unavailable. Core complaint lifecycle is unaffected."
                }
            });
        }

        return res.status(200).json({
            success: true,
            data: result.data,
            message: "Complaint analyzed successfully."
        });

    } catch (error) {
        console.error("❌ Error in POST /api/ai/analyze/:complaintId:", error);
        return res.status(500).json({
            success: false,
            error: { code: "SERVER_ERROR", message: "Failed to execute AI analysis." }
        });
    }
});

// ============================================================================
// 3. GET /api/ai/recommendations — Staff/Admin Supervisory Recommendations
// ============================================================================
router.get("/recommendations", authMiddleware, roleMiddleware("admin", "senior", "je", "karamchari"), async (req, res) => {
    try {
        const role = String(req.user.role).toLowerCase();
        let sql = `
            SELECT r.*, c.complaint_number, c.title AS complaint_title, d.name AS department_name
            FROM ai_recommendations r
            LEFT JOIN complaints c ON r.complaint_id = c.id
            LEFT JOIN departments d ON r.department_id = d.id
        `;
        const params = [];

        // Scoped to staff member's department if not admin
        if (role !== "admin" && req.user.department_id) {
            sql += ` WHERE (r.department_id = ? OR r.department_id IS NULL)`;
            params.push(req.user.department_id);
        }

        sql += ` ORDER BY r.id DESC LIMIT 50`;

        const results = await queryAsync(sql, params);

        return res.status(200).json({
            success: true,
            data: results
        });

    } catch (error) {
        console.error("❌ Error in GET /api/ai/recommendations:", error);
        return res.status(500).json({
            success: false,
            error: { code: "SERVER_ERROR", message: "Failed to fetch AI recommendations." }
        });
    }
});

// ============================================================================
// 4. GET /api/ai/duplicates/:complaintId — Staff/Admin Duplicate Detections
// ============================================================================
router.get("/duplicates/:complaintId", authMiddleware, roleMiddleware("admin", "senior", "je", "karamchari"), async (req, res) => {
    try {
        const complaintId = req.params.complaintId;

        const sql = `
            SELECT dd.*,
                   c.complaint_number AS candidate_number,
                   c.title AS candidate_title,
                   c.status AS candidate_status,
                   c.created_at AS candidate_created_at
            FROM duplicate_detections dd
            JOIN complaints c ON dd.candidate_complaint_id = c.id
            WHERE dd.complaint_id = ?
            ORDER BY dd.similarity_score DESC
        `;

        const results = await queryAsync(sql, [complaintId]);

        return res.status(200).json({
            success: true,
            data: results
        });

    } catch (error) {
        console.error("❌ Error in GET /api/ai/duplicates/:complaintId:", error);
        return res.status(500).json({
            success: false,
            error: { code: "SERVER_ERROR", message: "Failed to fetch duplicate detections." }
        });
    }
});

// ============================================================================
// 5. GET /api/ai/photo-verification/:evidenceId — Photo AI Verification Record
// ============================================================================
router.get("/photo-verification/:evidenceId", authMiddleware, async (req, res) => {
    try {
        const evidenceId = req.params.evidenceId;

        const evidence = await queryAsync(
            `SELECT ce.*, c.citizen_id, c.department_id
             FROM complaint_evidence ce
             JOIN complaints c ON ce.complaint_id = c.id
             WHERE ce.id = ?`,
            [evidenceId]
        );

        if (evidence.length === 0) {
            return res.status(404).json({
                success: false,
                error: { code: "NOT_FOUND", message: "Evidence record not found." }
            });
        }

        const ev = evidence[0];
        const hasAccess = await canUserAccessComplaint(req.user, {
            id: ev.complaint_id,
            citizen_id: ev.citizen_id,
            department_id: ev.department_id
        });

        if (!hasAccess) {
            return res.status(403).json({
                success: false,
                error: { code: "FORBIDDEN", message: "Not authorized to view photo verification for this evidence." }
            });
        }

        const verifications = await queryAsync(
            "SELECT * FROM photo_verifications WHERE evidence_id = ? ORDER BY id DESC LIMIT 1",
            [evidenceId]
        );

        if (verifications.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No photo verification recorded for this evidence."
            });
        }

        return res.status(200).json({
            success: true,
            data: verifications[0]
        });

    } catch (error) {
        console.error("❌ Error in GET /api/ai/photo-verification/:evidenceId:", error);
        return res.status(500).json({
            success: false,
            error: { code: "SERVER_ERROR", message: "Failed to fetch photo verification." }
        });
    }
});

// ============================================================================
// 6. GET /api/ai/audit/:complaintId — Audit Trail (Admin / Senior only)
// ============================================================================
router.get("/audit/:complaintId", authMiddleware, roleMiddleware("admin", "senior"), async (req, res) => {
    try {
        const complaintId = req.params.complaintId;

        const records = await queryAsync(
            `SELECT a.*, u.name AS actor_name, u.role AS actor_role
             FROM ai_audit_trail a
             LEFT JOIN users u ON a.actor_id = u.id
             WHERE a.complaint_id = ?
             ORDER BY a.created_at ASC`,
            [complaintId]
        );

        return res.status(200).json({
            success: true,
            data: records
        });

    } catch (error) {
        console.error("❌ Error in GET /api/ai/audit/:complaintId:", error);
        return res.status(500).json({
            success: false,
            error: { code: "SERVER_ERROR", message: "Failed to fetch AI audit trail." }
        });
    }
});

module.exports = router;
