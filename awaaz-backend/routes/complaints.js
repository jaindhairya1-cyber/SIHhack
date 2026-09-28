const express = require("express");
const router = express.Router();
const db = require("../db");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");
const { handleUpload } = require("../middleware/uploadMiddleware");
const {
    recordStatusHistory,
    recordNotification
} = require("../services/lifecycleService");
const geminiService = require("../services/geminiService");
const duplicateService = require("../services/duplicateService");

// Helper: Promise wrapper for db.query
function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

/**
 * Check if a staff member has access to view/modify a complaint
 */
async function checkStaffAccess(user, complaint) {
    const role = String(user.role).toLowerCase();

    if (role === "admin") return true;

    // Karamchari & JE: strictly assigned complaints only
    if (role === "karamchari" || role === "je") {
        const assignments = await queryAsync(
            "SELECT id FROM complaint_assignments WHERE complaint_id = ? AND officer_id = ? LIMIT 1",
            [complaint.id, user.id]
        );
        return assignments.length > 0;
    }

    // Senior: assigned complaints OR same department/ward jurisdiction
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
// 1. POST /api/complaints — Create Complaint (Citizen only)
// ============================================================================
router.post("/", authMiddleware, roleMiddleware("citizen"), async (req, res) => {
    try {
        const {
            title,
            description,
            department_id,
            category,
            urgency,
            address,
            ward_zone,
            latitude,
            longitude,
            language,
            priority
        } = req.body;

        if (!title || !description || !department_id) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Title, description, and department are required."
                }
            });
        }

        // Verify department exists
        const depts = await queryAsync("SELECT id, name FROM departments WHERE id = ?", [department_id]);
        if (depts.length === 0) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Invalid department ID."
                }
            });
        }

        const complaintNumber = "CMP-" + Date.now();
        const initialStatus = "received";

        const insertSql = `
            INSERT INTO complaints
            (
                complaint_number, citizen_id, department_id, title, description,
                category, priority, urgency, address, ward_zone,
                latitude, longitude, language, status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        const values = [
            complaintNumber,
            req.user.id,
            department_id,
            title.trim(),
            description.trim(),
            category || "GENERAL",
            priority || "MEDIUM",
            parseInt(urgency, 10) || (String(urgency).toUpperCase() === 'CRITICAL' ? 5 : String(urgency).toUpperCase() === 'HIGH' ? 4 : 2),
            address || null,
            ward_zone || null,
            latitude || null,
            longitude || null,
            language || "en",
            initialStatus
        ];

        const result = await queryAsync(insertSql, values);
        const complaintId = result.insertId;

        // Record initial status history
        await recordStatusHistory(complaintId, initialStatus, "Complaint lodged by citizen.", req.user.id);

        // Record initial notification for citizen
        await recordNotification(
            req.user.id,
            complaintId,
            "Complaint Lodged",
            `Your grievance ${complaintNumber} has been received and queued for review.`
        );

        // Asynchronous non-blocking AI triage & duplicate check
        setImmediate(async () => {
            try {
                await geminiService.analyzeComplaint({
                    id: complaintId,
                    complaint_number: complaintNumber,
                    title,
                    description,
                    category,
                    priority,
                    urgency,
                    address,
                    ward_zone,
                    department_id
                });
                await duplicateService.checkDuplicates({
                    id: complaintId,
                    complaint_number: complaintNumber,
                    title,
                    description,
                    category,
                    department_id,
                    ward_zone,
                    address
                });
            } catch (bgErr) {
                console.error("Background AI triage error:", bgErr.message);
            }
        });

        return res.status(201).json({
            success: true,
            data: {
                id: complaintId,
                complaint_number: complaintNumber,
                status: initialStatus
            },
            message: "Complaint submitted successfully."
        });
    } catch (error) {
        console.error("❌ Error in POST /api/complaints:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to submit complaint."
            }
        });
    }
});

// ============================================================================
// 2. GET /api/my-complaints — Citizen View Own Complaints
// ============================================================================
const myComplaintsHandler = async (req, res) => {
    try {
        const sql = `
            SELECT
                c.id, c.complaint_number, c.title, c.description, c.category,
                c.priority, c.urgency, c.status, c.address, c.ward_zone,
                c.language, c.latitude, c.longitude, c.created_at, c.updated_at,
                d.name AS department_name, d.code AS department_code
            FROM complaints c
            LEFT JOIN departments d ON c.department_id = d.id
            WHERE c.citizen_id = ?
            ORDER BY c.created_at DESC
        `;

        const complaints = await queryAsync(sql, [req.user.id]);

        return res.status(200).json({
            success: true,
            data: complaints,
            message: "Complaints fetched successfully."
        });
    } catch (error) {
        console.error("❌ Error in my-complaints:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to fetch complaints."
            }
        });
    }
};

router.get("/my-complaints", authMiddleware, roleMiddleware("citizen"), myComplaintsHandler);
router.myComplaintsHandler = myComplaintsHandler;

// ============================================================================
// 3. GET /api/complaints/:id — Single Complaint Detail
// ============================================================================
router.get("/:id", authMiddleware, async (req, res) => {
    try {
        const complaintId = req.params.id;

        const sql = `
            SELECT
                c.*,
                d.name AS department_name, d.code AS department_code,
                u.name AS citizen_name, u.phone AS citizen_phone
            FROM complaints c
            JOIN departments d ON c.department_id = d.id
            JOIN users u ON c.citizen_id = u.id
            WHERE c.id = ?
        `;

        const rows = await queryAsync(sql, [complaintId]);

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: {
                    code: "RESOURCE_NOT_FOUND",
                    message: "Complaint not found."
                }
            });
        }

        const complaint = rows[0];
        const userRole = String(req.user.role).toLowerCase();

        // Access check
        if (userRole === "citizen") {
            if (String(complaint.citizen_id) !== String(req.user.id)) {
                return res.status(403).json({
                    success: false,
                    error: {
                        code: "FORBIDDEN",
                        message: "You can only view your own complaints."
                    }
                });
            }
        } else {
            const hasAccess = await checkStaffAccess(req.user, complaint);
            if (!hasAccess) {
                return res.status(403).json({
                    success: false,
                    error: {
                        code: "FORBIDDEN",
                        message: "You are not authorized to view this complaint."
                    }
                });
            }
        }

        // Fetch evidence with photo verification metadata
        const evidence = await queryAsync(
            `SELECT ce.*, pv.status AS photo_ai_status, pv.confidence_score AS photo_ai_confidence, pv.result_message AS photo_ai_message
             FROM complaint_evidence ce
             LEFT JOIN photo_verifications pv ON ce.id = pv.evidence_id
             WHERE ce.complaint_id = ?
             ORDER BY ce.id ASC`,
            [complaintId]
        );
        complaint.evidence = evidence;

        return res.status(200).json({
            success: true,
            data: complaint,
            message: "Complaint details fetched successfully."
        });
    } catch (error) {
        console.error("❌ Error in GET /api/complaints/:id:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to fetch complaint."
            }
        });
    }
});

// ============================================================================
// 4. GET /api/complaints/:id/history — Chronological Status History
// ============================================================================
router.get("/:id/history", authMiddleware, async (req, res) => {
    try {
        const complaintId = req.params.id;

        const complaintRows = await queryAsync("SELECT id, citizen_id, department_id FROM complaints WHERE id = ?", [complaintId]);
        if (complaintRows.length === 0) {
            return res.status(404).json({
                success: false,
                error: {
                    code: "RESOURCE_NOT_FOUND",
                    message: "Complaint not found."
                }
            });
        }

        const complaint = complaintRows[0];
        const userRole = String(req.user.role).toLowerCase();

        // Access check
        if (userRole === "citizen") {
            if (String(complaint.citizen_id) !== String(req.user.id)) {
                return res.status(403).json({
                    success: false,
                    error: {
                        code: "FORBIDDEN",
                        message: "You can only view history for your own complaints."
                    }
                });
            }
        } else {
            const hasAccess = await checkStaffAccess(req.user, complaint);
            if (!hasAccess) {
                return res.status(403).json({
                    success: false,
                    error: {
                        code: "FORBIDDEN",
                        message: "You are not authorized to view this complaint history."
                    }
                });
            }
        }

        const historySql = `
            SELECT
                h.id, h.complaint_id, h.status, 
                COALESCE(h.remark, '') AS remark,
                h.updated_by, h.created_at,
                u.name AS updated_by_name, u.role AS updated_by_role
            FROM complaint_status_history h
            LEFT JOIN users u ON h.updated_by = u.id
            WHERE h.complaint_id = ?
            ORDER BY h.created_at ASC
        `;

        const history = await queryAsync(historySql, [complaintId]);

        return res.status(200).json({
            success: true,
            data: history,
            message: "Complaint history fetched successfully."
        });
    } catch (error) {
        console.error("❌ Error in GET /api/complaints/:id/history:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to fetch complaint history."
            }
        });
    }
});

// ============================================================================
// 5. POST /api/complaints/:id/evidence — Citizen Evidence Upload
// ============================================================================
router.post("/:id/evidence", authMiddleware, roleMiddleware("citizen"), handleUpload("evidence"), async (req, res) => {
    try {
        const complaintId = req.params.id;

        if (!req.file) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Evidence image file is required."
                }
            });
        }

        // Verify complaint belongs to caller
        const rows = await queryAsync("SELECT id, citizen_id, status FROM complaints WHERE id = ?", [complaintId]);
        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: {
                    code: "RESOURCE_NOT_FOUND",
                    message: "Complaint not found."
                }
            });
        }

        const complaint = rows[0];
        if (String(complaint.citizen_id) !== String(req.user.id)) {
            return res.status(403).json({
                success: false,
                error: {
                    code: "FORBIDDEN",
                    message: "You can only upload evidence for your own complaint."
                }
            });
        }

        // Citizen is restricted strictly to INITIAL_LODGE stage
        const requestedStage = req.body.stage ? String(req.body.stage).toUpperCase() : "INITIAL_LODGE";
        if (requestedStage !== "INITIAL_LODGE") {
            return res.status(403).json({
                success: false,
                error: {
                    code: "FORBIDDEN",
                    message: "Citizens can only upload initial lodge evidence."
                }
            });
        }

        const fileUrl = `/uploads/${req.file.filename}`;

        const insertSql = `
            INSERT INTO complaint_evidence
            (complaint_id, uploaded_by, file_url, file_type, stage)
            VALUES (?, ?, ?, ?, 'INITIAL_LODGE')
        `;

        const result = await queryAsync(insertSql, [
            complaintId,
            req.user.id,
            fileUrl,
            req.file.mimetype
        ]);
        const evidenceId = result.insertId;

        // If uploaded file is an eligible image, trigger multimodal photo verification
        if (req.file && req.file.mimetype && req.file.mimetype.startsWith("image/") && req.file.path) {
            setImmediate(async () => {
                try {
                    const fs = require("fs");
                    const imgBuffer = fs.readFileSync(req.file.path);
                    await geminiService.verifyEvidencePhoto(imgBuffer, req.file.mimetype, {
                        complaint_id: complaintId,
                        evidence_id: evidenceId,
                        title: complaint.title,
                        category: complaint.category,
                        stage: "INITIAL_LODGE"
                    });
                } catch (photoErr) {
                    console.error("Async citizen photo verification error:", photoErr.message);
                }
            });
        }

        return res.status(201).json({
            success: true,
            data: {
                id: result.insertId,
                complaint_id: complaintId,
                file_url: fileUrl,
                stage: "INITIAL_LODGE"
            },
            message: "Evidence uploaded successfully."
        });
    } catch (error) {
        console.error("❌ Error in POST /api/complaints/:id/evidence:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to upload evidence."
            }
        });
    }
});

// ============================================================================
// 6. POST /api/complaints/:id/feedback — Citizen Feedback Submission
// ============================================================================
router.post("/:id/feedback", authMiddleware, roleMiddleware("citizen"), async (req, res) => {
    try {
        const complaintId = req.params.id;
        const { rating, comment } = req.body;

        const numRating = Number(rating);
        if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Rating must be an integer between 1 and 5."
                }
            });
        }

        // Verify complaint belongs to citizen
        const rows = await queryAsync(
            "SELECT id, citizen_id, department_id, complaint_number, status FROM complaints WHERE id = ?",
            [complaintId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: {
                    code: "RESOURCE_NOT_FOUND",
                    message: "Complaint not found."
                }
            });
        }

        const complaint = rows[0];

        if (String(complaint.citizen_id) !== String(req.user.id)) {
            return res.status(403).json({
                success: false,
                error: {
                    code: "FORBIDDEN",
                    message: "You can only submit feedback for your own complaint."
                }
            });
        }

        // Feedback allowed only when complaint has reached 'completed' or 'feedback-pending'
        if (!["completed", "feedback-pending"].includes(complaint.status)) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_STATUS_TRANSITION",
                    message: `Feedback can only be submitted when complaint is completed or feedback-pending. Current status: ${complaint.status}.`
                }
            });
        }

        // Check for existing feedback
        const existingFeedback = await queryAsync("SELECT id FROM feedback WHERE complaint_id = ?", [complaintId]);
        if (existingFeedback.length > 0) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "DUPLICATE_FEEDBACK",
                    message: "Feedback has already been submitted for this complaint."
                }
            });
        }

        // Deterministically transition completed -> feedback-pending before processing feedback
        if (complaint.status === "completed") {
            await queryAsync("UPDATE complaints SET status = 'feedback-pending', updated_at = NOW() WHERE id = ?", [complaintId]);
            await recordStatusHistory(complaintId, "feedback-pending", "Auto-transitioned to feedback-pending before citizen feedback.", req.user.id);
        }

        // State machine rule:
        // Rating 1-2 -> not-satisfied
        // Rating 3-5 -> closed
        const nextStatus = (numRating <= 2) ? "not-satisfied" : "closed";

        // Update status and insert feedback
        await queryAsync("UPDATE complaints SET status = ?, updated_at = NOW() WHERE id = ?", [nextStatus, complaintId]);

        // Insert feedback (supports citizen_id column)
        await queryAsync(
            "INSERT INTO feedback (complaint_id, citizen_id, rating, comment) VALUES (?, ?, ?, ?)",
            [complaintId, req.user.id, numRating, comment ? String(comment).trim() : null]
        );

        // Record history
        const remark = `Citizen feedback submitted: ${numRating} star(s). Status moved to ${nextStatus}.`;
        await recordStatusHistory(complaintId, nextStatus, remark, req.user.id);

        // If not-satisfied, notify department / senior
        if (nextStatus === "not-satisfied") {
            await recordNotification(
                req.user.id,
                complaintId,
                "Grievance Re-opened (Unsatisfied)",
                `Your rating of ${numRating}/5 has flagged grievance ${complaint.complaint_number} for supervisory review.`
            );
        } else {
            await recordNotification(
                req.user.id,
                complaintId,
                "Grievance Closed",
                `Thank you for your feedback. Grievance ${complaint.complaint_number} is now formally closed.`
            );
        }

        return res.status(201).json({
            success: true,
            data: {
                complaint_id: complaintId,
                status: nextStatus,
                rating: numRating
            },
            message: "Feedback submitted successfully."
        });
    } catch (error) {
        console.error("❌ Error in POST /api/complaints/:id/feedback:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to submit feedback."
            }
        });
    }
});

module.exports = router;
