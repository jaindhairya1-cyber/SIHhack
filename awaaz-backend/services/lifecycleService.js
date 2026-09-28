const db = require("../db");

// Exact 12 allowed statuses
const ALLOWED_STATUSES = [
    "received",
    "under-review",
    "assigned-je",
    "assigned-field",
    "inspection",
    "photo-uploaded",
    "senior-review",
    "completed",
    "feedback-pending",
    "not-satisfied",
    "closed",
    "escalated"
];

// Exact allowed transition map
const TRANSITION_MAP = {
    "received": ["under-review", "escalated"],
    "under-review": ["assigned-je", "escalated"],
    "assigned-je": ["assigned-field", "inspection", "escalated"],
    "assigned-field": ["inspection", "escalated"],
    "inspection": ["photo-uploaded", "escalated"],
    "photo-uploaded": ["senior-review", "inspection"],
    "senior-review": ["completed", "inspection", "escalated"],
    "completed": ["feedback-pending"],
    "feedback-pending": ["closed", "not-satisfied"],
    "not-satisfied": ["under-review", "inspection", "escalated"],
    "escalated": ["under-review", "assigned-je"],
    "closed": [] // Terminal state
};

/**
 * Check if transition from currentStatus to nextStatus is valid
 */
function isValidTransition(currentStatus, nextStatus) {
    if (!currentStatus || !nextStatus) return false;
    const allowedNext = TRANSITION_MAP[currentStatus] || [];
    return allowedNext.includes(nextStatus);
}

/**
 * Check role-specific lifecycle permissions
 * @param {string} role - 'citizen', 'senior', 'je', 'karamchari', 'admin'
 * @param {string} currentStatus
 * @param {string} nextStatus
 * @param {boolean} isAssigned - Whether caller is assigned to this complaint
 * @param {boolean} hasJurisdiction - Whether caller has department/ward jurisdiction
 */
function canRoleTransition(role, currentStatus, nextStatus, isAssigned = false, hasJurisdiction = false) {
    const r = String(role).toLowerCase();

    // Citizen cannot directly use staff status update API
    if (r === "citizen") {
        return false;
    }

    // Admin has full operational authority over valid transitions
    if (r === "admin") {
        return isValidTransition(currentStatus, nextStatus);
    }

    // Karamchari: field work related transitions for assigned complaints only
    if (r === "karamchari") {
        if (!isAssigned) return false;
        // Allowed transitions for field worker:
        // assigned-field -> inspection, escalated
        // inspection -> photo-uploaded, escalated
        if (currentStatus === "assigned-field" && ["inspection", "escalated"].includes(nextStatus)) return true;
        if (currentStatus === "inspection" && ["photo-uploaded", "escalated"].includes(nextStatus)) return true;
        return false;
    }

    // Junior Engineer (JE): technical inspection transitions for assigned complaints only
    if (r === "je") {
        if (!isAssigned) return false;
        // Cannot complete or close
        if (nextStatus === "completed" || nextStatus === "closed") return false;
        if (currentStatus === "assigned-je" && ["assigned-field", "inspection", "escalated"].includes(nextStatus)) return true;
        if (currentStatus === "assigned-field" && ["inspection", "escalated"].includes(nextStatus)) return true;
        if (currentStatus === "inspection" && ["photo-uploaded", "escalated"].includes(nextStatus)) return true;
        if (currentStatus === "photo-uploaded" && ["senior-review", "inspection"].includes(nextStatus)) return true;
        return false;
    }

    // Senior: authorized complaints (assigned OR department/ward jurisdiction)
    if (r === "senior") {
        if (!isAssigned && !hasJurisdiction) return false;
        // Senior can review and approve completed, triage, and reassign
        if (currentStatus === "received" && ["under-review", "escalated"].includes(nextStatus)) return true;
        if (currentStatus === "under-review" && ["assigned-je", "escalated"].includes(nextStatus)) return true;
        if (currentStatus === "photo-uploaded" && ["senior-review", "inspection"].includes(nextStatus)) return true;
        if (currentStatus === "senior-review" && ["completed", "inspection", "escalated"].includes(nextStatus)) return true;
        if (currentStatus === "not-satisfied" && ["under-review", "inspection", "escalated"].includes(nextStatus)) return true;
        if (currentStatus === "escalated" && ["under-review", "assigned-je"].includes(nextStatus)) return true;
        return false;
    }

    return false;
}

/**
 * Record status history safely
 */
function recordStatusHistory(complaintId, status, remark, updatedBy) {
    return new Promise((resolve, reject) => {
        const sql = `
            INSERT INTO complaint_status_history
            (complaint_id, status, remark, updated_by)
            VALUES (?, ?, ?, ?)
        `;
        db.query(sql, [complaintId, status, remark || null, updatedBy || null], (err, result) => {
            if (err) {
                // Check if column is named notes instead of remark
                if (err.code === "ER_BAD_FIELD_ERROR" && err.message.includes("remark")) {
                    const fallbackSql = `
                        INSERT INTO complaint_status_history
                        (complaint_id, status, notes, updated_by)
                        VALUES (?, ?, ?, ?)
                    `;
                    db.query(fallbackSql, [complaintId, status, remark || null, updatedBy || null], (fErr, fRes) => {
                        if (fErr) return reject(fErr);
                        resolve(fRes);
                    });
                    return;
                }
                return reject(err);
            }
            resolve(result);
        });
    });
}

/**
 * Record AI Audit Trail for Emergency Override or other decisions
 */
function recordAuditTrail(complaintId, actorId, auditType, humanDecision, reason) {
    return new Promise((resolve) => {
        const sql = `
            INSERT INTO ai_audit_trail
            (complaint_id, actor_id, audit_type, human_decision, reason)
            VALUES (?, ?, ?, ?, ?)
        `;
        db.query(sql, [complaintId, actorId, auditType, humanDecision, reason], (err, result) => {
            if (err) {
                console.error("❌ Failed to record ai_audit_trail:", err.message);
                return resolve(null);
            }
            resolve(result);
        });
    });
}

/**
 * Create notification for user
 */
function recordNotification(userId, complaintId, title, message) {
    return new Promise((resolve) => {
        if (!userId) return resolve(null);
        const sql = `
            INSERT INTO notifications
            (user_id, complaint_id, title, message)
            VALUES (?, ?, ?, ?)
        `;
        db.query(sql, [userId, complaintId || null, title, message], (err, result) => {
            if (err) {
                console.error("❌ Failed to create notification:", err.message);
                return resolve(null);
            }
            resolve(result);
        });
    });
}

module.exports = {
    ALLOWED_STATUSES,
    TRANSITION_MAP,
    isValidTransition,
    canRoleTransition,
    recordStatusHistory,
    recordAuditTrail,
    recordNotification
};
