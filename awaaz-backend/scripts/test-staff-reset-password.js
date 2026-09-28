const http = require("http");
const express = require("express");
const cors = require("cors");
const db = require("../db");
const bcrypt = require("bcrypt");
const authRoutes = require("../routes/auth");
const otpService = require("../services/otpService");

function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

function makeRequest(port, method, path, body = null, token = null) {
    return new Promise((resolve, reject) => {
        const payload = body ? JSON.stringify(body) : null;
        const headers = { "Content-Type": "application/json" };
        if (token) headers["Authorization"] = `Bearer ${token}`;
        if (payload) headers["Content-Length"] = Buffer.byteLength(payload);

        const req = http.request({
            hostname: "127.0.0.1",
            port,
            path,
            method,
            headers
        }, (res) => {
            let data = "";
            res.on("data", (chunk) => { data += chunk; });
            res.on("end", () => {
                let parsed = null;
                try {
                    parsed = JSON.parse(data);
                } catch {
                    parsed = data;
                }
                resolve({ status: res.statusCode, body: parsed });
            });
        });

        req.on("error", (err) => reject(err));
        if (payload) req.write(payload);
        req.end();
    });
}

async function runResetPasswordTests() {
    console.log("\n========================================================");
    console.log("   AWAAZ-AI: STAFF RESET PASSWORD TEST SUITE            ");
    console.log("========================================================\n");

    let totalTests = 0;
    let passedTests = 0;
    let failedTests = 0;

    function assert(condition, testName, failureReason = "") {
        totalTests++;
        if (condition) {
            passedTests++;
            console.log(`  ✅ PASS: ${testName}`);
        } else {
            failedTests++;
            console.log(`  ❌ FAIL: ${testName}`);
            if (failureReason) console.log(`     Reason: ${failureReason}`);
        }
    }

    const app = express();
    app.use(cors());
    app.use(express.json());
    app.use("/api/auth", authRoutes);

    const TEST_PORT = 5058;
    const server = app.listen(TEST_PORT);

    try {
        // Setup dedicated test staff account
        const testStaffEmail = "reset_test_officer@awaaz.local";
        const testStaffPhone = "9988776655";
        const initialPw = "InitialPass@123";
        const initialHash = await bcrypt.hash(initialPw, 10);

        await queryAsync("DELETE FROM users WHERE email = ? OR phone = ?", [testStaffEmail, testStaffPhone]);
        await queryAsync(
            `INSERT INTO users (name, email, phone, role, is_active, is_role_confirmed, password_hash, created_at)
             VALUES ('Reset Test Staff', ?, ?, 'senior', 1, 1, ?, NOW())`,
            [testStaffEmail, testStaffPhone, initialHash]
        );

        // Setup a test citizen account for role boundary test
        const testCitizenPhone = "9988770000";
        const testCitizenEmail = "citizen_reset_test@awaaz.local";
        await queryAsync("DELETE FROM users WHERE email = ? OR phone = ?", [testCitizenEmail, testCitizenPhone]);
        await queryAsync(
            `INSERT INTO users (name, email, phone, role, is_active, is_role_confirmed, password_hash, created_at)
             VALUES ('Test Citizen', ?, ?, 'citizen', 1, 1, ?, NOW())`,
            [testCitizenEmail, testCitizenPhone, initialHash]
        );

        // Reset rate limit store before testing
        otpService.resetRateLimit();

        // --------------------------------------------------------------------
        // 1. Valid reset request
        // --------------------------------------------------------------------
        const reqRes1 = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/request", {
            identifier: testStaffEmail
        });
        assert(
            reqRes1.status === 200 && reqRes1.body?.success === true,
            "1. Valid reset verification request returns 200 generic success",
            JSON.stringify(reqRes1.body)
        );

        // --------------------------------------------------------------------
        // 2. Invalid verification OTP
        // --------------------------------------------------------------------
        const invalidOtpRes = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/confirm", {
            identifier: testStaffEmail,
            otp: "999999", // Wrong OTP
            new_password: "NewStrongPassword@123",
            confirm_password: "NewStrongPassword@123"
        });
        assert(
            invalidOtpRes.status === 401 && invalidOtpRes.body?.error?.code === "INVALID_OTP",
            "2. Invalid verification code rejected with 401 INVALID_OTP",
            JSON.stringify(invalidOtpRes.body)
        );

        // --------------------------------------------------------------------
        // 3. Reset unknown account
        // --------------------------------------------------------------------
        const unknownReq = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/request", {
            identifier: "nonexistent_officer@awaaz.local"
        });
        const unknownConfirm = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/confirm", {
            identifier: "nonexistent_officer@awaaz.local",
            otp: "123456",
            new_password: "NewStrongPassword@123",
            confirm_password: "NewStrongPassword@123"
        });
        assert(
            unknownReq.status === 200 &&
            unknownConfirm.status === 400 &&
            unknownConfirm.body?.error?.code === "INVALID_RESET_REQUEST",
            "3. Reset unknown account gives generic message on request and 400 on confirm (no user enumeration)",
            JSON.stringify(unknownConfirm.body)
        );

        // --------------------------------------------------------------------
        // 4. Weak password rejection (<8 characters)
        // --------------------------------------------------------------------
        const weakPwRes = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/confirm", {
            identifier: testStaffEmail,
            otp: "123456",
            new_password: "short",
            confirm_password: "short"
        });
        assert(
            weakPwRes.status === 400 && weakPwRes.body?.error?.code === "WEAK_PASSWORD",
            "4. Weak password (<8 chars) rejected with 400 WEAK_PASSWORD",
            JSON.stringify(weakPwRes.body)
        );

        // --------------------------------------------------------------------
        // 5. Mismatched confirmation
        // --------------------------------------------------------------------
        const mismatchRes = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/confirm", {
            identifier: testStaffEmail,
            otp: "123456",
            new_password: "NewStrongPassword@123",
            confirm_password: "DifferentPassword@456"
        });
        assert(
            mismatchRes.status === 400 && mismatchRes.body?.error?.code === "PASSWORD_MISMATCH",
            "5. Mismatched confirmation password rejected with 400 PASSWORD_MISMATCH",
            JSON.stringify(mismatchRes.body)
        );

        // --------------------------------------------------------------------
        // 6. Successful bcrypt password update
        // --------------------------------------------------------------------
        // Send a fresh request for testStaffEmail to have an active un-used OTP
        otpService.resetRateLimit();
        await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/request", {
            identifier: testStaffEmail
        });

        const newPw = "UpdatedSecurePassword@2026";
        const successConfirm = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/confirm", {
            identifier: testStaffEmail,
            otp: "123456",
            new_password: newPw,
            confirm_password: newPw
        });

        const [updatedUser] = await queryAsync("SELECT password_hash FROM users WHERE email = ?", [testStaffEmail]);
        const isBcryptHash = await bcrypt.compare(newPw, updatedUser?.password_hash || "");

        assert(
            successConfirm.status === 200 &&
            successConfirm.body?.success === true &&
            Boolean(isBcryptHash),
            "6. Successful password update stores verified bcrypt hash in database",
            JSON.stringify(successConfirm.body)
        );

        // --------------------------------------------------------------------
        // 7. Old password rejected after reset
        // --------------------------------------------------------------------
        const oldLoginRes = await makeRequest(TEST_PORT, "POST", "/api/auth/staff-login", {
            identifier: testStaffEmail,
            password: initialPw
        });
        assert(
            oldLoginRes.status === 401 && oldLoginRes.body?.error?.code === "INVALID_CREDENTIALS",
            "7. Old password is rejected after password reset (401 INVALID_CREDENTIALS)",
            JSON.stringify(oldLoginRes.body)
        );

        // --------------------------------------------------------------------
        // 8. New password accepted
        // --------------------------------------------------------------------
        const newLoginRes = await makeRequest(TEST_PORT, "POST", "/api/auth/staff-login", {
            identifier: testStaffEmail,
            password: newPw
        });
        assert(
            newLoginRes.status === 200 &&
            Boolean(newLoginRes.body?.data?.token) &&
            newLoginRes.body?.data?.user?.email === testStaffEmail,
            "8. New password is accepted for staff login (200 + valid JWT)",
            JSON.stringify(newLoginRes.body)
        );

        // --------------------------------------------------------------------
        // 9. Citizen cannot reset staff password
        // --------------------------------------------------------------------
        // Attempting to confirm reset on a citizen account must fail
        const citizenConfirm = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/confirm", {
            identifier: testCitizenEmail,
            otp: "123456",
            new_password: "CitizenHackedPassword@123",
            confirm_password: "CitizenHackedPassword@123"
        });
        assert(
            citizenConfirm.status === 400 && citizenConfirm.body?.error?.code === "INVALID_RESET_REQUEST",
            "9. Citizen account strictly cannot reset staff password (400 INVALID_RESET_REQUEST)",
            JSON.stringify(citizenConfirm.body)
        );

        // --------------------------------------------------------------------
        // 10. Password / hash / secret not leaked in responses
        // --------------------------------------------------------------------
        const rawResponseStr = JSON.stringify(successConfirm.body) + JSON.stringify(newLoginRes.body);
        const secret = process.env.JWT_SECRET || "sih2026_awaaz_ai_jwt_secret_dev_key_very_secure_indore_32char";
        const hasLeakedHash = rawResponseStr.includes("$2b$") || rawResponseStr.includes("$2a$");
        const hasLeakedSecret = rawResponseStr.includes(secret);
        assert(
            !hasLeakedHash && !hasLeakedSecret,
            "10. Password hash and JWT secrets are never leaked in response payloads"
        );

        // --------------------------------------------------------------------
        // 11. SQL injection protection
        // --------------------------------------------------------------------
        const sqlInjectionReq = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/request", {
            identifier: "' OR '1'='1' --"
        });
        const sqlInjectionConfirm = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/confirm", {
            identifier: "' OR '1'='1' --",
            otp: "123456",
            new_password: "SqlInjectionAttempt@123",
            confirm_password: "SqlInjectionAttempt@123"
        });
        assert(
            sqlInjectionReq.status === 200 && sqlInjectionConfirm.status === 400,
            "11. SQL injection payload is safely handled via parameterized queries without bypass"
        );

        // --------------------------------------------------------------------
        // 12. Rate limiting verification
        // --------------------------------------------------------------------
        otpService.resetRateLimit();
        // Max 3 requests allowed per window in otpService
        await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/request", { identifier: testStaffEmail });
        await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/request", { identifier: testStaffEmail });
        await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/request", { identifier: testStaffEmail });
        const rateLimitedRes = await makeRequest(TEST_PORT, "POST", "/api/auth/reset-password/request", { identifier: testStaffEmail });
        assert(
            rateLimitedRes.status === 429 && rateLimitedRes.body?.error?.code === "RATE_LIMIT_EXCEEDED",
            "12. Rate limiting triggers after request quota exceeded (429 RATE_LIMIT_EXCEEDED)",
            JSON.stringify(rateLimitedRes.body)
        );

        // Clean up test users
        await queryAsync("DELETE FROM users WHERE email = ? OR phone = ?", [testStaffEmail, testStaffPhone]);
        await queryAsync("DELETE FROM users WHERE email = ? OR phone = ?", [testCitizenEmail, testCitizenPhone]);

    } catch (err) {
        console.error("❌ Test suite encountered fatal error:", err);
        failedTests++;
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }

    console.log("\n========================================================");
    console.log(`TOTAL STAFF RESET PASSWORD TESTS: ${totalTests}`);
    console.log(`PASSED: ${passedTests}`);
    console.log(`FAILED: ${failedTests}`);
    console.log("========================================================\n");

    if (failedTests > 0) {
        process.exit(1);
    }
}

runResetPasswordTests().then(() => {
    process.exit(0);
}).catch((err) => {
    console.error(err);
    process.exit(1);
});
