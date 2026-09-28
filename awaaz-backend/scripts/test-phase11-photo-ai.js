const http = require("http");
const db = require("../db");
const jwt = require("jsonwebtoken");
const geminiService = require("../services/geminiService");

const JWT_SECRET = process.env.JWT_SECRET || "sih2026_awaaz_ai_jwt_secret_dev_key_very_secure_indore_32char";

// Helper: HTTP request
function makeRequest(options, postData = null) {
    return new Promise((resolve, reject) => {
        const opt = Object.assign({ agent: false }, options);
        if (!opt.headers) opt.headers = {};
        opt.headers['connection'] = 'close';
        const req = http.request(opt, (res) => {
            let data = "";
            res.on("data", (chunk) => { data += chunk; });
            res.on("end", () => {
                let parsed = null;
                try {
                    parsed = JSON.parse(data);
                } catch {
                    parsed = data;
                }
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: parsed
                });
            });
        });

        req.on("error", (err) => reject(err));

        if (postData) {
            req.write(typeof postData === "string" ? postData : JSON.stringify(postData));
        }
        req.end();
    });
}

// Helper: DB query
function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

// Minimal 1x1 valid PNG image buffer
const SAMPLE_PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const samplePngBuffer = Buffer.from(SAMPLE_PNG_BASE64, "base64");

async function runPhase11Tests() {
    console.log("\n========================================================");
    console.log("   AWAAZ-AI PHASE 11: PHOTO AI VERIFICATION TEST SUITE  ");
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

    try {
        const express = require("express");
        const cors = require("cors");
        const app = express();
        app.use(cors());
        app.use(express.json());

        const complaintRoutes = require("../routes/complaints");
        const officerRoutes = require("../routes/officer");
        const aiRoutes = require("../routes/ai");

        app.use("/api/complaints", complaintRoutes);
        app.use("/api/officer", officerRoutes);
        app.use("/api/ai", aiRoutes);

        const TEST_PORT = 5053;
        const server = app.listen(TEST_PORT);
        console.log(`--- TEST SERVER RUNNING ON PORT ${TEST_PORT} ---\n`);

        // Fetch test users
        const citizens = await queryAsync("SELECT id, name, phone, role FROM users WHERE role = 'citizen' LIMIT 2");
        const seniors = await queryAsync("SELECT id, name, role, department_id FROM users WHERE role = 'senior' LIMIT 1");
        const depts = await queryAsync("SELECT id, name FROM departments LIMIT 1");

        const citizenA = citizens[0];
        const citizenB = citizens[1] || citizens[0];
        const seniorUser = seniors[0];
        const testDeptId = seniorUser.department_id || depts[0].id;

        const tokenCitizenA = jwt.sign({ id: citizenA.id, role: "citizen", phone: citizenA.phone }, JWT_SECRET, { expiresIn: "1h" });
        const tokenCitizenB = jwt.sign({ id: citizenB.id, role: "citizen", phone: citizenB.phone }, JWT_SECRET, { expiresIn: "1h" });
        const tokenSenior = jwt.sign({ id: seniorUser.id, role: "senior", department_id: seniorUser.department_id }, JWT_SECRET, { expiresIn: "1h" });

        console.log("--- TEST GROUP 1: Direct Multimodal Verification Service ---");

        // Create test complaint and evidence row
        const cmpRes = await queryAsync(
            `INSERT INTO complaints (complaint_number, citizen_id, department_id, title, description, category, priority, urgency, status)
             VALUES (?, ?, ?, 'Broken water main leaking on highway', 'Huge water main burst causing flooding on lane 3', 'WATER_SUPPLY', 'HIGH', 4, 'received')`,
            [`CMP-PHOTO-${Date.now()}`, citizenA.id, testDeptId]
        );
        const complaintId = cmpRes.insertId;

        const evRes = await queryAsync(
            `INSERT INTO complaint_evidence (complaint_id, uploaded_by, file_url, file_type, stage)
             VALUES (?, ?, '/uploads/test_water_defect.png', 'image/png', 'INITIAL_LODGE')`,
            [complaintId, citizenA.id]
        );
        const evidenceId = evRes.insertId;

        // Call verifyEvidencePhoto
        const photoResult = await geminiService.verifyEvidencePhoto(samplePngBuffer, "image/png", {
            complaint_id: complaintId,
            evidence_id: evidenceId,
            title: "Broken water main leaking on highway",
            category: "WATER_SUPPLY",
            stage: "INITIAL_LODGE"
        });

        assert(photoResult && typeof photoResult.status === "string", "Photo verification returned valid status");
        assert(
            ["VERIFIED_CLEAN", "VERIFIED_DEFECT_PERSISTS", "INCONCLUSIVE", "AI_UNAVAILABLE"].includes(photoResult.status),
            `Status is a recognized enum value: ${photoResult.status}`
        );
        assert(typeof photoResult.result_message === "string" && photoResult.result_message.length > 0, "Photo verification returned result message");

        // Verify database persistence in photo_verifications
        const dbPV = await queryAsync("SELECT * FROM photo_verifications WHERE evidence_id = ?", [evidenceId]);
        assert(dbPV.length > 0, "photo_verifications table recorded verification result");
        assert(dbPV[0].status === photoResult.status, "Stored status matches service output");

        // Verify audit trail in ai_audit_trail
        const auditPV = await queryAsync("SELECT * FROM ai_audit_trail WHERE complaint_id = ? AND audit_type = 'PHOTO_VERIFY'", [complaintId]);
        assert(auditPV.length > 0, "ai_audit_trail recorded PHOTO_VERIFY event");

        console.log("\n--- TEST GROUP 2: Photo Verification Authorization & API Retrieval ---");

        // Citizen A views photo verification of their own evidence
        const getPVA = await makeRequest({
            hostname: "localhost",
            port: TEST_PORT,
            path: `/api/ai/photo-verification/${evidenceId}`,
            method: "GET",
            headers: { Authorization: `Bearer ${tokenCitizenA}` }
        });
        assert(getPVA.status === 200 && getPVA.body.success === true, "Citizen A can view photo verification for their own evidence");
        assert(getPVA.body.data && getPVA.body.data.status, "Verification payload contains status");

        // Citizen B is blocked from viewing Citizen A's photo verification
        const getPVB = await makeRequest({
            hostname: "localhost",
            port: TEST_PORT,
            path: `/api/ai/photo-verification/${evidenceId}`,
            method: "GET",
            headers: { Authorization: `Bearer ${tokenCitizenB}` }
        });
        assert(getPVB.status === 403, "Citizen B is blocked from viewing Citizen A's photo verification (403 Forbidden)");

        // Senior officer can view photo verification for department complaint
        const getPVSenior = await makeRequest({
            hostname: "localhost",
            port: TEST_PORT,
            path: `/api/ai/photo-verification/${evidenceId}`,
            method: "GET",
            headers: { Authorization: `Bearer ${tokenSenior}` }
        });
        assert(getPVSenior.status === 200 && getPVSenior.body.success === true, "Senior officer can view photo verification for department grievance");

        console.log("\n--- TEST GROUP 3: Evidence Query Metadata Integration ---");

        // Verify GET /api/complaints/:id includes evidence with photo AI fields
        const getCmpDetail = await makeRequest({
            hostname: "localhost",
            port: TEST_PORT,
            path: `/api/complaints/${complaintId}`,
            method: "GET",
            headers: { Authorization: `Bearer ${tokenCitizenA}` }
        });
        assert(getCmpDetail.status === 200 && getCmpDetail.body.success === true, "GET /api/complaints/:id returns 200 OK");
        assert(Array.isArray(getCmpDetail.body.data?.evidence), "Complaint detail includes evidence array");
        assert(
            getCmpDetail.body.data.evidence.some(e => e.id === evidenceId && e.photo_ai_status),
            "Evidence array includes real photo_ai_status from photo_verifications"
        );

        console.log("\n--- TEST GROUP 4: Failure Resilience ---");

        // Call verification with null/corrupted buffer -> should return INCONCLUSIVE without crashing
        const failResult = await geminiService.verifyEvidencePhoto(null, "image/png", { complaint_id: complaintId });
        assert(failResult.status === "INCONCLUSIVE", "Corrupted or missing image returns INCONCLUSIVE without throwing");

        // Ensure no API keys or secrets are stored in photo_verifications
        const pvRecordStr = JSON.stringify(dbPV[0]);
        assert(!pvRecordStr.includes(process.env.GEMINI_API_KEY), "Gemini API key is NEVER stored in photo_verifications");
        assert(!pvRecordStr.includes("password_hash"), "password_hash is NEVER stored in photo_verifications");

        server.close(() => {
            console.log("\n========================================================");
            console.log(`PHASE 11 TEST RUN SUMMARY: ${passedTests}/${totalTests} PASSED, ${failedTests} FAILED`);
            console.log("========================================================\n");

            if (failedTests > 0) {
                process.exit(1);
            } else {
                process.exit(0);
            }
        });

    } catch (err) {
        console.error("❌ Fatal test error:", err);
        process.exit(1);
    }
}

runPhase11Tests();
