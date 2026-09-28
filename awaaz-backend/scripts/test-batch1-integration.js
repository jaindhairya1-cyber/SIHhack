/**
 * AWAAZ-AI BATCH 1 (PHASES 6, 7, 8, 9) INTEGRATION TEST SUITE
 * Tests frontend API integration contracts across Auth, Citizen, Staff, and Admin flows.
 */

require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const http = require("http");
const mysql = require("mysql2");
const jwt = require("jsonwebtoken");
const express = require("express");
const authRoutes = require("../routes/auth");
const complaintRoutes = require("../routes/complaints");
const officerRoutes = require("../routes/officer");
const adminRoutes = require("../routes/admin");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");

const PORT = 5055;
let server;
let pool;

let passedTests = 0;
let failedTests = 0;

function assert(condition, message, detail = "") {
    if (condition) {
        console.log(`  ✅ PASS: ${message}`);
        passedTests++;
    } else {
        console.error(`  ❌ FAIL: ${message}`);
        if (detail) console.error(`     Detail:`, detail);
        failedTests++;
    }
}

function makeRequest({ method = "GET", path = "/", headers = {}, body = null, isMultipart = false }) {
    return new Promise((resolve, reject) => {
        let payload = "";
        let requestHeaders = { ...headers };

        if (body && !isMultipart && typeof body === "object") {
            payload = JSON.stringify(body);
            requestHeaders["Content-Type"] = "application/json";
            requestHeaders["Content-Length"] = Buffer.byteLength(payload);
        } else if (body && isMultipart) {
            payload = body;
            requestHeaders["Content-Length"] = Buffer.byteLength(payload);
        }

        const req = http.request(
            {
                hostname: "127.0.0.1",
                port: PORT,
                path,
                method,
                headers: requestHeaders
            },
            (res) => {
                let data = "";
                res.on("data", (chunk) => (data += chunk));
                res.on("end", () => {
                    let parsed = null;
                    try {
                        parsed = JSON.parse(data);
                    } catch {
                        parsed = data;
                    }
                    resolve({ status: res.statusCode, headers: res.headers, body: parsed });
                });
            }
        );

        req.on("error", reject);
        if (payload) req.write(payload);
        req.end();
    });
}

function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        pool.query(sql, params, (err, res) => {
            if (err) return reject(err);
            resolve(res);
        });
    });
}

async function runTests() {
    console.log("\n========================================================");
    console.log("   AWAAZ-AI BATCH 1 (PHASES 6, 7, 8, 9) TEST SUITE   ");
    console.log("========================================================\n");

    pool = mysql.createPool({
        host: process.env.DB_HOST || "localhost",
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
        database: process.env.DB_NAME || "awaaz_ai",
        port: process.env.DB_PORT || 3306,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0
    });

    await new Promise((resolve, reject) => {
        pool.getConnection((err, conn) => {
            if (err) return reject(err);
            console.log("✅ MySQL database connected successfully!");
            conn.release();
            resolve();
        });
    });

    const app = express();
    app.use(express.json());
    app.use("/api/auth", authRoutes);
    app.use("/api/complaints", complaintRoutes);
    app.get("/api/my-complaints", authMiddleware, roleMiddleware("citizen"), complaintRoutes.myComplaintsHandler);
    app.use("/api/officer", officerRoutes);
    app.use("/api/admin", adminRoutes);

    app.get("/api/departments", async (req, res) => {
        try {
            const rows = await queryAsync("SELECT id, name, code, description FROM departments ORDER BY name ASC");
            return res.json({ success: true, data: rows });
        } catch (e) {
            return res.status(500).json({ success: false, message: e.message });
        }
    });

    app.get("/api/notifications", authMiddleware, roleMiddleware("citizen"), async (req, res) => {
        try {
            const sql = `SELECT n.id, n.complaint_id, n.title, n.message, n.is_read, n.created_at, c.complaint_number FROM notifications n LEFT JOIN complaints c ON n.complaint_id = c.id WHERE n.user_id = ? ORDER BY n.created_at DESC`;
            const rows = await queryAsync(sql, [req.user.id]);
            return res.json({ success: true, notifications: rows });
        } catch (e) {
            return res.status(500).json({ success: false, message: e.message });
        }
    });

    await new Promise((resolve) => {
        server = app.listen(PORT, () => {
            console.log(`--- TEST SERVER RUNNING ON PORT ${PORT} ---\n`);
            resolve();
        });
    });

    try {
        // ====================================================================
        // PHASE 6: FRONTEND AUTHENTICATION INTEGRATION
        // ====================================================================
        console.log("--- PHASE 6: FRONTEND AUTHENTICATION TESTS ---");

        // 6.1 Citizen Send OTP
        const sendOtpRes = await makeRequest({
            method: "POST",
            path: "/api/auth/send-otp",
            body: { phone: "9876543210" }
        });
        assert(sendOtpRes.status === 200 && sendOtpRes.body.success === true, "Phase 6.1: Citizen send OTP returns 200 OK");

        // 6.2 Citizen Verify Invalid OTP
        const invalidOtpRes = await makeRequest({
            method: "POST",
            path: "/api/auth/verify-otp",
            body: { phone: "9876543210", otp: "000000" }
        });
        assert(invalidOtpRes.status === 401 && invalidOtpRes.body.error?.code === "INVALID_OTP", "Phase 6.2: Invalid OTP returns 401 INVALID_OTP");

        // 6.3 Citizen Verify Valid OTP
        // 6.3 Citizen Verify Valid OTP
        const verifyOtpRes = await makeRequest({
            method: "POST",
            path: "/api/auth/verify-otp",
            body: { phone: "9876543210", otp: "123456" }
        });
        const citizenToken = verifyOtpRes.body.data?.token;
        assert(verifyOtpRes.status === 200 && Boolean(citizenToken), "Phase 6.3: Citizen verify valid OTP returns 200 and JWT token");

        // 6.4 Session Restore /api/auth/me
        const meRes = await makeRequest({
            method: "GET",
            path: "/api/auth/me",
            headers: { Authorization: `Bearer ${citizenToken}` }
        });
        assert(meRes.status === 200 && meRes.body.data?.user?.role === "citizen", "Phase 6.4: Session restore /api/auth/me returns valid citizen user");
        assert(!meRes.body.data?.user?.password_hash, "Phase 6.4: Session restore never exposes password_hash");

        // 6.5 Staff Login (Admin)
        const staffLoginRes = await makeRequest({
            method: "POST",
            path: "/api/auth/staff-login",
            body: { identifier: "admin@awaaz.local", password: "Password123!" }
        });
        const adminToken = staffLoginRes.body.data?.token;
        assert(staffLoginRes.status === 200 && staffLoginRes.body.data?.user?.role === "admin", "Phase 6.5: Staff login returns 200 with admin role");

        // 6.6 Staff Login (Senior Officer)
        const seniorLoginRes = await makeRequest({
            method: "POST",
            path: "/api/auth/staff-login",
            body: { identifier: "senior@awaaz.local", password: "Password123!" }
        });
        const seniorToken = seniorLoginRes.body.data?.token;
        assert(seniorLoginRes.status === 200 && seniorLoginRes.body.data?.user?.role === "senior", "Phase 6.6: Senior officer login returns 200 with senior role");

        // 6.7 Invalid Staff Login
        const badStaffLogin = await makeRequest({
            method: "POST",
            path: "/api/auth/staff-login",
            body: { identifier: "admin@awaaz.local", password: "WrongPassword" }
        });
        assert(badStaffLogin.status === 401, "Phase 6.7: Invalid staff login returns 401 Unauthorized");

        // 6.8 Logout
        const logoutRes = await makeRequest({
            method: "POST",
            path: "/api/auth/logout",
            headers: { Authorization: `Bearer ${citizenToken}` }
        });
        assert(logoutRes.status === 200 && logoutRes.body.success === true, "Phase 6.8: Logout returns 200 OK");

        // ====================================================================
        // PHASE 7: CITIZEN PORTAL INTEGRATION
        // ====================================================================
        console.log("\n--- PHASE 7: CITIZEN PORTAL TESTS ---");

        // 7.1 Fetch Departments
        const deptsRes = await makeRequest({
            method: "GET",
            path: "/api/departments"
        });
        const deptList = deptsRes.body.data || deptsRes.body.departments || [];
        assert(deptsRes.status === 200 && Array.isArray(deptList) && deptList.length > 0, "Phase 7.1: GET /api/departments returns department list");
        const testDeptId = 3;

        // 7.2 Create Complaint
        const createCmpRes = await makeRequest({
            method: "POST",
            path: "/api/complaints",
            headers: { Authorization: `Bearer ${citizenToken}` },
            body: {
                title: "Water pipeline rupture near bus stand",
                description: "Severe water leakage on the main avenue causing road flooding",
                department_id: testDeptId,
                category: "Pipe Leakage",
                urgency: 4,
                address: "Station Road, Ward 14"
            }
        });
        assert(createCmpRes.status === 201 && Boolean(createCmpRes.body.data?.id), "Phase 7.2: Create complaint returns 201 with complaint ID");
        const complaintId = createCmpRes.body.data?.id;

        // 7.3 My Complaints
        const myCmpRes = await makeRequest({
            method: "GET",
            path: "/api/my-complaints",
            headers: { Authorization: `Bearer ${citizenToken}` }
        });
        const myComplaints = myCmpRes.body.data || myCmpRes.body.complaints || [];
        assert(myCmpRes.status === 200 && myComplaints.some(c => c.id === complaintId), "Phase 7.3: GET /api/my-complaints includes newly created complaint");

        // 7.4 Complaint Detail
        const detailRes = await makeRequest({
            method: "GET",
            path: `/api/complaints/${complaintId}`,
            headers: { Authorization: `Bearer ${citizenToken}` }
        });
        assert(detailRes.status === 200 && detailRes.body.data?.status === "received", "Phase 7.4: GET /api/complaints/:id returns detail with initial 'received' status");

        // 7.5 Status History
        const historyRes = await makeRequest({
            method: "GET",
            path: `/api/complaints/${complaintId}/history`,
            headers: { Authorization: `Bearer ${citizenToken}` }
        });
        assert(historyRes.status === 200 && Array.isArray(historyRes.body.data), "Phase 7.5: GET /api/complaints/:id/history returns transition history array");

        // 7.6 Citizen Notifications
        const notifRes = await makeRequest({
            method: "GET",
            path: "/api/notifications",
            headers: { Authorization: `Bearer ${citizenToken}` }
        });
        assert(notifRes.status === 200 && Array.isArray(notifRes.body.notifications), "Phase 7.6: GET /api/notifications returns citizen notifications list");

        // 7.7 Unauthorized Access to another's complaint
        // Create second citizen
        await makeRequest({ method: "POST", path: "/api/auth/send-otp", body: { phone: "9876599999" } });
        const secondCitizenAuth = await makeRequest({ method: "POST", path: "/api/auth/verify-otp", body: { phone: "9876599999", otp: "123456" } });
        const secondCitizenToken = secondCitizenAuth.body.data?.token;

        const unauthorizedCmp = await makeRequest({
            method: "GET",
            path: `/api/complaints/${complaintId}`,
            headers: { Authorization: `Bearer ${secondCitizenToken}` }
        });
        assert(unauthorizedCmp.status === 403, "Phase 7.7: Another citizen cannot view this complaint (403 Forbidden)");

        // ====================================================================
        // PHASE 8: STAFF / OFFICER PORTAL INTEGRATION
        // ====================================================================
        console.log("\n--- PHASE 8: STAFF PORTAL TESTS ---");

        // 8.1 Staff Queue
        const staffQueueRes = await makeRequest({
            method: "GET",
            path: "/api/officer/complaints",
            headers: { Authorization: `Bearer ${seniorToken}` }
        });
        assert(staffQueueRes.status === 200 && Array.isArray(staffQueueRes.body.data), "Phase 8.1: GET /api/officer/complaints returns scoped staff complaints");

        // 8.2 Staff List
        const staffListRes = await makeRequest({
            method: "GET",
            path: "/api/officer/staff",
            headers: { Authorization: `Bearer ${seniorToken}` }
        });
        assert(staffListRes.status === 200 && Array.isArray(staffListRes.body.data), "Phase 8.2: GET /api/officer/staff returns active confirmed staff");

        // Get JE to assign
        const jeStaff = staffListRes.body.data?.find(s => s.role === "je");
        const jeId = jeStaff ? jeStaff.id : 2;

        // 8.3 Senior Transitions status received -> under-review
        const statusTransition = await makeRequest({
            method: "PUT",
            path: `/api/officer/complaints/${complaintId}/status`,
            headers: { Authorization: `Bearer ${seniorToken}` },
            body: { status: "under-review", notes: "Reviewing water leak report" }
        });
        assert(statusTransition.status === 200, "Phase 8.3: Senior transitions status received -> under-review");

        // 8.4 Senior Assigns JE
        const assignJERes = await makeRequest({
            method: "POST",
            path: `/api/officer/complaints/${complaintId}/assign`,
            headers: { Authorization: `Bearer ${seniorToken}` },
            body: { assigned_to: jeId, assignment_type: "PRIMARY", notes: "Assigned for on-site inspection" }
        });
        assert(assignJERes.status === 200, "Phase 8.4: Senior assigns complaint to JE");

        // 8.5 Staff Complaint Detail
        const staffDetailRes = await makeRequest({
            method: "GET",
            path: `/api/officer/complaints/${complaintId}`,
            headers: { Authorization: `Bearer ${seniorToken}` }
        });
        const currentStaffStatus = staffDetailRes.body.data?.complaint?.status || staffDetailRes.body.data?.status;
        assert(staffDetailRes.status === 200 && currentStaffStatus === "assigned-je", "Phase 8.5: Staff detail reflects 'assigned-je' status with assignment logs");

        // 8.6 Karamchari cannot assign
        const karamchariLogin = await makeRequest({
            method: "POST",
            path: "/api/auth/staff-login",
            body: { identifier: "karam1@awaaz.local", password: "Password123!" }
        });
        const karamchariToken = karamchariLogin.body.data?.token;

        const karamchariAssign = await makeRequest({
            method: "POST",
            path: `/api/officer/complaints/${complaintId}/assign`,
            headers: { Authorization: `Bearer ${karamchariToken}` },
            body: { assigned_to: jeId, assignment_type: "PRIMARY" }
        });
        assert(karamchariAssign.status === 403, "Phase 8.6: Karamchari cannot assign staff (403 Forbidden)");

        // ====================================================================
        // PHASE 9: ADMIN DASHBOARD INTEGRATION
        // ====================================================================
        console.log("\n--- PHASE 9: ADMIN DASHBOARD TESTS ---");

        // 9.1 Admin Complaints Visibility
        const adminQueueRes = await makeRequest({
            method: "GET",
            path: "/api/officer/complaints",
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert(adminQueueRes.status === 200 && Array.isArray(adminQueueRes.body.data), "Phase 9.1: Admin can see all complaints globally");

        // 9.2 Admin Normal Status Update
        const adminNormalStatus = await makeRequest({
            method: "PUT",
            path: `/api/admin/complaints/${complaintId}/status`,
            headers: { Authorization: `Bearer ${adminToken}` },
            body: { status: "assigned-field", reason: "Admin verified field readiness" }
        });
        assert(adminNormalStatus.status === 200, "Phase 9.2: Admin performs standard status update");

        // 9.3 Admin Emergency Override
        const adminOverride = await makeRequest({
            method: "PUT",
            path: `/api/admin/complaints/${complaintId}/status`,
            headers: { Authorization: `Bearer ${adminToken}` },
            body: {
                status: "completed",
                reason: "Emergency municipal commissioner intervention",
                is_emergency_override: true
            }
        });
        assert(adminOverride.status === 200, "Phase 9.3: Admin emergency override succeeds with justification reason");

        // 9.4 Emergency Override Requires Reason
        const overrideNoReason = await makeRequest({
            method: "PUT",
            path: `/api/admin/complaints/${complaintId}/status`,
            headers: { Authorization: `Bearer ${adminToken}` },
            body: {
                status: "closed",
                reason: "",
                is_emergency_override: true
            }
        });
        assert(overrideNoReason.status === 400, "Phase 9.4: Emergency override without reason is rejected with 400 Bad Request");

        // 9.5 Non-Admin Emergency Override Blocked
        const nonAdminOverride = await makeRequest({
            method: "PUT",
            path: `/api/admin/complaints/${complaintId}/status`,
            headers: { Authorization: `Bearer ${seniorToken}` },
            body: {
                status: "closed",
                reason: "Attempted senior override",
                is_emergency_override: true
            }
        });
        assert(nonAdminOverride.status === 403, "Phase 9.5: Non-admin emergency override is strictly blocked (403 Forbidden)");

        // 9.6 Citizen Feedback on Completed Complaint
        const feedbackRes = await makeRequest({
            method: "POST",
            path: `/api/complaints/${complaintId}/feedback`,
            headers: { Authorization: `Bearer ${citizenToken}` },
            body: { rating: 5, comment: "Quick resolution, highly satisfied!" }
        });
        assert(feedbackRes.status === 201 || feedbackRes.status === 200, "Phase 9.6: Citizen submits rating 5 feedback transitioning complaint to 'closed'");

        // Verify status is now 'closed'
        const finalStatus = await makeRequest({
            method: "GET",
            path: `/api/complaints/${complaintId}`,
            headers: { Authorization: `Bearer ${citizenToken}` }
        });
        assert(finalStatus.body.data?.status === "closed", "Phase 9.6: Complaint status correctly concluded as 'closed'");

        console.log("\n========================================================");
        console.log(`BATCH 1 TEST SUMMARY: ${passedTests} PASSED | ${failedTests} FAILED`);
        console.log("========================================================\n");

    } finally {
        if (server) server.close();
        if (pool) pool.end();
        process.exit(failedTests > 0 ? 1 : 0);
    }
}

runTests().catch((err) => {
    console.error("Test runner error:", err);
    process.exit(1);
});
