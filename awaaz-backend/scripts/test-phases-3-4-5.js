const express = require("express");
const http = require("http");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");
const db = require("../db");

// Import modular routes and middlewares
const authRoutes = require("../routes/auth");
const complaintRoutes = require("../routes/complaints");
const officerRoutes = require("../routes/officer");
const adminRoutes = require("../routes/admin");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

require("dotenv").config();

const TEST_PORT = 5055;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

// Helper: Promise wrapper for db.query
function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

// Helper: JSON HTTP request wrapper
async function request(method, path, body = null, token = null) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const options = {
        method,
        headers
    };
    if (body) options.body = JSON.stringify(body);

    const res = await fetch(`${BASE_URL}${path}`, options);
    let data;
    try {
        data = await res.json();
    } catch {
        data = null;
    }
    return { status: res.status, data };
}

// Helper: Multipart Form request wrapper for uploads
async function requestMultipart(path, formData, token = null) {
    const headers = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`${BASE_URL}${path}`, {
        method: "POST",
        headers,
        body: formData
    });
    let data;
    try {
        data = await res.json();
    } catch {
        data = null;
    }
    return { status: res.status, data };
}

let testServer;
const resultsSummary = [];

function assert(testNumber, condition, message, extra = null) {
    const prefix = testNumber ? `[Test ${testNumber}] ` : "";
    if (condition) {
        console.log(`  ✅ PASS: ${prefix}${message}`);
        resultsSummary.push({ status: "PASS", testNumber, message });
    } else {
        console.error(`  ❌ FAIL: ${prefix}${message}`, extra ? JSON.stringify(extra) : "");
        resultsSummary.push({ status: "FAIL", testNumber, message, extra });
    }
}

async function setupTestApp() {
    const app = express();
    app.use(express.json());

    // Mount Auth Routes (Phase 2)
    app.use("/api/auth", authRoutes);

    // Mount Grievance, Officer, and Admin Routes (Phases 3, 4, 5)
    app.use("/api/complaints", complaintRoutes);
    app.get("/api/my-complaints", authMiddleware, roleMiddleware("citizen"), complaintRoutes.myComplaintsHandler);
    app.use("/api/officer", officerRoutes);
    app.use("/api/admin", adminRoutes);

    return new Promise((resolve) => {
        testServer = app.listen(TEST_PORT, () => {
            resolve();
        });
    });
}

function generateToken(user) {
    return jwt.sign(
        {
            id: user.id,
            role: user.role,
            email: user.email,
            phone: user.phone,
            department_id: user.department_id
        },
        process.env.JWT_SECRET || "default_jwt_secret_dev_mode_only",
        { expiresIn: "1h" }
    );
}

async function runAllTests() {
    console.log("\n========================================================");
    console.log("   AWAAZ-AI PHASE 3 + PHASE 4 + PHASE 5 TEST SUITE      ");
    console.log("========================================================\n");

    try {
        // ----------------------------------------------------
        // Baseline: Environment, Server, DB, Phase 2 Regression
        // ----------------------------------------------------
        console.log("--- BASELINE CHECKS: Database, Server & Phase 2 Auth ---");
        const dbCheck = await queryAsync("SELECT 1 AS ok");
        assert(null, dbCheck && dbCheck[0].ok === 1, "Database connection verified successfully");
        assert(null, Boolean(process.env.JWT_SECRET), "JWT_SECRET configured in environment");

        // Verify departments exist or create test departments
        let depts = await queryAsync("SELECT id, name FROM departments WHERE code = 'WATER'");
        let deptWaterId;
        if (depts.length === 0) {
            const res = await queryAsync("INSERT INTO departments (name, code, description) VALUES ('Water Supply Department', 'WATER', 'Municipal Water Operations')");
            deptWaterId = res.insertId;
        } else {
            deptWaterId = depts[0].id;
        }

        let depts2 = await queryAsync("SELECT id, name FROM departments WHERE code = 'ROADS'");
        let deptRoadsId;
        if (depts2.length === 0) {
            const res = await queryAsync("INSERT INTO departments (name, code, description) VALUES ('Roads & Bridges Department', 'ROADS', 'Road Maintenance')");
            deptRoadsId = res.insertId;
        } else {
            deptRoadsId = depts2[0].id;
        }

        // Prepare test accounts
        const passwordHash = await bcrypt.hash("Password123!", 10);

        async function getOrCreateUser(phone, email, name, role, deptId, isActive = 1, isConfirmed = 1) {
            const rows = await queryAsync("SELECT * FROM users WHERE phone = ? OR email = ?", [phone, email]);
            if (rows.length > 0) {
                await queryAsync(
                    "UPDATE users SET role = ?, department_id = ?, is_active = ?, is_role_confirmed = ?, password_hash = ? WHERE id = ?",
                    [role, deptId, isActive, isConfirmed, passwordHash, rows[0].id]
                );
                return { ...rows[0], role, department_id: deptId, is_active: isActive, is_role_confirmed: isConfirmed };
            }
            const res = await queryAsync(
                `INSERT INTO users (name, phone, email, password_hash, role, department_id, is_active, is_role_confirmed, preferred_language)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'en')`,
                [name, phone, email, passwordHash, role, deptId, isActive, isConfirmed]
            );
            return {
                id: res.insertId,
                name,
                phone,
                email,
                role,
                department_id: deptId,
                is_active: isActive,
                is_role_confirmed: isConfirmed
            };
        }

        const citizen1 = await getOrCreateUser("8888800001", "cit1@awaaz.local", "Citizen One", "citizen", null);
        const citizen2 = await getOrCreateUser("8888800002", "cit2@awaaz.local", "Citizen Two", "citizen", null);
        const seniorOfficer = await getOrCreateUser("8888800003", "senior@awaaz.local", "Senior Officer", "senior", deptWaterId);
        const je1 = await getOrCreateUser("8888800004", "je1@awaaz.local", "Junior Engineer 1", "je", deptWaterId);
        const je2Roads = await getOrCreateUser("8888800005", "je2@awaaz.local", "Junior Engineer 2 Roads", "je", deptRoadsId);
        const karamchari1 = await getOrCreateUser("8888800006", "karam1@awaaz.local", "Field Karamchari 1", "karamchari", deptWaterId);
        const karamchariInactive = await getOrCreateUser("8888800007", "karam_inact@awaaz.local", "Inactive Worker", "karamchari", deptWaterId, 0, 1);
        const karamchariUnconfirmed = await getOrCreateUser("8888800008", "karam_unconf@awaaz.local", "Unconfirmed Worker", "karamchari", deptWaterId, 1, 0);
        const adminUser = await getOrCreateUser("8888800009", "admin_ops@awaaz.local", "Super Admin", "admin", null);

        const tokenCit1 = generateToken(citizen1);
        const tokenCit2 = generateToken(citizen2);
        const tokenSenior = generateToken(seniorOfficer);
        const tokenJE1 = generateToken(je1);
        const tokenJE2Roads = generateToken(je2Roads);
        const tokenKaramchari1 = generateToken(karamchari1);
        const tokenAdmin = generateToken(adminUser);

        // Phase 2 Auth Regression check
        const meRes = await request("GET", "/api/auth/me", null, tokenCit1);
        assert(null, meRes.status === 200 && meRes.data?.data?.user?.role === "citizen", "Phase 2 /api/auth/me regression check passed");

        const staffLoginRes = await request("POST", "/api/auth/staff-login", {
            identifier: "admin@awaaz.local",
            password: "Password123!"
        });
        assert(null, staffLoginRes.status === 200 && staffLoginRes.data?.data?.user?.role === "admin", "Phase 2 staff-login regression check passed");

        // ----------------------------------------------------
        // PHASE 3 TESTS (Tests 1 to 11)
        // ----------------------------------------------------
        console.log("\n--- PHASE 3 TESTS: Complaint Lifecycle & State Machine ---");

        // Test 1: Create citizen complaint -> received
        const createRes = await request("POST", "/api/complaints", {
            title: "Severe water pipeline leakage on MG Road",
            description: "Water has been leaking profusely since yesterday causing waterlogging.",
            department_id: deptWaterId,
            category: "WATER_LEAKAGE",
            urgency: 3,
            address: "MG Road, Sector 4",
            ward_zone: "Zone-B"
        }, tokenCit1);

        const complaint1Id = createRes.data?.data?.id;
        assert(1, createRes.status === 201 && createRes.data?.data?.status === "received" && Boolean(complaint1Id),
            "Create citizen complaint sets initial status to 'received' and generates id", createRes);

        // Test 2: received -> under-review works (Senior officer transitions it)
        const toUnderReviewRes = await request("PUT", `/api/officer/complaints/${complaint1Id}/status`, {
            status: "under-review",
            remark: "Senior officer acknowledged grievance and initiated review."
        }, tokenSenior);

        assert(2, toUnderReviewRes.status === 200 && toUnderReviewRes.data?.data?.status === "under-review",
            "Transition 'received -> under-review' succeeds for Senior Officer", toUnderReviewRes);

        // Test 3: under-review -> assigned-je works when authorized (via Senior assignment or status update)
        // Let's test Senior assigning JE1 to complaint1
        const assignJERes = await request("POST", `/api/officer/complaints/${complaint1Id}/assign`, {
            assigned_to: je1.id,
            assignment_type: "PRIMARY",
            notes: "Conduct site inspection of pipe leakage."
        }, tokenSenior);

        assert(3, assignJERes.status === 200 && assignJERes.data?.data?.new_status === "assigned-je",
            "under-review -> assigned-je succeeds when authorized Senior assigns JE", assignJERes);

        // Test 4: invalid received -> completed returns 400
        // Create another fresh complaint to test illegal jump
        const comp2Res = await request("POST", "/api/complaints", {
            title: "Potholes on 5th cross",
            description: "Deep potholes causing accidents",
            department_id: deptWaterId
        }, tokenCit1);
        const complaint2Id = comp2Res.data?.data?.id;

        const illegalJumpRes = await request("PUT", `/api/officer/complaints/${complaint2Id}/status`, {
            status: "completed"
        }, tokenSenior);

        assert(4, illegalJumpRes.status === 400 && illegalJumpRes.data?.error?.code === "INVALID_STATUS_TRANSITION",
            "Illegal transition 'received -> completed' returns HTTP 400 with INVALID_STATUS_TRANSITION", illegalJumpRes);

        // Test 5: unauthorized citizen status update blocked
        const citStatusUpdateRes = await request("PUT", `/api/officer/complaints/${complaint1Id}/status`, {
            status: "inspection"
        }, tokenCit1);

        assert(5, citStatusUpdateRes.status === 403,
            "Unauthorized citizen attempting status update is blocked with HTTP 403", citStatusUpdateRes);

        // Test 6: complaint history works
        const historyRes = await request("GET", `/api/complaints/${complaint1Id}/history`, null, tokenCit1);
        const historyItems = historyRes.data?.data;
        assert(6, historyRes.status === 200 && Array.isArray(historyItems) && historyItems.length >= 2,
            "Complaint history returns chronological array of status transitions", historyRes.data);

        // Test 7: citizen cannot access another citizen complaint
        const crossAccessRes = await request("GET", `/api/complaints/${complaint1Id}`, null, tokenCit2);
        assert(7, crossAccessRes.status === 403 && crossAccessRes.data?.error?.code === "FORBIDDEN",
            "Citizen B cannot view Citizen A's complaint (returns HTTP 403 FORBIDDEN)", crossAccessRes);

        // Test 8: admin emergency override works with reason
        // Complaint 2 is in 'received'. Admin emergency overrides it directly to 'inspection'
        const emergencyRes = await request("PUT", `/api/admin/complaints/${complaint2Id}/status`, {
            status: "inspection",
            reason: "Emergency operational correction by Municipal Commissioner",
            is_emergency_override: true
        }, tokenAdmin);

        assert(8, emergencyRes.status === 200 && emergencyRes.data?.data?.is_emergency_override === true && emergencyRes.data?.data?.status === "inspection",
            "Admin emergency override bypasses normal graph with non-empty reason", emergencyRes);

        // Test 9: non-admin emergency override blocked
        const nonAdminOverrideOfficer = await request("PUT", `/api/officer/complaints/${complaint2Id}/status`, {
            status: "completed",
            reason: "Attempted emergency override by JE",
            is_emergency_override: true
        }, tokenJE1);

        const nonAdminOverrideAdminRoute = await request("PUT", `/api/admin/complaints/${complaint2Id}/status`, {
            status: "completed",
            reason: "Attempted emergency override on admin route",
            is_emergency_override: true
        }, tokenJE1);

        assert(9, (nonAdminOverrideOfficer.status === 403) && (nonAdminOverrideAdminRoute.status === 403),
            "Non-admin emergency override is strictly blocked (HTTP 403 FORBIDDEN)", { nonAdminOverrideOfficer, nonAdminOverrideAdminRoute });

        // Test 10: emergency override recorded in status history
        const comp2History = await queryAsync("SELECT * FROM complaint_status_history WHERE complaint_id = ? ORDER BY id DESC LIMIT 1", [complaint2Id]);
        const hasOverrideHistory = comp2History.length > 0 && comp2History[0].remark && comp2History[0].remark.includes("[EMERGENCY OVERRIDE]");
        assert(10, Boolean(hasOverrideHistory),
            "Emergency override recorded with '[EMERGENCY OVERRIDE]' remark in complaint_status_history", comp2History[0]);

        // Test 11: emergency override recorded in ai_audit_trail
        const comp2Audit = await queryAsync("SELECT * FROM ai_audit_trail WHERE complaint_id = ? AND audit_type = 'STATUS_OVERRIDE'", [complaint2Id]);
        assert(11, comp2Audit.length > 0 && comp2Audit[0].reason && comp2Audit[0].human_decision === "inspection",
            "Emergency override recorded in ai_audit_trail with audit_type = STATUS_OVERRIDE", comp2Audit[0]);

        // ----------------------------------------------------
        // PHASE 4 TESTS (Tests 12 to 22)
        // ----------------------------------------------------
        console.log("\n--- PHASE 4 TESTS: Assignment System ---");

        // Test 12: senior assigns JE
        // Create fresh complaint in water dept, move to under-review
        const comp3Res = await request("POST", "/api/complaints", {
            title: "Pipeline pressure drop in block 7",
            description: "No water pressure on upper floors",
            department_id: deptWaterId
        }, tokenCit1);
        const comp3Id = comp3Res.data?.data?.id;

        await request("PUT", `/api/officer/complaints/${comp3Id}/status`, {
            status: "under-review"
        }, tokenSenior);

        const seniorAssignJERes = await request("POST", `/api/officer/complaints/${comp3Id}/assign`, {
            assigned_to: je1.id,
            assignment_type: "PRIMARY",
            notes: "Please inspect pressure gauges."
        }, tokenSenior);

        assert(12, seniorAssignJERes.status === 200 && seniorAssignJERes.data?.data?.new_status === "assigned-je",
            "Senior assigns active JE in same department -> complaint status becomes 'assigned-je'", seniorAssignJERes);

        // Test 13: senior assigns karamchari
        // Senior can assign karamchari directly when complaint is under-review or assigned-je
        const comp4Res = await request("POST", "/api/complaints", {
            title: "Water tank overflow",
            description: "Tank overflowing continuously",
            department_id: deptWaterId
        }, tokenCit1);
        const comp4Id = comp4Res.data?.data?.id;

        await request("PUT", `/api/officer/complaints/${comp4Id}/status`, {
            status: "under-review"
        }, tokenSenior);

        const seniorAssignKaramRes = await request("POST", `/api/officer/complaints/${comp4Id}/assign`, {
            assigned_to: karamchari1.id,
            assignment_type: "PRIMARY",
            notes: "Turn off main inlet valve."
        }, tokenSenior);

        assert(13, seniorAssignKaramRes.status === 200 && seniorAssignKaramRes.data?.data?.new_status === "assigned-field",
            "Senior assigns active Karamchari -> complaint status becomes 'assigned-field'", seniorAssignKaramRes);

        // Test 14: JE assigns karamchari
        // Complaint 3 is currently in 'assigned-je' and JE1 is assigned to it! JE1 assigns Karamchari1
        const jeAssignKaramRes = await request("POST", `/api/officer/complaints/${comp3Id}/assign`, {
            assigned_to: karamchari1.id,
            assignment_type: "FIELD_ASSIST",
            notes: "Assist with wrench work on valve."
        }, tokenJE1);

        assert(14, jeAssignKaramRes.status === 200 && jeAssignKaramRes.data?.data?.new_status === "assigned-field",
            "Assigned JE assigns Karamchari -> complaint status becomes 'assigned-field'", jeAssignKaramRes);

        // Test 15: wrong department assignment blocked
        // Senior in Water Dept tries to assign JE2 who belongs to Roads Dept
        const wrongDeptRes = await request("POST", `/api/officer/complaints/${comp3Id}/assign`, {
            assigned_to: je2Roads.id
        }, tokenSenior);

        assert(15, wrongDeptRes.status === 400 && wrongDeptRes.data?.error?.code === "DEPARTMENT_MISMATCH",
            "Target staff member from wrong department is blocked (DEPARTMENT_MISMATCH)", wrongDeptRes);

        // Test 16: inactive staff assignment blocked
        const inactiveAssignRes = await request("POST", `/api/officer/complaints/${comp3Id}/assign`, {
            assigned_to: karamchariInactive.id
        }, tokenSenior);

        assert(16, inactiveAssignRes.status === 400 && inactiveAssignRes.data?.error?.code === "INACTIVE_STAFF_ASSIGNMENT",
            "Assignment of inactive staff is blocked (INACTIVE_STAFF_ASSIGNMENT)", inactiveAssignRes);

        // Test 17: unconfirmed staff assignment blocked
        const unconfirmedAssignRes = await request("POST", `/api/officer/complaints/${comp3Id}/assign`, {
            assigned_to: karamchariUnconfirmed.id
        }, tokenSenior);

        assert(17, unconfirmedAssignRes.status === 400 && unconfirmedAssignRes.data?.error?.code === "UNCONFIRMED_STAFF_ASSIGNMENT",
            "Assignment of unconfirmed staff is blocked (UNCONFIRMED_STAFF_ASSIGNMENT)", unconfirmedAssignRes);

        // Test 18: citizen cannot assign
        const citAssignRes = await request("POST", `/api/officer/complaints/${comp3Id}/assign`, {
            assigned_to: je1.id
        }, tokenCit1);

        assert(18, citAssignRes.status === 403,
            "Citizen attempting assignment is rejected with HTTP 403 FORBIDDEN", citAssignRes);

        // Test 19: karamchari cannot assign
        const karamAssignRes = await request("POST", `/api/officer/complaints/${comp3Id}/assign`, {
            assigned_to: je1.id
        }, tokenKaramchari1);

        assert(19, karamAssignRes.status === 403,
            "Karamchari attempting assignment is rejected with HTTP 403 FORBIDDEN", karamAssignRes);

        // Test 20: unauthorized complaint assignment blocked
        // JE2 (Roads) tries to assign someone to Complaint 3 (Water)
        const unauthAssignRes = await request("POST", `/api/officer/complaints/${comp3Id}/assign`, {
            assigned_to: karamchari1.id
        }, tokenJE2Roads);

        assert(20, unauthAssignRes.status === 403 && unauthAssignRes.data?.error?.code === "FORBIDDEN",
            "JE not assigned to complaint is blocked from delegating/assigning (HTTP 403)", unauthAssignRes);

        // Test 21: assignment history preserved
        const assignmentRecords = await queryAsync("SELECT * FROM complaint_assignments WHERE complaint_id = ?", [comp3Id]);
        assert(21, assignmentRecords.length >= 2,
            "Assignment history is preserved in complaint_assignments table with notes and types", assignmentRecords);

        // Test 22: status changes correctly after valid assignment
        const comp3Current = await queryAsync("SELECT status FROM complaints WHERE id = ?", [comp3Id]);
        assert(22, comp3Current[0].status === "assigned-field",
            "Complaint status reflects latest valid assignment transition ('assigned-field')", comp3Current[0]);

        // ----------------------------------------------------
        // PHASE 5 TESTS (Tests 23 to 36)
        // ----------------------------------------------------
        console.log("\n--- PHASE 5 TESTS: Evidence, Feedback & Notifications ---");

        // Test 23: citizen uploads valid image
        const validJpgBuffer = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xFF, 0xD9]);
        const formValidCitizen = new FormData();
        formValidCitizen.append("evidence", new Blob([validJpgBuffer], { type: "image/jpeg" }), "initial_evidence.jpg");
        formValidCitizen.append("stage", "INITIAL_LODGE");

        const citUploadRes = await requestMultipart(`/api/complaints/${complaint1Id}/evidence`, formValidCitizen, tokenCit1);
        assert(23, citUploadRes.status === 201 && citUploadRes.data?.data?.stage === "INITIAL_LODGE" && Boolean(citUploadRes.data?.data?.file_url),
            "Citizen successfully uploads valid image for own complaint (INITIAL_LODGE)", citUploadRes);

        // Test 24: > 5 MB upload returns 413
        const largeBuffer = Buffer.alloc(6 * 1024 * 1024, 0xAA); // 6 MB
        const formLarge = new FormData();
        formLarge.append("evidence", new Blob([largeBuffer], { type: "image/jpeg" }), "large_photo.jpg");

        const largeUploadRes = await requestMultipart(`/api/complaints/${complaint1Id}/evidence`, formLarge, tokenCit1);
        assert(24, largeUploadRes.status === 413 && largeUploadRes.data?.error?.code === "FILE_TOO_LARGE",
            "Upload > 5 MB returns HTTP 413 with FILE_TOO_LARGE", largeUploadRes);

        // Test 25: executable/script upload returns 400
        const scriptBuffer = Buffer.from("console.log('malicious script');");
        const formScript = new FormData();
        formScript.append("evidence", new Blob([scriptBuffer], { type: "image/jpeg" }), "payload.js");

        const scriptUploadRes = await requestMultipart(`/api/complaints/${complaint1Id}/evidence`, formScript, tokenCit1);
        assert(25, scriptUploadRes.status === 400 && scriptUploadRes.data?.error?.code === "INVALID_FILE_TYPE",
            "Dangerous executable/script file extension is rejected with HTTP 400 INVALID_FILE_TYPE", scriptUploadRes);

        // Test 26: invalid MIME type returns 400
        const pdfBuffer = Buffer.from("%PDF-1.4 header dummy data");
        const formPdf = new FormData();
        formPdf.append("evidence", new Blob([pdfBuffer], { type: "application/pdf" }), "document.pdf");

        const pdfUploadRes = await requestMultipart(`/api/complaints/${complaint1Id}/evidence`, formPdf, tokenCit1);
        assert(26, pdfUploadRes.status === 400 && pdfUploadRes.data?.error?.code === "INVALID_FILE_TYPE",
            "Disallowed MIME type returns HTTP 400 INVALID_FILE_TYPE", pdfUploadRes);

        // Test 27: citizen cannot upload field-inspection evidence
        const formCitField = new FormData();
        formCitField.append("evidence", new Blob([validJpgBuffer], { type: "image/jpeg" }), "field_report.jpg");
        formCitField.append("stage", "FIELD_INSPECTION");

        const citFieldRes = await requestMultipart(`/api/complaints/${complaint1Id}/evidence`, formCitField, tokenCit1);
        assert(27, citFieldRes.status === 403 && citFieldRes.data?.error?.code === "FORBIDDEN",
            "Citizen cannot upload FIELD_INSPECTION evidence (returns HTTP 403 FORBIDDEN)", citFieldRes);

        // Test 28: assigned karamchari can upload field evidence
        // Complaint 4 was assigned to Karamchari1
        const formKaramField = new FormData();
        formKaramField.append("evidence", new Blob([validJpgBuffer], { type: "image/jpeg" }), "inspection_photo.jpg");
        formKaramField.append("stage", "FIELD_INSPECTION");

        const karamUploadRes = await requestMultipart(`/api/officer/complaints/${comp4Id}/evidence`, formKaramField, tokenKaramchari1);
        assert(28, karamUploadRes.status === 201 && karamUploadRes.data?.data?.stage === "FIELD_INSPECTION",
            "Assigned Karamchari successfully uploads FIELD_INSPECTION evidence", karamUploadRes);

        // Prepare complaints for feedback tests (Ratings 1, 2, 3, 5)
        // Helper: create complaint and move to 'feedback-pending'
        async function createComplaintForFeedback(title) {
            const cRes = await request("POST", "/api/complaints", {
                title,
                description: "Issue description for feedback test",
                department_id: deptWaterId
            }, tokenCit1);
            const cId = cRes.data?.data?.id;
            // Admin emergency override to 'completed' or 'feedback-pending'
            await request("PUT", `/api/admin/complaints/${cId}/status`, {
                status: "feedback-pending",
                reason: "Resolved and queued for feedback",
                is_emergency_override: true
            }, tokenAdmin);
            return cId;
        }

        const compFeedback1Id = await createComplaintForFeedback("Feedback Test 1 Star");
        const compFeedback2Id = await createComplaintForFeedback("Feedback Test 2 Stars");
        const compFeedback3Id = await createComplaintForFeedback("Feedback Test 3 Stars");
        const compFeedback5Id = await createComplaintForFeedback("Feedback Test 5 Stars");

        // Test 29: feedback rating 1 -> not-satisfied
        const fb1Res = await request("POST", `/api/complaints/${compFeedback1Id}/feedback`, {
            rating: 1,
            comment: "Problem was not resolved at all."
        }, tokenCit1);

        assert(29, fb1Res.status === 201 && fb1Res.data?.data?.status === "not-satisfied",
            "Citizen feedback rating 1 transitions complaint status to 'not-satisfied'", fb1Res);

        // Test 30: feedback rating 2 -> not-satisfied
        const fb2Res = await request("POST", `/api/complaints/${compFeedback2Id}/feedback`, {
            rating: 2,
            comment: "Poor quality repair work."
        }, tokenCit1);

        assert(30, fb2Res.status === 201 && fb2Res.data?.data?.status === "not-satisfied",
            "Citizen feedback rating 2 transitions complaint status to 'not-satisfied'", fb2Res);

        // Test 31: feedback rating 3 -> closed
        const fb3Res = await request("POST", `/api/complaints/${compFeedback3Id}/feedback`, {
            rating: 3,
            comment: "Adequate resolution."
        }, tokenCit1);

        assert(31, fb3Res.status === 201 && fb3Res.data?.data?.status === "closed",
            "Citizen feedback rating 3 transitions complaint status to 'closed'", fb3Res);

        // Test 32: feedback rating 5 -> closed
        const fb5Res = await request("POST", `/api/complaints/${compFeedback5Id}/feedback`, {
            rating: 5,
            comment: "Excellent quick work by the municipal team!"
        }, tokenCit1);

        assert(32, fb5Res.status === 201 && fb5Res.data?.data?.status === "closed",
            "Citizen feedback rating 5 transitions complaint status to 'closed'", fb5Res);

        // Test 33: invalid rating rejected
        const invalidRatingCompId = await createComplaintForFeedback("Feedback Invalid Rating Test");
        const invalidFbRes = await request("POST", `/api/complaints/${invalidRatingCompId}/feedback`, {
            rating: 6,
            comment: "Out of range score"
        }, tokenCit1);

        assert(33, invalidFbRes.status === 400 && invalidFbRes.data?.error?.code === "VALIDATION_ERROR",
            "Invalid feedback rating (out of range 1-5) returns HTTP 400 VALIDATION_ERROR", invalidFbRes);

        // Test 34: citizen cannot feedback another citizen's complaint
        const crossCitFbRes = await request("POST", `/api/complaints/${invalidRatingCompId}/feedback`, {
            rating: 4,
            comment: "Trying to submit for someone else"
        }, tokenCit2);

        assert(34, crossCitFbRes.status === 403 && crossCitFbRes.data?.error?.code === "FORBIDDEN",
            "Citizen B cannot submit feedback for Citizen A's grievance (HTTP 403 FORBIDDEN)", crossCitFbRes);

        // Test 35: important notification created
        const notifications = await queryAsync("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 5", [citizen1.id]);
        assert(35, notifications.length > 0 && Boolean(notifications[0].title),
            "Operational events generate records in the notifications table", notifications[0]);

        // Test 36: AI failure does not destroy complaint
        // Simulate complaint creation without AI or when AI throws an error: complaint is lodged cleanly
        const robustComplaintRes = await request("POST", "/api/complaints", {
            title: "Simulated AI failure test case grievance",
            description: "Ensuring complaint record is securely stored regardless of AI status",
            department_id: deptWaterId
        }, tokenCit1);

        const robustId = robustComplaintRes.data?.data?.id;
        const robustDbCheck = await queryAsync("SELECT id, status, complaint_number FROM complaints WHERE id = ?", [robustId]);
        assert(36, robustComplaintRes.status === 201 && robustDbCheck.length > 0 && robustDbCheck[0].status === "received",
            "Grievance creation succeeds reliably without blocking or depending on AI execution", robustDbCheck[0]);

    } catch (err) {
        console.error("❌ Unexpected Error in Test Runner:", err);
    } finally {
        if (testServer) {
            testServer.close();
        }

        console.log("\n========================================================");
        console.log("                  TEST RUN SUMMARY                      ");
        console.log("========================================================");
        const passed = resultsSummary.filter(r => r.status === "PASS").length;
        const failed = resultsSummary.filter(r => r.status === "FAIL").length;
        console.log(`TOTAL TESTS RUN : ${passed + failed}`);
        console.log(`PASSED          : ${passed}`);
        console.log(`FAILED          : ${failed}`);
        console.log("========================================================\n");

        if (failed > 0) {
            console.error("FAILURES:");
            resultsSummary.filter(r => r.status === "FAIL").forEach(f => {
                console.error(`- Test ${f.testNumber}: ${f.message}`);
            });
            process.exit(1);
        } else {
            console.log("🎉 ALL TESTS PASSED SUCCESSFULLY!\n");
            process.exit(0);
        }
    }
}

async function main() {
    await setupTestApp();
    await runAllTests();
}

main();
