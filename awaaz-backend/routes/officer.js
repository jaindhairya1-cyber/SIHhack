const express = require("express");
const router = express.Router();
const db = require("../db");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");
const { handleUpload } = require("../middleware/uploadMiddleware");
const {
    isValidTransition,
    canRoleTransition,
    recordStatusHistory,
    recordNotification
} = require("../services/lifecycleService");
const geminiService = require("../services/geminiService");

// Helper: Promise wrapper for db.query
function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

// ============================================================================
// 0. GET /api/officer/staff — Active Confirmed Officers List for Assignment
// ============================================================================
router.get("/staff", authMiddleware, roleMiddleware("senior", "je", "admin"), async (req, res) => {
    try {
        const sql = `
            SELECT u.id, u.name, u.role, u.department_id, u.designation, u.ward_zone, u.email,
                   d.name AS department_name, d.code AS department_code
            FROM users u
            LEFT JOIN departments d ON u.department_id = d.id
            WHERE u.role IN ('senior', 'je', 'karamchari')
              AND u.is_active = TRUE
              AND u.is_role_confirmed = TRUE
            ORDER BY u.name ASC
        `;
        const staff = await queryAsync(sql);
        return res.status(200).json({
            success: true,
            data: staff,
            message: "Staff list fetched successfully."
        });
    } catch (error) {
        console.error("❌ Error in GET /api/officer/staff:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to fetch staff list."
            }
        });
    }
});

// ============================================================================
// 1. GET /api/officer/complaints — Scoped Complaints List
// ============================================================================
router.get("/complaints", authMiddleware, roleMiddleware("senior", "je", "karamchari", "admin"), async (req, res) => {
    try {
        const user = req.user;
        const role = String(user.role).toLowerCase();

        let sql;
        let params = [];

        if (role === "admin") {
            sql = `
                SELECT c.*, d.name AS department_name, d.code AS department_code, u.name AS citizen_name
                FROM complaints c
                JOIN departments d ON c.department_id = d.id
                JOIN users u ON c.citizen_id = u.id
                ORDER BY c.created_at DESC
            `;
        } else if (role === "senior") {
            sql = `
                SELECT DISTINCT c.*, d.name AS department_name, d.code AS department_code, u.name AS citizen_name
                FROM complaints c
                JOIN departments d ON c.department_id = d.id
                JOIN users u ON c.citizen_id = u.id
                LEFT JOIN complaint_assignments ca ON c.id = ca.complaint_id
                WHERE ca.officer_id = ? OR c.department_id = ?
                ORDER BY c.created_at DESC
            `;
            params = [user.id, user.department_id || 0];
        } else {
            // JE and Karamchari: strictly assigned complaints
            sql = `
                SELECT DISTINCT c.*, d.name AS department_name, d.code AS department_code, u.name AS citizen_name
                FROM complaints c
                JOIN departments d ON c.department_id = d.id
                JOIN users u ON c.citizen_id = u.id
                JOIN complaint_assignments ca ON c.id = ca.complaint_id
                WHERE ca.officer_id = ?
                ORDER BY c.created_at DESC
            `;
            params = [user.id];
        }

        const complaints = await queryAsync(sql, params);

        return res.status(200).json({
            success: true,
            data: complaints,
            message: "Officer complaints fetched successfully."
        });
    } catch (error) {
        console.error("❌ Error in GET /api/officer/complaints:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to fetch complaints."
            }
        });
    }
});

// ============================================================================
// 2. GET /api/officer/complaints/:id — Single Complaint Detail for Staff
// ============================================================================
router.get("/complaints/:id", authMiddleware, roleMiddleware("senior", "je", "karamchari", "admin"), async (req, res) => {
    try {
        const complaintId = req.params.id;
        const user = req.user;
        const role = String(user.role).toLowerCase();

        const complaintRows = await queryAsync(
            `SELECT c.*, d.name AS department_name, d.code AS department_code,
                    u.name AS citizen_name, u.phone AS citizen_phone
             FROM complaints c
             JOIN departments d ON c.department_id = d.id
             JOIN users u ON c.citizen_id = u.id
             WHERE c.id = ?`,
            [complaintId]
        );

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

        // Access check
        if (role !== "admin") {
            const assignments = await queryAsync(
                "SELECT id FROM complaint_assignments WHERE complaint_id = ? AND officer_id = ?",
                [complaintId, user.id]
            );
            const isAssigned = assignments.length > 0;
            const hasJurisdiction = role === "senior" && user.department_id && String(user.department_id) === String(complaint.department_id);

            if (!isAssigned && !hasJurisdiction) {
                return res.status(403).json({
                    success: false,
                    error: {
                        code: "FORBIDDEN",
                        message: "You are not authorized to view this complaint."
                    }
                });
            }
        }

        // Fetch evidence, history, and assignments
        const evidence = await queryAsync(
            `SELECT ce.*, pv.status AS photo_ai_status, pv.confidence_score AS photo_ai_confidence, pv.result_message AS photo_ai_message
             FROM complaint_evidence ce
             LEFT JOIN photo_verifications pv ON ce.id = pv.evidence_id
             WHERE ce.complaint_id = ?
             ORDER BY ce.id ASC`,
            [complaintId]
        );
        const history = await queryAsync("SELECT * FROM complaint_status_history WHERE complaint_id = ? ORDER BY created_at ASC", [complaintId]);
        const assignments = await queryAsync(
            `SELECT ca.*, u.name AS officer_name, u.role AS officer_role
             FROM complaint_assignments ca
             JOIN users u ON ca.officer_id = u.id
             WHERE ca.complaint_id = ?
             ORDER BY ca.assigned_at DESC, ca.id DESC`,
            [complaintId]
        );

        return res.status(200).json({
            success: true,
            data: {
                complaint,
                evidence,
                history,
                assignments
            },
            message: "Complaint details fetched successfully."
        });
    } catch (error) {
        console.error("❌ Error in GET /api/officer/complaints/:id:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to fetch complaint details."
            }
        });
    }
});

// ============================================================================
// 3. PUT /api/officer/complaints/:id/status — Update Status with Role Guard
// ============================================================================
router.put("/complaints/:id/status", authMiddleware, roleMiddleware("senior", "je", "karamchari"), async (req, res) => {
    try {
        const complaintId = req.params.id;
        const { status, remark, notes, is_emergency_override } = req.body;
        const targetStatus = status ? String(status).trim().toLowerCase() : null;
        const statusRemark = remark || notes || "Status updated by staff.";
        const user = req.user;
        const role = String(user.role).toLowerCase();

        // Non-admin emergency override must be rejected
        if (is_emergency_override === true || is_emergency_override === "true") {
            return res.status(403).json({
                success: false,
                error: {
                    code: "FORBIDDEN",
                    message: "Emergency status override is strictly restricted to Admin."
                }
            });
        }

        if (!targetStatus) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Target status is required."
                }
            });
        }

        // Fetch complaint
        const rows = await queryAsync("SELECT id, citizen_id, department_id, complaint_number, status FROM complaints WHERE id = ?", [complaintId]);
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
        const currentStatus = complaint.status;

        // 1. Validate state machine transition graph
        if (!isValidTransition(currentStatus, targetStatus)) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_STATUS_TRANSITION",
                    message: `Invalid status transition from '${currentStatus}' to '${targetStatus}'.`
                }
            });
        }

        // 2. Check assignment and jurisdiction
        const assignmentRows = await queryAsync(
            "SELECT id FROM complaint_assignments WHERE complaint_id = ? AND officer_id = ?",
            [complaintId, user.id]
        );
        const isAssigned = assignmentRows.length > 0;
        const hasJurisdiction = (role === "senior") && user.department_id && (String(user.department_id) === String(complaint.department_id));

        // 3. Validate role-specific lifecycle permissions
        const permitted = canRoleTransition(role, currentStatus, targetStatus, isAssigned, hasJurisdiction);

        if (!permitted) {
            return res.status(403).json({
                success: false,
                error: {
                    code: "FORBIDDEN",
                    message: `Role '${role}' is not authorized to transition complaint from '${currentStatus}' to '${targetStatus}'.`
                }
            });
        }

        // 4. Perform transition
        await queryAsync("UPDATE complaints SET status = ?, updated_at = NOW() WHERE id = ?", [targetStatus, complaintId]);
        await recordStatusHistory(complaintId, targetStatus, statusRemark, user.id);

        // Notify citizen
        await recordNotification(
            complaint.citizen_id,
            complaintId,
            "Grievance Status Updated",
            `Grievance ${complaint.complaint_number} status updated to '${targetStatus}'.`
        );

        // Special handling: when senior moves to 'completed', auto-queue 'feedback-pending'
        if (targetStatus === "completed") {
            await queryAsync("UPDATE complaints SET status = 'feedback-pending', updated_at = NOW() WHERE id = ?", [complaintId]);
            await recordStatusHistory(complaintId, "feedback-pending", "Grievance completed; awaiting citizen feedback.", user.id);
            await recordNotification(
                complaint.citizen_id,
                complaintId,
                "Feedback Requested",
                `Work for grievance ${complaint.complaint_number} has been completed. Please share your feedback rating.`
            );
        }

        return res.status(200).json({
            success: true,
            data: {
                id: complaintId,
                status: targetStatus === "completed" ? "feedback-pending" : targetStatus,
                previous_status: currentStatus
            },
            message: "Complaint status updated successfully."
        });
    } catch (error) {
        console.error("❌ Error in PUT /api/officer/complaints/:id/status:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to update complaint status."
            }
        });
    }
});

// ============================================================================
// 4. POST /api/officer/complaints/:id/assign — Staff Assignment Endpoint
// ============================================================================
router.post("/complaints/:id/assign", authMiddleware, roleMiddleware("senior", "je"), async (req, res) => {
    try {
        const complaintId = req.params.id;
        const { assigned_to, assignment_type, notes } = req.body;
        const user = req.user;
        const callerRole = String(user.role).toLowerCase();

        if (!assigned_to) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "assigned_to target user ID is required."
                }
            });
        }

        // 1. Fetch complaint
        const complaintRows = await queryAsync("SELECT id, citizen_id, department_id, complaint_number, status FROM complaints WHERE id = ?", [complaintId]);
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

        // 2. Fetch target staff member
        const targetRows = await queryAsync(
            "SELECT id, name, role, department_id, is_active, is_role_confirmed FROM users WHERE id = ?",
            [assigned_to]
        );

        if (targetRows.length === 0) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_TARGET",
                    message: "Target staff user does not exist."
                }
            });
        }

        const target = targetRows[0];
        const targetRole = String(target.role).toLowerCase();

        // Target must not be citizen
        if (targetRole === "citizen") {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_STAFF_ROLE",
                    message: "Citizens cannot be assigned to complaints."
                }
            });
        }

        // Target active check
        if (!target.is_active) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INACTIVE_STAFF_ASSIGNMENT",
                    message: "Cannot assign an inactive staff member."
                }
            });
        }

        // Target confirmed check
        if (!target.is_role_confirmed) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "UNCONFIRMED_STAFF_ASSIGNMENT",
                    message: "Cannot assign an unconfirmed staff member."
                }
            });
        }

        // Same department check
        if (complaint.department_id && target.department_id && String(complaint.department_id) !== String(target.department_id)) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "DEPARTMENT_MISMATCH",
                    message: "Target staff member belongs to a different department."
                }
            });
        }

        let nextStatus;

        // 3. Senior assignment rules
        if (callerRole === "senior") {
            // Senior must have department authority or be assigned
            if (user.department_id && complaint.department_id && String(user.department_id) !== String(complaint.department_id)) {
                return res.status(403).json({
                    success: false,
                    error: {
                        code: "FORBIDDEN",
                        message: "Senior officers can only assign complaints within their department."
                    }
                });
            }

            if (targetRole === "je") {
                // Complaint must be under-review
                if (complaint.status !== "under-review") {
                    return res.status(400).json({
                        success: false,
                        error: {
                            code: "INVALID_STATUS_TRANSITION",
                            message: `Senior can only assign Junior Engineer when status is 'under-review'. Current status: '${complaint.status}'.`
                        }
                    });
                }
                nextStatus = "assigned-je";
            } else if (targetRole === "karamchari") {
                // Complaint must be under-review or assigned-je
                if (!["under-review", "assigned-je"].includes(complaint.status)) {
                    return res.status(400).json({
                        success: false,
                        error: {
                            code: "INVALID_STATUS_TRANSITION",
                            message: `Senior can only assign Karamchari when status is 'under-review' or 'assigned-je'. Current: '${complaint.status}'.`
                        }
                    });
                }
                nextStatus = "assigned-field";
            } else {
                return res.status(400).json({
                    success: false,
                    error: {
                        code: "INVALID_TARGET_ROLE",
                        message: "Senior can only assign to Junior Engineer or Karamchari."
                    }
                });
            }
        } else if (callerRole === "je") {
            // 4. JE assignment rules: JE -> Karamchari
            // Assigning JE must actually be assigned to the complaint
            const jeAssigned = await queryAsync(
                "SELECT id FROM complaint_assignments WHERE complaint_id = ? AND officer_id = ?",
                [complaintId, user.id]
            );

            if (jeAssigned.length === 0) {
                return res.status(403).json({
                    success: false,
                    error: {
                        code: "FORBIDDEN",
                        message: "You can only assign field workers for complaints assigned to you."
                    }
                });
            }

            if (targetRole !== "karamchari") {
                return res.status(400).json({
                    success: false,
                    error: {
                        code: "INVALID_TARGET_ROLE",
                        message: "Junior Engineers can only assign tasks to Karamchari (field workers)."
                    }
                });
            }

            if (complaint.status !== "assigned-je") {
                return res.status(400).json({
                    success: false,
                    error: {
                        code: "INVALID_STATUS_TRANSITION",
                        message: `JE can only assign Karamchari when status is 'assigned-je'. Current status: '${complaint.status}'.`
                    }
                });
            }

            nextStatus = "assigned-field";
        }

        // 5. Execute assignment
        const allowedTypes = ["PRIMARY", "FIELD_ASSIST", "REVIEWER"];
        const cleanType = (assignment_type && allowedTypes.includes(String(assignment_type).toUpperCase()))
            ? String(assignment_type).toUpperCase()
            : "PRIMARY";

        const assignSql = `
            INSERT INTO complaint_assignments
            (complaint_id, officer_id, assigned_by, assignment_type, notes)
            VALUES (?, ?, ?, ?, ?)
        `;

        const assignResult = await queryAsync(assignSql, [
            complaintId,
            target.id,
            user.id,
            cleanType,
            notes ? String(notes).trim() : null
        ]);

        // 6. Update complaint status
        await queryAsync("UPDATE complaints SET status = ?, updated_at = NOW() WHERE id = ?", [nextStatus, complaintId]);

        // 7. Record status history
        const historyRemark = `Assigned to ${target.name} (${target.role}). Type: ${cleanType}. ${notes || ""}`;
        await recordStatusHistory(complaintId, nextStatus, historyRemark, user.id);

        // 8. Create notifications
        await recordNotification(
            target.id,
            complaintId,
            "New Grievance Assignment",
            `You have been assigned grievance ${complaint.complaint_number} as ${cleanType}.`
        );

        await recordNotification(
            complaint.citizen_id,
            complaintId,
            "Staff Assigned",
            `Grievance ${complaint.complaint_number} has been assigned to a department officer.`
        );

        return res.status(200).json({
            success: true,
            data: {
                assignment_id: assignResult.insertId,
                complaint_id: complaintId,
                assigned_to: target.id,
                target_role: target.role,
                new_status: nextStatus,
                assignment_type: cleanType
            },
            message: "Complaint assigned successfully."
        });
    } catch (error) {
        console.error("❌ Error in POST /api/officer/complaints/:id/assign:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to assign complaint."
            }
        });
    }
});

// ============================================================================
// 5. POST /api/officer/complaints/:id/evidence — Staff Evidence Upload
// ============================================================================
router.post("/complaints/:id/evidence", authMiddleware, roleMiddleware("senior", "je", "karamchari", "admin"), handleUpload("evidence"), async (req, res) => {
    try {
        const complaintId = req.params.id;
        const user = req.user;
        const role = String(user.role).toLowerCase();

        if (!req.file) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Evidence image file is required."
                }
            });
        }

        const rows = await queryAsync("SELECT id, department_id, status FROM complaints WHERE id = ?", [complaintId]);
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

        // Access check
        if (role !== "admin") {
            const assignments = await queryAsync(
                "SELECT id FROM complaint_assignments WHERE complaint_id = ? AND officer_id = ?",
                [complaintId, user.id]
            );
            const isAssigned = assignments.length > 0;
            const hasJurisdiction = (role === "senior") && user.department_id && (String(user.department_id) === String(complaint.department_id));

            if (!isAssigned && !hasJurisdiction) {
                return res.status(403).json({
                    success: false,
                    error: {
                        code: "FORBIDDEN",
                        message: "You are not authorized to upload evidence for this complaint."
                    }
                });
            }
        }

        // Determine evidence stage
        let stage = req.body.stage ? String(req.body.stage).toUpperCase() : "FIELD_INSPECTION";
        const allowedStages = ["FIELD_INSPECTION", "RESOLUTION_PROOF"];

        if (!allowedStages.includes(stage)) {
            stage = "FIELD_INSPECTION";
        }

        // JE is restricted to FIELD_INSPECTION
        if (role === "je" && stage === "RESOLUTION_PROOF") {
            stage = "FIELD_INSPECTION";
        }

        const fileUrl = `/uploads/${req.file.filename}`;

        const insertSql = `
            INSERT INTO complaint_evidence
            (complaint_id, uploaded_by, file_url, file_type, stage)
            VALUES (?, ?, ?, ?, ?)
        `;

        const result = await queryAsync(insertSql, [
            complaintId,
            user.id,
            fileUrl,
            req.file.mimetype,
            stage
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
                        stage: stage
                    });
                } catch (photoErr) {
                    console.error("Async staff photo verification error:", photoErr.message);
                }
            });
        }

        return res.status(201).json({
            success: true,
            data: {
                id: result.insertId,
                complaint_id: complaintId,
                file_url: fileUrl,
                stage: stage
            },
            message: "Staff evidence uploaded successfully."
        });
    } catch (error) {
        console.error("❌ Error in POST /api/officer/complaints/:id/evidence:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to upload staff evidence."
            }
        });
    }
});

module.exports = router;
