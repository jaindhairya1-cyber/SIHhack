const express = require("express");
const http = require("http");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const db = require("../db");
const authRoutes = require("../routes/auth");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");
const otpService = require("../services/otpService");

require("dotenv").config();

const TEST_PORT = 5050;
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

// Helper: HTTP request wrapper using native fetch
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

let testServer;
const resultsSummary = [];

function assert(condition, message, extra = null) {
    if (condition) {
        console.log(`  ✅ PASS: ${message}`);
        resultsSummary.push({ status: "PASS", message });
    } else {
        console.error(`  ❌ FAIL: ${message}`, extra ? JSON.stringify(extra) : "");
        resultsSummary.push({ status: "FAIL", message });
    }
}

async function setupTestApp() {
    const app = express();
    app.use(express.json());

    // Mount Auth Routes
    app.use("/api/auth", authRoutes);

    // Protected Test Routes for Role Middleware validation
    app.get("/api/test-admin-only", authMiddleware, roleMiddleware("admin"), (req, res) => {
        res.json({ success: true, message: "Admin route accessed" });
    });

    app.get("/api/test-staff-only", authMiddleware, roleMiddleware("senior", "admin", "je", "karamchari"), (req, res) => {
        res.json({ success: true, message: "Staff route accessed" });
    });

    app.get("/api/test-citizen-only", authMiddleware, roleMiddleware("citizen"), (req, res) => {
        res.json({ success: true, message: "Citizen route accessed" });
    });

    return new Promise((resolve) => {
        testServer = app.listen(TEST_PORT, () => {
            resolve();
        });
    });
}

async function runTests() {
    console.log("\n========================================================");
    console.log("   AWAAZ-AI PHASE 2 BACKEND AUTHENTICATION TEST SUITE   ");
    console.log("========================================================\n");

    try {
        // --- 0. Database & Environment Check ---
        console.log("--- TEST GROUP 0: Environment & Database Connection ---");
        const dbCheck = await queryAsync("SELECT 1 AS ok");
        assert(dbCheck && dbCheck[0].ok === 1, "Database connection verified");
        assert(Boolean(process.env.JWT_SECRET), "JWT_SECRET is present in environment");

        // Seed / prepare test accounts
        const testPasswordHash = await bcrypt.hash("Password123!", 10);

        // 1. Active Admin
        await queryAsync(`
            INSERT INTO users (name, email, phone, password_hash, role, is_active, is_role_confirmed)
            VALUES ('Phase2 Test Admin', 'test_admin_phase2@awaaz.local', '9999900001', ?, 'admin', TRUE, TRUE)
            ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'admin', is_active = TRUE, is_role_confirmed = TRUE
        `, [testPasswordHash]);

        // 2. Inactive / Unconfirmed Staff (e.g. legacy migrated JE)
        await queryAsync(`
            INSERT INTO users (name, email, phone, password_hash, role, is_active, is_role_confirmed)
            VALUES ('Phase2 Test Inactive JE', 'test_inactive_je@awaaz.local', '9999900002', ?, 'je', FALSE, FALSE)
            ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'je', is_active = FALSE, is_role_confirmed = FALSE
        `, [testPasswordHash]);

        // 3. Test Citizen with guaranteed email and phone
        await queryAsync(`
            INSERT INTO users (name, email, phone, password_hash, role, is_active, is_role_confirmed)
            VALUES ('Phase2 Test Citizen', 'test_citizen_phase2@awaaz.local', '9999900003', ?, 'citizen', TRUE, TRUE)
            ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'citizen', name = 'Phase2 Test Citizen', is_active = TRUE, is_role_confirmed = TRUE
        `, [testPasswordHash]);

        console.log("  Test accounts seeded successfully.\n");

        // Start Test Server
        await setupTestApp();
        console.log(`--- TEST SERVER RUNNING ON PORT ${TEST_PORT} ---\n`);

        // --- 1. POST /api/auth/send-otp ---
        console.log("--- TEST GROUP 1: Send OTP ---");
        const testPhone = "9876543210";
        otpService.resetRateLimit(); // Clean rate limit for fresh run

        // 1.1 Valid phone
        const sendRes1 = await request("POST", "/api/auth/send-otp", { phone: testPhone });
        assert(sendRes1.status === 200, "Valid phone returns 200 OK");
        assert(sendRes1.data.success === true, "Send OTP returns success: true");
        assert(sendRes1.data.data.expires_in_seconds === 300, "Send OTP returns expires_in_seconds = 300");

        // 1.2 Invalid phone (letters, short)
        const sendResInvalid = await request("POST", "/api/auth/send-otp", { phone: "123" });
        assert(sendResInvalid.status === 400, "Invalid short phone returns 400 Bad Request");
        assert(sendResInvalid.data.error.code === "VALIDATION_ERROR", "Error code is VALIDATION_ERROR");

        const sendResEmpty = await request("POST", "/api/auth/send-otp", {});
        assert(sendResEmpty.status === 400, "Missing phone returns 400 Bad Request");

        // --- 2. Rate Limiting on OTP ---
        console.log("\n--- TEST GROUP 2: OTP Rate Limiting (3 per 10 min) ---");
        const rateLimitPhone = "9876500001";
        otpService.resetRateLimit(); // Reset all rate limits for this isolated test

        const req1 = await request("POST", "/api/auth/send-otp", { phone: rateLimitPhone });
        assert(req1.status === 200, "Rate limit 1st request -> 200 OK");

        const req2 = await request("POST", "/api/auth/send-otp", { phone: rateLimitPhone });
        assert(req2.status === 200, "Rate limit 2nd request -> 200 OK");

        const req3 = await request("POST", "/api/auth/send-otp", { phone: rateLimitPhone });
        assert(req3.status === 200, "Rate limit 3rd request -> 200 OK");

        const req4 = await request("POST", "/api/auth/send-otp", { phone: rateLimitPhone });
        assert(req4.status === 429, "Rate limit 4th request -> 429 Too Many Requests");
        assert(req4.data.error.code === "RATE_LIMIT_EXCEEDED", "Error code is RATE_LIMIT_EXCEEDED");

        // --- 3. POST /api/auth/verify-otp ---
        console.log("\n--- TEST GROUP 3: Verify OTP ---");
        const verifyPhone = "9876500002";
        otpService.resetRateLimit();

        // Send OTP first
        await request("POST", "/api/auth/send-otp", { phone: verifyPhone });

        // 3.1 Wrong OTP (1st attempt)
        const wrongVerify1 = await request("POST", "/api/auth/verify-otp", { phone: verifyPhone, otp: "000000" });
        assert(wrongVerify1.status === 401, "Wrong OTP returns 401 Unauthorized");
        assert(wrongVerify1.data.error.code === "INVALID_OTP", "Wrong OTP error code is INVALID_OTP");

        // 3.2 Wrong OTP attempts (2nd through 5th attempt)
        await request("POST", "/api/auth/verify-otp", { phone: verifyPhone, otp: "000000" }); // 2nd
        await request("POST", "/api/auth/verify-otp", { phone: verifyPhone, otp: "000000" }); // 3rd
        await request("POST", "/api/auth/verify-otp", { phone: verifyPhone, otp: "000000" }); // 4th
        const wrongVerify5 = await request("POST", "/api/auth/verify-otp", { phone: verifyPhone, otp: "000000" }); // 5th
        assert(wrongVerify5.status === 400, "5th wrong attempt returns 400");
        assert(wrongVerify5.data.error.code === "OTP_ATTEMPTS_EXCEEDED", "After 5 failed attempts, code is OTP_ATTEMPTS_EXCEEDED");

        // 3.3 New OTP -> Correct dev OTP (123456)
        const freshPhone = "9876500003";
        otpService.resetRateLimit();
        await request("POST", "/api/auth/send-otp", { phone: freshPhone });

        const correctVerify = await request("POST", "/api/auth/verify-otp", { phone: freshPhone, otp: "123456" });
        assert(correctVerify.status === 200, "Correct dev OTP returns 200 OK");
        assert(Boolean(correctVerify.data.data.token), "Verification returns JWT token");
        assert(correctVerify.data.data.user.role === "citizen", "User role is citizen");
        assert(correctVerify.data.data.user.password_hash === undefined, "password_hash is NEVER exposed");

        const citizenToken = correctVerify.data.data.token;

        // 3.4 Reusing already used OTP
        const reuseVerify = await request("POST", "/api/auth/verify-otp", { phone: freshPhone, otp: "123456" });
        assert(reuseVerify.status === 401, "Reusing already used OTP returns 401");

        // --- 4. GET /api/auth/me ---
        console.log("\n--- TEST GROUP 4: Get Current User (GET /api/auth/me) ---");
        // 4.1 Valid token
        const meRes = await request("GET", "/api/auth/me", null, citizenToken);
        assert(meRes.status === 200, "GET /me with valid token returns 200 OK");
        assert(meRes.data.data.user.phone === freshPhone, "GET /me returns user matching database record");
        assert(meRes.data.data.user.role === "citizen", "GET /me returns role = citizen");
        assert(meRes.data.data.user.password_hash === undefined, "GET /me does not leak password_hash");

        // 4.2 Missing token
        const meMissing = await request("GET", "/api/auth/me");
        assert(meMissing.status === 401, "GET /me without token returns 401 Unauthorized");
        assert(meMissing.data.error.code === "UNAUTHORIZED", "Error code is UNAUTHORIZED");

        // 4.3 Invalid / tampered token
        const meTampered = await request("GET", "/api/auth/me", null, "invalid.jwt.token");
        assert(meTampered.status === 401, "GET /me with tampered token returns 401 Unauthorized");
        assert(meTampered.data.error.code === "UNAUTHORIZED", "Error code is UNAUTHORIZED");

        // --- 5. Staff Login (POST /api/auth/staff-login) ---
        console.log("\n--- TEST GROUP 5: Staff Login ---");
        // 5.1 Valid active Admin
        const staffSuccess = await request("POST", "/api/auth/staff-login", {
            identifier: "test_admin_phase2@awaaz.local",
            password: "Password123!"
        });
        assert(staffSuccess.status === 200, "Active admin login returns 200 OK");
        assert(Boolean(staffSuccess.data.data.token), "Staff login returns JWT");
        assert(staffSuccess.data.data.user.role === "admin", "Staff user role is admin");
        assert(staffSuccess.data.data.user.password_hash === undefined, "password_hash is NOT returned");

        const adminToken = staffSuccess.data.data.token;

        // 5.2 Invalid password
        const staffWrongPass = await request("POST", "/api/auth/staff-login", {
            identifier: "test_admin_phase2@awaaz.local",
            password: "WrongPassword!"
        });
        assert(staffWrongPass.status === 401, "Invalid staff password returns 401 Unauthorized");
        assert(staffWrongPass.data.error.code === "INVALID_CREDENTIALS", "Error code is INVALID_CREDENTIALS");

        // 5.3 Inactive / Unconfirmed staff
        const staffInactive = await request("POST", "/api/auth/staff-login", {
            identifier: "test_inactive_je@awaaz.local",
            password: "Password123!"
        });
        assert(staffInactive.status === 403, "Inactive/unconfirmed staff returns 403 Forbidden");
        assert(staffInactive.data.error.code === "ACCOUNT_INACTIVE", "Error code is ACCOUNT_INACTIVE");

        // 5.4 Citizen attempting staff login
        const citizenAsStaff = await request("POST", "/api/auth/staff-login", {
            identifier: "test_citizen_phase2@awaaz.local",
            password: "Password123!"
        });
        assert(citizenAsStaff.status === 403, "Citizen attempting staff login returns 403 Forbidden", citizenAsStaff);
        assert(citizenAsStaff.data?.error?.code === "FORBIDDEN", "Error code is FORBIDDEN", citizenAsStaff);

        // --- 6. Role Middleware & Route Protection ---
        console.log("\n--- TEST GROUP 6: Role Authorization Middleware ---");
        // 6.1 Admin accessing admin-only route
        const adminOnAdmin = await request("GET", "/api/test-admin-only", null, adminToken);
        assert(adminOnAdmin.status === 200, "Admin can access admin-only route (200 OK)");

        // 6.2 Citizen accessing admin-only route
        const citizenOnAdmin = await request("GET", "/api/test-admin-only", null, citizenToken);
        assert(citizenOnAdmin.status === 403, "Citizen blocked from admin-only route (403 Forbidden)");
        assert(citizenOnAdmin.data.error.code === "FORBIDDEN", "Role rejection returns FORBIDDEN code");

        // 6.3 Citizen accessing staff-only route
        const citizenOnStaff = await request("GET", "/api/test-staff-only", null, citizenToken);
        assert(citizenOnStaff.status === 403, "Citizen blocked from staff-only route (403 Forbidden)");

        // 6.4 Citizen accessing citizen-only route
        const citizenOnCitizen = await request("GET", "/api/test-citizen-only", null, citizenToken);
        assert(citizenOnCitizen.status === 200, "Citizen can access citizen-only route (200 OK)");

        // 6.5 Unauthenticated request to protected route
        const unauthOnRoute = await request("GET", "/api/test-admin-only");
        assert(unauthOnRoute.status === 401, "Unauthenticated request returns 401 Unauthorized");

        // --- 7. POST /api/auth/logout ---
        console.log("\n--- TEST GROUP 7: Logout ---");
        const logoutRes = await request("POST", "/api/auth/logout", null, citizenToken);
        assert(logoutRes.status === 200, "Logout returns 200 OK");
        assert(logoutRes.data.success === true, "Logout returns success: true");

    } catch (err) {
        console.error("❌ Exception during test run:", err);
    } finally {
        if (testServer) {
            testServer.close();
        }
        db.end();

        // Print final summary
        console.log("\n========================================================");
        const passed = resultsSummary.filter(r => r.status === "PASS").length;
        const failed = resultsSummary.filter(r => r.status === "FAIL").length;
        console.log(`TOTAL TESTS: ${resultsSummary.length} | PASSED: ${passed} | FAILED: ${failed}`);
        console.log("========================================================\n");

        if (failed > 0) {
            process.exit(1);
        } else {
            process.exit(0);
        }
    }
}

runTests();
