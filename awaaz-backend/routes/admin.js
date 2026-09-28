const express = require("express");
const router = express.Router();
const db = require("../db");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");
const {
    ALLOWED_STATUSES,
    isValidTransition,
    recordStatusHistory,
    recordAuditTrail,
    recordNotification
} = require("../services/lifecycleService");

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
// 1. PUT /api/admin/complaints/:id/status — Admin Status Update & Emergency Override
// ============================================================================
router.put("/complaints/:id/status", authMiddleware, roleMiddleware("admin"), async (req, res) => {
    try {
        const complaintId = req.params.id;
        const { status, remark, notes, reason, is_emergency_override } = req.body;
        const user = req.user;

        const targetStatus = status ? String(status).trim().toLowerCase() : null;

        if (!targetStatus || !ALLOWED_STATUSES.includes(targetStatus)) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_STATUS_TRANSITION",
                    message: `Invalid target status '${status}'. Must be one of: ${ALLOWED_STATUSES.join(", ")}`
                }
            });
        }

        // Fetch existing complaint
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
        const currentStatus = complaint.status;

        // Check if Emergency Override is requested
        if (is_emergency_override === true || is_emergency_override === "true") {
            const overrideReason = reason ? String(reason).trim() : (remark || notes || "").trim();

            if (!overrideReason) {
                return res.status(400).json({
                    success: false,
                    error: {
                        code: "VALIDATION_ERROR",
                        message: "Emergency override requires a non-empty reason."
                    }
                });
            }

            // Bypass normal state transition graph ONLY for emergency override
            await queryAsync(
                "UPDATE complaints SET status = ?, updated_at = NOW() WHERE id = ?",
                [targetStatus, complaintId]
            );

            // Record status history with emergency override remark
            const historyRemark = `[EMERGENCY OVERRIDE] ${overrideReason}`;
            await recordStatusHistory(complaintId, targetStatus, historyRemark, user.id);

            // Record in ai_audit_trail with action_type = STATUS_OVERRIDE
            await recordAuditTrail(
                complaintId,
                user.id,
                "STATUS_OVERRIDE",
                targetStatus,
                overrideReason
            );

            // Notify citizen of the operational update
            await recordNotification(
                complaint.citizen_id,
                complaintId,
                "Emergency Operational Update",
                `Grievance ${complaint.complaint_number} has been updated to '${targetStatus}' by Municipal Administration.`
            );

            return res.status(200).json({
                success: true,
                data: {
                    id: complaintId,
                    status: targetStatus,
                    previous_status: currentStatus,
                    is_emergency_override: true,
                    reason: overrideReason
                },
                message: "Emergency status override executed successfully."
            });
        }

        // Normal Admin Status Transition (must follow state machine)
        if (!isValidTransition(currentStatus, targetStatus)) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_STATUS_TRANSITION",
                    message: `Invalid status transition from '${currentStatus}' to '${targetStatus}'.`
                }
            });
        }

        const statusRemark = remark || notes || "Status updated by Admin.";

        await queryAsync(
            "UPDATE complaints SET status = ?, updated_at = NOW() WHERE id = ?",
            [targetStatus, complaintId]
        );

        await recordStatusHistory(complaintId, targetStatus, statusRemark, user.id);

        // Special handling: when moving to completed, auto-queue feedback-pending
        let finalStatus = targetStatus;
        if (targetStatus === "completed") {
            finalStatus = "feedback-pending";
            await queryAsync("UPDATE complaints SET status = 'feedback-pending', updated_at = NOW() WHERE id = ?", [complaintId]);
            await recordStatusHistory(complaintId, "feedback-pending", "Grievance completed; awaiting citizen feedback.", user.id);
            await recordNotification(
                complaint.citizen_id,
                complaintId,
                "Feedback Requested",
                `Work for grievance ${complaint.complaint_number} has been completed. Please share your feedback rating.`
            );
        } else {
            await recordNotification(
                complaint.citizen_id,
                complaintId,
                "Grievance Status Updated",
                `Grievance ${complaint.complaint_number} status updated to '${targetStatus}'.`
            );
        }

        return res.status(200).json({
            success: true,
            data: {
                id: complaintId,
                status: finalStatus,
                previous_status: currentStatus
            },
            message: "Complaint status updated successfully."
        });
    } catch (error) {
        console.error("❌ Error in PUT /api/admin/complaints/:id/status:", error);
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
// 2. POST /api/admin/complaints/:id/assign — Admin Assignment Endpoint
// ============================================================================
router.post("/complaints/:id/assign", authMiddleware, roleMiddleware("admin"), async (req, res) => {
    try {
        const complaintId = req.params.id;
        const { assigned_to, assignment_type, notes } = req.body;
        const user = req.user;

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
        const complaintRows = await queryAsync(
            "SELECT id, citizen_id, department_id, complaint_number, status FROM complaints WHERE id = ?",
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

        // 2. Fetch target staff user from database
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

        // Must only accept senior, je, karamchari, admin (citizens cannot be assigned)
        const allowedStaffRoles = ["senior", "je", "karamchari", "admin"];
        if (!allowedStaffRoles.includes(targetRole) || targetRole === "citizen") {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_STAFF_ROLE",
                    message: "Target user is not an authorized staff member (citizens cannot be assigned)."
                }
            });
        }

        // Inactive staff check
        if (!target.is_active) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INACTIVE_STAFF_ASSIGNMENT",
                    message: "Cannot assign an inactive staff member."
                }
            });
        }

        // Unconfirmed staff check
        if (!target.is_role_confirmed) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "UNCONFIRMED_STAFF_ASSIGNMENT",
                    message: "Cannot assign an unconfirmed staff member."
                }
            });
        }

        // Same department check where applicable (unless target is system admin)
        if (targetRole !== "admin" && complaint.department_id && target.department_id &&
            String(complaint.department_id) !== String(target.department_id)) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "DEPARTMENT_MISMATCH",
                    message: "Target staff member belongs to a different department."
                }
            });
        }

        // 3. State transition rules during assignment
        let nextStatus = complaint.status;

        if (targetRole === "je") {
            if (complaint.status === "under-review") {
                nextStatus = "assigned-je";
            } else if (complaint.status === "assigned-je") {
                nextStatus = "assigned-je"; // Reassignment
            } else {
                return res.status(400).json({
                    success: false,
                    error: {
                        code: "INVALID_STATUS_TRANSITION",
                        message: `Cannot assign Junior Engineer while complaint is in status '${complaint.status}'. Status must be 'under-review'.`
                    }
                });
            }
        } else if (targetRole === "karamchari") {
            if (["under-review", "assigned-je"].includes(complaint.status)) {
                nextStatus = "assigned-field";
            } else if (complaint.status === "assigned-field") {
                nextStatus = "assigned-field"; // Reassignment
            } else {
                return res.status(400).json({
                    success: false,
                    error: {
                        code: "INVALID_STATUS_TRANSITION",
                        message: `Cannot assign Karamchari while complaint is in status '${complaint.status}'. Status must be 'under-review' or 'assigned-je'.`
                    }
                });
            }
        } else if (targetRole === "senior") {
            if (complaint.status === "received") {
                nextStatus = "under-review";
            }
        }

        // 4. Record assignment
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

        // 5. Update complaint status if it changed
        if (nextStatus !== complaint.status) {
            await queryAsync("UPDATE complaints SET status = ?, updated_at = NOW() WHERE id = ?", [nextStatus, complaintId]);
            const historyRemark = `Assigned to ${target.name} (${target.role}) by Admin. Type: ${cleanType}. ${notes || ""}`;
            await recordStatusHistory(complaintId, nextStatus, historyRemark, user.id);
        }

        // 6. Record notifications
        await recordNotification(
            target.id,
            complaintId,
            "New Grievance Assignment",
            `You have been assigned grievance ${complaint.complaint_number} as ${cleanType} by Admin.`
        );

        await recordNotification(
            complaint.citizen_id,
            complaintId,
            "Staff Assigned",
            `Grievance ${complaint.complaint_number} has been assigned to ${target.name}.`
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
            message: "Complaint assigned successfully by Admin."
        });
    } catch (error) {
        console.error("❌ Error in POST /api/admin/complaints/:id/assign:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "Failed to assign complaint."
            }
        });
    }
});

module.exports = router;
