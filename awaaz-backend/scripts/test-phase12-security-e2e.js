const db = require("../db");
const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "sih2026_awaaz_ai_jwt_secret_dev_key_very_secure_indore_32char";
const BASE_URL = "http://localhost:5054";

// Helper: HTTP request wrapper using native Node.js fetch
async function request(method, path, body = null, token = null) {
    const headers = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    if (body && typeof body === "object") {
        headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${BASE_URL}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined
    });

    let data;
    try {
        data = await res.json();
    } catch {
        data = null;
    }
    return { status: res.status, headers: res.headers, data };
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
    return { status: res.status, headers: res.headers, data };
}

function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

// 1x1 valid dummy JPEG buffer
const validJpgBuffer = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xFF, 0xD9]);

async function runSecurityE2ETests() {
    console.log("\n================================================================================");
    console.log("             AWAAZ-AI PHASE 12: SECURITY & END-TO-END TEST SUITE                ");
    console.log("================================================================================\n");

    const results = [];
    let totalTests = 0;
    let passedTests = 0;
    let failedTests = 0;

    function recordTest(category, testName, condition, extra = null) {
        totalTests++;
        if (condition) {
            passedTests++;
            console.log(`  ✅ PASS [${category}]: ${testName}`);
            results.push({ category, name: testName, status: "PASS" });
        } else {
            failedTests++;
            console.log(`  ❌ FAIL [${category}]: ${testName}`);
            if (extra) console.log(`     Details:`, JSON.stringify(extra));
            results.push({ category, name: testName, status: "FAIL", details: extra });
        }
    }

    try {
        const express = require("express");
        const cors = require("cors");
        const app = express();
        app.use(cors());
        app.use(express.json());

        const authRoutes = require("../routes/auth");
        const complaintRoutes = require("../routes/complaints");
        const officerRoutes = require("../routes/officer");
        const adminRoutes = require("../routes/admin");
        const aiRoutes = require("../routes/ai");
        const authMiddleware = require("../middleware/authMiddleware");
        const roleMiddleware = require("../middleware/roleMiddleware");

        app.use("/api/auth", authRoutes);
        app.use("/api/complaints", complaintRoutes);
        app.get("/api/my-complaints", authMiddleware, roleMiddleware("citizen"), complaintRoutes.myComplaintsHandler);
        app.use("/api/officer", officerRoutes);
        app.use("/api/admin", adminRoutes);
        app.use("/api/ai", aiRoutes);

        // Safe health check
        app.get("/api/health", (req, res) => {
            res.json({ success: true, status: "healthy", service: "awaaz-ai-backend" });
        });

        const TEST_PORT = 5054;
        const server = app.listen(TEST_PORT);
        console.log(`--- EPHEMERAL TEST SERVER RUNNING ON PORT ${TEST_PORT} ---\n`);

        // Fetch verified test users
        const [citizens, seniors, jes, karamcharis, admins, depts] = await Promise.all([
            queryAsync("SELECT id, name, phone, role FROM users WHERE role = 'citizen' LIMIT 3"),
            queryAsync("SELECT id, name, phone, role, department_id FROM users WHERE role = 'senior' LIMIT 2"),
            queryAsync("SELECT id, name, phone, role, department_id FROM users WHERE role = 'je' LIMIT 2"),
            queryAsync("SELECT id, name, phone, role, department_id FROM users WHERE role = 'karamchari' LIMIT 2"),
            queryAsync("SELECT id, name, phone, role FROM users WHERE role = 'admin' LIMIT 1"),
            queryAsync("SELECT id, name FROM departments LIMIT 2")
        ]);

        const citizenA = citizens[0];
        const citizenB = citizens[1] || citizens[0];
        const seniorUser = seniors[0];
        const jeUser = jes[0];
        const karamchariUser = karamcharis[0];
        const adminUser = admins[0];
        const seniorDeptId = seniorUser.department_id || depts[0].id;

        const tokenCitizenA = jwt.sign({ id: citizenA.id, role: "citizen", phone: citizenA.phone }, JWT_SECRET, { expiresIn: "2h" });
        const tokenCitizenB = jwt.sign({ id: citizenB.id, role: "citizen", phone: citizenB.phone }, JWT_SECRET, { expiresIn: "2h" });
        const tokenSenior = jwt.sign({ id: seniorUser.id, role: "senior", department_id: seniorDeptId }, JWT_SECRET, { expiresIn: "2h" });
        const tokenJE = jwt.sign({ id: jeUser.id, role: "je", department_id: jeUser.department_id }, JWT_SECRET, { expiresIn: "2h" });
        const tokenKaramchari = jwt.sign({ id: karamchariUser.id, role: "karamchari", department_id: karamchariUser.department_id }, JWT_SECRET, { expiresIn: "2h" });
        const tokenAdmin = jwt.sign({ id: adminUser.id, role: "admin" }, JWT_SECRET, { expiresIn: "2h" });

        // ════════════════════════════════════════════════════════════════════════════
        // SECTION B: AUTHENTICATION SECURITY
        // ════════════════════════════════════════════════════════════════════════════
        console.log("--- B. AUTHENTICATION SECURITY TESTS ---");

        // 1. Invalid phone format
        const badPhone = await request("POST", "/api/auth/send-otp", { phone: "123" });
        recordTest("AUTH", "Invalid phone returns 400 VALIDATION_ERROR", badPhone.status === 400 && badPhone.data?.error?.code === "VALIDATION_ERROR", badPhone);

        // 2. Tampered JWT token
        const tamperedRes = await request("GET", "/api/auth/me", null, "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.tampered.token");
        recordTest("AUTH", "Tampered JWT token rejected with 401 UNAUTHORIZED", tamperedRes.status === 401, tamperedRes);

        // 3. Expired JWT token
        const expiredToken = jwt.sign({ id: citizenA.id, role: "citizen" }, JWT_SECRET, { expiresIn: "-10s" });
        const expiredRes = await request("GET", "/api/auth/me", null, expiredToken);
        recordTest("AUTH", "Expired JWT token rejected with 401 UNAUTHORIZED", expiredRes.status === 401, expiredRes);

        // 4. Missing JWT token on protected route
        const missingRes = await request("GET", "/api/auth/me");
        recordTest("AUTH", "Missing JWT token rejected with 401 UNAUTHORIZED", missingRes.status === 401, missingRes);

        // 5. Citizen attempting staff password login
        const citizenStaffLogin = await request("POST", "/api/auth/staff-login", {
            identifier: citizenA.phone || "9876543210", password: "Password123!"
        });
        recordTest("AUTH", "Citizen blocked from staff login with 403 FORBIDDEN", citizenStaffLogin.status === 403, citizenStaffLogin);

        // 6. Wrong staff password
        const wrongPw = await request("POST", "/api/auth/staff-login", {
            identifier: "admin@awaaz.indore.gov.in", password: "TotallyWrongPassword!123"
        });
        recordTest("AUTH", "Wrong staff password rejected with 401 INVALID_CREDENTIALS", wrongPw.status === 401, wrongPw);

        // 7. GET /api/auth/me returns valid user without password_hash
        const meRes = await request("GET", "/api/auth/me", null, tokenCitizenA);
        const meUser = meRes.data?.data?.user;
        recordTest("AUTH", "GET /api/auth/me succeeds for valid token", meRes.status === 200 && meUser?.role === "citizen", meRes);
        recordTest("AUTH", "GET /api/auth/me never exposes password_hash", meUser && !meUser.password_hash, meUser);

        // 8. Logout
        const logoutRes = await request("POST", "/api/auth/logout", null, tokenCitizenA);
        recordTest("AUTH", "POST /api/auth/logout succeeds (200)", logoutRes.status === 200, logoutRes);

        // ════════════════════════════════════════════════════════════════════════════
        // SECTION C: ROLE AUTHORIZATION MATRIX
        // ════════════════════════════════════════════════════════════════════════════
        console.log("\n--- C. ROLE AUTHORIZATION MATRIX TESTS ---");

        // 1. Citizen blocked from staff complaints route
        const citizenStaffRoute = await request("GET", "/api/officer/complaints", null, tokenCitizenA);
        recordTest("AUTHZ", "Citizen blocked from staff complaints route (403)", citizenStaffRoute.status === 403, citizenStaffRoute);

        // 2. Citizen blocked from admin status update route
        const citizenAdminRoute = await request("PUT", "/api/admin/complaints/1/status", { status: "under-review" }, tokenCitizenA);
        recordTest("AUTHZ", "Citizen blocked from admin route (403)", citizenAdminRoute.status === 403, citizenAdminRoute);

        // 3. Karamchari blocked from assignment actions
        const karamchariAssign = await request("POST", "/api/officer/complaints/1/assign", {
            assigned_to: jeUser.id, assignment_type: "DELEGATION"
        }, tokenKaramchari);
        recordTest("AUTHZ", "Karamchari blocked from performing assignments (403)", karamchariAssign.status === 403, karamchariAssign);

        // 4. JE blocked from admin emergency override
        const jeOverride = await request("PUT", "/api/admin/complaints/1/status", {
            status: "completed", is_emergency_override: true, reason: "JE trying override"
        }, tokenJE);
        recordTest("AUTHZ", "JE blocked from admin emergency override (403)", jeOverride.status === 403, jeOverride);

        // 5. Senior blocked from admin emergency override
        const seniorOverride = await request("PUT", "/api/admin/complaints/1/status", {
            status: "completed", is_emergency_override: true, reason: "Senior trying override"
        }, tokenSenior);
        recordTest("AUTHZ", "Senior blocked from admin emergency override (403)", seniorOverride.status === 403, seniorOverride);

        // ════════════════════════════════════════════════════════════════════════════
        // SECTION D: COMPLAINT LIFECYCLE & STATE MACHINE INTEGRITY
        // ════════════════════════════════════════════════════════════════════════════
        console.log("\n--- D. COMPLAINT LIFECYCLE & STATE MACHINE TESTS ---");

        // Create a dedicated complaint with senior's department
        const newCmp = await request("POST", "/api/complaints", {
            title: "Security lifecycle test complaint",
            description: "Testing strict status progression and overrides",
            department_id: seniorDeptId,
            category: "ROADS",
            urgency: 3
        }, tokenCitizenA);
        const lifeCmpId = newCmp.data?.data?.id;
        recordTest("LIFECYCLE", "Citizen lodging complaint sets initial status 'received'", newCmp.status === 201 && newCmp.data?.data?.status === "received", newCmp);

        // Cross-citizen read protection: Citizen B cannot view Citizen A's complaint
        const crossView = await request("GET", `/api/complaints/${lifeCmpId}`, null, tokenCitizenB);
        recordTest("LIFECYCLE", "Cross-citizen grievance access strictly blocked (403)", crossView.status === 403, crossView);

        // Illegal jump: received -> completed
        const illegalJump = await request("PUT", `/api/officer/complaints/${lifeCmpId}/status`, { status: "completed" }, tokenSenior);
        recordTest("LIFECYCLE", "Illegal transition 'received -> completed' rejected (400 INVALID_STATUS_TRANSITION)", illegalJump.status === 400 && illegalJump.data?.error?.code === "INVALID_STATUS_TRANSITION", illegalJump);

        // Valid transition: received -> under-review
        const validTrans = await request("PUT", `/api/officer/complaints/${lifeCmpId}/status`, { status: "under-review" }, tokenSenior);
        recordTest("LIFECYCLE", "Valid transition 'received -> under-review' succeeds (200)", validTrans.status === 200, validTrans);

        // Admin emergency override requires non-empty reason
        const noReasonOverride = await request("PUT", `/api/admin/complaints/${lifeCmpId}/status`, {
            status: "closed", is_emergency_override: true, reason: ""
        }, tokenAdmin);
        recordTest("LIFECYCLE", "Admin emergency override without reason rejected (400)", noReasonOverride.status === 400, noReasonOverride);

        // Admin emergency override with valid reason succeeds
        const validOverride = await request("PUT", `/api/admin/complaints/${lifeCmpId}/status`, {
            status: "closed", is_emergency_override: true, reason: "Emergency override authorized by Municipal Commissioner"
        }, tokenAdmin);
        recordTest("LIFECYCLE", "Admin emergency override with valid reason succeeds (200)", validOverride.status === 200, validOverride);

        // Closed complaint cannot be transitioned normally
        const closedTrans = await request("PUT", `/api/officer/complaints/${lifeCmpId}/status`, { status: "under-review" }, tokenSenior);
        recordTest("LIFECYCLE", "Closed terminal complaint cannot be modified normally (400)", closedTrans.status === 400, closedTrans);

        // ════════════════════════════════════════════════════════════════════════════
        // SECTION E: EVIDENCE SECURITY & FILE PROTECTIONS
        // ════════════════════════════════════════════════════════════════════════════
        console.log("\n--- E. EVIDENCE SECURITY TESTS ---");

        // 1. Citizen cannot upload FIELD_INSPECTION evidence
        const formCitField = new FormData();
        formCitField.append("evidence", new Blob([validJpgBuffer], { type: "image/jpeg" }), "field_report.jpg");
        formCitField.append("stage", "FIELD_INSPECTION");
        const crossStageUpload = await requestMultipart(`/api/complaints/${lifeCmpId}/evidence`, formCitField, tokenCitizenA);
        recordTest("EVIDENCE", "Citizen blocked from uploading FIELD_INSPECTION evidence (403)", crossStageUpload.status === 403, crossStageUpload);

        // 2. Cross-citizen evidence upload blocked
        const formCrossCit = new FormData();
        formCrossCit.append("evidence", new Blob([validJpgBuffer], { type: "image/jpeg" }), "initial_evidence.jpg");
        formCrossCit.append("stage", "INITIAL_LODGE");
        const crossCitizenUpload = await requestMultipart(`/api/complaints/${lifeCmpId}/evidence`, formCrossCit, tokenCitizenB);
        recordTest("EVIDENCE", "Citizen B blocked from uploading evidence to Citizen A complaint (403)", crossCitizenUpload.status === 403, crossCitizenUpload);

        // 3. Oversized file (> 5MB)
        const largeBuffer = Buffer.alloc(6 * 1024 * 1024, 0xAA);
        const formLarge = new FormData();
        formLarge.append("evidence", new Blob([largeBuffer], { type: "image/jpeg" }), "huge.jpg");
        const largeUploadRes = await requestMultipart(`/api/complaints/${lifeCmpId}/evidence`, formLarge, tokenCitizenA);
        recordTest("EVIDENCE", "Upload > 5MB rejected with 413 FILE_TOO_LARGE", largeUploadRes.status === 413 && largeUploadRes.data?.error?.code === "FILE_TOO_LARGE", largeUploadRes);

        // 4. Executable / script upload
        const formScript = new FormData();
        formScript.append("evidence", new Blob([Buffer.from("alert('xss')")], { type: "image/jpeg" }), "exploit.exe");
        const scriptRes = await requestMultipart(`/api/complaints/${lifeCmpId}/evidence`, formScript, tokenCitizenA);
        recordTest("EVIDENCE", "Executable extension rejected with 400 INVALID_FILE_TYPE", scriptRes.status === 400 && scriptRes.data?.error?.code === "INVALID_FILE_TYPE", scriptRes);

        // 5. Invalid MIME type
        const formPdf = new FormData();
        formPdf.append("evidence", new Blob([Buffer.from("%PDF-1.4 dummy")], { type: "application/pdf" }), "document.pdf");
        const pdfRes = await requestMultipart(`/api/complaints/${lifeCmpId}/evidence`, formPdf, tokenCitizenA);
        recordTest("EVIDENCE", "Disallowed MIME type rejected with 400 INVALID_FILE_TYPE", pdfRes.status === 400 && pdfRes.data?.error?.code === "INVALID_FILE_TYPE", pdfRes);

        // ════════════════════════════════════════════════════════════════════════════
        // SECTION F: AI SECURITY & PRIVACY
        // ════════════════════════════════════════════════════════════════════════════
        console.log("\n--- F. AI SECURITY & PRIVACY TESTS ---");

        // 1. Check AI analysis route for secret leakage
        const aiAnalysisRes = await request("GET", `/api/ai/analysis/${lifeCmpId}`, null, tokenCitizenA);
        const aiAnalysisStr = JSON.stringify(aiAnalysisRes.data || "");
        recordTest("AI_SEC", "AI analysis never leaks GEMINI_API_KEY", !aiAnalysisStr.includes(process.env.GEMINI_API_KEY));
        recordTest("AI_SEC", "AI analysis never leaks password_hash", !aiAnalysisStr.includes("password_hash"));

        // 2. Unauthorized cross-citizen AI access blocked
        const unauthAI = await request("GET", `/api/ai/analysis/${lifeCmpId}`, null, tokenCitizenB);
        recordTest("AI_SEC", "Unauthorized cross-citizen AI analysis request blocked (403)", unauthAI.status === 403, unauthAI);

        // 3. Citizen blocked from supervisor recommendations
        const unauthRec = await request("GET", "/api/ai/recommendations", null, tokenCitizenA);
        recordTest("AI_SEC", "Citizen blocked from AI supervisory recommendations (403)", unauthRec.status === 403, unauthRec);

        // ════════════════════════════════════════════════════════════════════════════
        // SECTION G: SQL INJECTION RESILIENCE
        // ════════════════════════════════════════════════════════════════════════════
        console.log("\n--- G. SQL INJECTION RESILIENCE TESTS ---");

        const sqliPayloads = [
            "' OR '1'='1",
            "admin'--",
            "1; DROP TABLE IF EXISTS test_dummy;--",
            "' UNION SELECT 1, 'hacked', 3, 4--"
        ];

        for (const payload of sqliPayloads) {
            const sqliRes = await request("POST", "/api/auth/staff-login", {
                identifier: payload, password: "randomPassword123"
            });

            recordTest(
                "SQLI",
                `SQL injection rejected safely: "${payload.slice(0, 18)}..."`,
                sqliRes.status === 401 || sqliRes.status === 400 || sqliRes.status === 403,
                sqliRes
            );
        }

        // Encoded query param search injection
        const sqliFilter = await request("GET", `/api/officer/complaints?search=${encodeURIComponent("' OR 1=1--")}`, null, tokenSenior);
        recordTest("SQLI", "SQL injection in query param handled safely (200 with filtered results)", sqliFilter.status === 200, sqliFilter);

        // ════════════════════════════════════════════════════════════════════════════
        // SECTION H: CORS, HEADERS, ERROR RESILIENCE & HEALTH CHECK
        // ════════════════════════════════════════════════════════════════════════════
        console.log("\n--- H. HEADERS, ERROR RESILIENCE & HEALTH TESTS ---");

        // Health endpoint check
        const healthRes = await request("GET", "/api/health");
        recordTest("HEALTH", "GET /api/health returns 200 OK", healthRes.status === 200 && healthRes.data?.status === "healthy", healthRes);
        const healthStr = JSON.stringify(healthRes.data || "");
        recordTest("HEALTH", "GET /api/health contains no secrets or internal paths", !healthStr.includes(process.env.GEMINI_API_KEY) && !healthStr.includes("root") && !healthStr.includes("password"), healthStr);

        // 404 Route handling
        const notFoundRes = await request("GET", "/api/nonexistent-route-404");
        recordTest("ERRORS", "Unknown route returns 404 cleanly", notFoundRes.status === 404, notFoundRes);

        server.close();

        console.log("\n================================================================================");
        console.log(`PHASE 12 SECURITY TEST REPORT: ${passedTests}/${totalTests} PASSED, ${failedTests} FAILED`);
        console.log("================================================================================\n");

        if (failedTests > 0) {
            process.exit(1);
        } else {
            process.exit(0);
        }

    } catch (err) {
        console.error("❌ Fatal security test error:", err);
        process.exit(1);
    }
}

runSecurityE2ETests();
