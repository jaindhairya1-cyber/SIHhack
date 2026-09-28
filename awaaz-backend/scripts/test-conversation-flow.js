const http = require("http");
const db = require("../db");
const conversationService = require("../services/conversationService");
const authRoutes = require("../routes/auth");
const complaintRoutes = require("../routes/complaints");
const express = require("express");
const cors = require("cors");

// Helper: DB query promise
function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

// Helper: JSON request wrapper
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

async function runConversationTests() {
    console.log("\n========================================================");
    console.log("   AWAAZ-AI: CONVERSATIONAL FEATURES & REGRESSION SUITE   ");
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
        // ====================================================================
        // SECTION 1: FEATURE 1 — LANGUAGE DETECTION
        // ====================================================================
        console.log("--- SECTION 1: Language Detection Tests ---");

        // 1. English detection
        const langEn = conversationService.detectLanguage("There is a pothole on my road");
        const ctxEn0 = conversationService.createInitialConversation();
        const turnEn = conversationService.processConversationTurn(ctxEn0, "There is a pothole on my road");
        assert(
            langEn === "ENGLISH" &&
            turnEn.nextContext.language === "ENGLISH" &&
            turnEn.assistantMessage.includes("Public Works (PWD)") &&
            turnEn.assistantMessage.includes("add an attachment"),
            "1. English detection: 'There is a pothole on my road' -> ENGLISH and English response"
        );

        // 2. Hindi detection (Devanagari)
        const langHi = conversationService.detectLanguage("मेरी सड़क पर बहुत बड़ा गड्ढा है");
        const ctxHi0 = conversationService.createInitialConversation();
        const turnHi = conversationService.processConversationTurn(ctxHi0, "मेरी सड़क पर बहुत बड़ा गड्ढा है");
        assert(
            langHi === "HINDI" &&
            turnHi.nextContext.language === "HINDI" &&
            turnHi.assistantMessage.includes("Public Works (PWD)") &&
            turnHi.assistantMessage.includes("फोटो या वीडियो"),
            "2. Hindi detection: 'मेरी सड़क पर बहुत बड़ा गड्ढा है' -> HINDI and Hindi response"
        );

        // 3. Hinglish detection
        const langHing = conversationService.detectLanguage("mere area me street light kaam nahi kar rahi hai");
        const ctxHing0 = conversationService.createInitialConversation();
        const turnHing = conversationService.processConversationTurn(ctxHing0, "mere area me street light kaam nahi kar rahi hai");
        assert(
            langHing === "HINGLISH" &&
            turnHing.nextContext.language === "HINGLISH" &&
            turnHing.assistantMessage.includes("Electricity Board") &&
            turnHing.assistantMessage.includes("attachment"),
            "3. Hinglish detection: 'mere area me street light kaam nahi kar rahi hai' -> HINGLISH and Hinglish response"
        );

        // 4. Mixed-language detection
        const langMixed1 = conversationService.detectLanguage("road pe bohot bada pothole hai and paani leak ho raha hai");
        const langMixed2 = conversationService.detectLanguage("मेन रोड पर street light खराब है");
        assert(
            langMixed1 === "HINGLISH" && langMixed2 === "HINDI",
            "4. Mixed-language detection: Latin-Hindi mix -> HINGLISH, Devanagari mix -> HINDI"
        );

        // 5. Short commands don't change detected complaint language incorrectly
        let ctxLangLock = conversationService.createInitialConversation();
        let rLock1 = conversationService.processConversationTurn(ctxLangLock, "There is a deep pothole on the road");
        assert(rLock1.nextContext.language === "ENGLISH", "5a. Initial problem detected as ENGLISH");
        let rLock2 = conversationService.processConversationTurn(rLock1.nextContext, "no");
        assert(
            rLock2.nextContext.language === "ENGLISH" &&
            rLock2.assistantMessage.includes("location or address"),
            "5b. Short reply 'no' maintains ENGLISH language in state and response"
        );
        let rLock3 = conversationService.processConversationTurn(rLock2.nextContext, "haan");
        assert(
            rLock3.nextContext.language === "ENGLISH",
            "5c. Short reply 'haan' does not flip complaint language away from ENGLISH"
        );

        // ====================================================================
        // SECTION 2: FEATURE 2 — CANCEL CURRENT COMPLAINT
        // ====================================================================
        console.log("\n--- SECTION 2: Cancel Command Tests ---");

        // 6. Cancel during initial problem
        let ctxCancel1 = conversationService.createInitialConversation();
        let resCancel1 = conversationService.processConversationTurn(ctxCancel1, "cancel");
        assert(
            resCancel1.nextContext.state === "INITIAL_PROBLEM" &&
            resCancel1.shouldClearFiles === true &&
            resCancel1.shouldSubmit !== true &&
            resCancel1.nextContext.draft.description === "",
            "6. Cancel during initial problem safely resets to INITIAL_PROBLEM with blank draft"
        );

        // 7. Cancel during attachment decision
        let ctxCancel2 = conversationService.createInitialConversation();
        let turnC1 = conversationService.processConversationTurn(ctxCancel2, "street light not working");
        assert(turnC1.nextContext.state === "ATTACHMENT_DECISION", "7a. Pre-condition: in ATTACHMENT_DECISION");
        let turnC2 = conversationService.processConversationTurn(turnC1.nextContext, "cancel complaint");
        assert(
            turnC2.nextContext.state === "INITIAL_PROBLEM" &&
            turnC2.nextContext.draft.description === "" &&
            turnC2.nextContext.draft.department === "" &&
            turnC2.shouldClearFiles === true &&
            turnC2.shouldSubmit !== true,
            "7b. Cancel during attachment decision clears draft and returns to INITIAL_PROBLEM"
        );

        // 8. Cancel during address
        let ctxCancel3 = conversationService.createInitialConversation();
        let turnA1 = conversationService.processConversationTurn(ctxCancel3, "street light not working");
        let turnA2 = conversationService.processConversationTurn(turnA1.nextContext, "nhi");
        assert(turnA2.nextContext.state === "ADDRESS", "8a. Pre-condition: in ADDRESS");
        let turnA3 = conversationService.processConversationTurn(turnA2.nextContext, "cancel kar do");
        assert(
            turnA3.nextContext.state === "INITIAL_PROBLEM" &&
            turnA3.nextContext.draft.description === "" &&
            turnA3.nextContext.draft.address === null &&
            turnA3.shouldClearFiles === true &&
            turnA3.shouldSubmit !== true,
            "8b. Cancel during address clears draft and returns to INITIAL_PROBLEM"
        );

        // 9. Cancel results in no DB complaint (verified: shouldSubmit is never true on cancel)
        assert(
            turnC2.shouldSubmit !== true && turnA3.shouldSubmit !== true && resCancel1.shouldSubmit !== true,
            "9. Cancel produces no submit flag, ensuring no DB complaint is created"
        );

        // ====================================================================
        // SECTION 3: FEATURE 3 — RESET
        // ====================================================================
        console.log("\n--- SECTION 3: Reset Command Tests ---");

        // 10. Reset clears draft
        let ctxReset = conversationService.createInitialConversation();
        let rR1 = conversationService.processConversationTurn(ctxReset, "dirty contaminated water in colony");
        let rR2 = conversationService.processConversationTurn(rR1.nextContext, "no");
        let rR3 = conversationService.processConversationTurn(rR2.nextContext, "restart");
        assert(
            rR3.nextContext.state === "INITIAL_PROBLEM" &&
            rR3.nextContext.draft.description === "" &&
            rR3.nextContext.draft.department === "" &&
            rR3.nextContext.draft.address === null &&
            rR3.shouldClearFiles === true,
            "10. Reset command 'restart' completely clears draft and file states"
        );

        // 11. Reset allows a fresh complaint
        let rR4 = conversationService.processConversationTurn(rR3.nextContext, "overflowing sewage near market");
        assert(
            rR4.nextContext.state === "ATTACHMENT_DECISION" &&
            rR4.nextContext.draft.description === "overflowing sewage near market" &&
            rR4.nextContext.draft.department === "Water Supply & Sewerage" &&
            !rR4.nextContext.draft.description.includes("dirty contaminated water"),
            "11. Fresh complaint after reset starts clean with no residue from previous draft"
        );

        // ====================================================================
        // SECTION 4: FEATURE 4 — BACK
        // ====================================================================
        console.log("\n--- SECTION 4: Back Command Tests ---");

        // 12. Back from attachment decision
        let ctxBack = conversationService.createInitialConversation();
        let rB1 = conversationService.processConversationTurn(ctxBack, "broken electric pole");
        assert(rB1.nextContext.state === "ATTACHMENT_DECISION", "12a. In ATTACHMENT_DECISION");
        let rB2 = conversationService.processConversationTurn(rB1.nextContext, "back");
        assert(
            rB2.nextContext.state === "INITIAL_PROBLEM" &&
            rB2.shouldSubmit !== true,
            "12b. Back from attachment decision returns to INITIAL_PROBLEM safely"
        );

        // 13. Back from address
        let ctxBack2 = conversationService.createInitialConversation();
        let rBA1 = conversationService.processConversationTurn(ctxBack2, "broken electric pole");
        let rBA2 = conversationService.processConversationTurn(rBA1.nextContext, "no");
        assert(rBA2.nextContext.state === "ADDRESS", "13a. In ADDRESS state");
        let rBA3 = conversationService.processConversationTurn(rBA2.nextContext, "piche");
        assert(
            rBA3.nextContext.state === "ATTACHMENT_DECISION" &&
            rBA3.nextContext.draft.description === "broken electric pole" &&
            rBA3.nextContext.draft.department === "Electricity Board",
            "13b. Back from address returns to ATTACHMENT_DECISION preserving problem and department"
        );

        // 14. Back does not corrupt description or department
        assert(
            !rBA3.nextContext.draft.description.toLowerCase().includes("back") &&
            !rBA3.nextContext.draft.description.toLowerCase().includes("piche") &&
            rBA3.nextContext.draft.department === "Electricity Board",
            "14. Back does not append 'back'/'piche' to description or reclassify department"
        );

        // ====================================================================
        // SECTION 5: FEATURE 5 — CHANGE COMMANDS
        // ====================================================================
        console.log("\n--- SECTION 5: Change Commands Tests ---");

        // 15. Change problem
        let ctxChgP = conversationService.createInitialConversation();
        let rCP1 = conversationService.processConversationTurn(ctxChgP, "street light not working");
        let rCP2 = conversationService.processConversationTurn(rCP1.nextContext, "no");
        let rCP3 = conversationService.processConversationTurn(rCP2.nextContext, "change problem");
        assert(
            rCP3.nextContext.state === "INITIAL_PROBLEM" &&
            rCP3.nextContext.draft.description === "" &&
            rCP3.nextContext.draft.department === "" &&
            !rCP3.assistantMessage.toLowerCase().includes("electricity board"),
            "15. 'change problem' resets problem fields and returns to INITIAL_PROBLEM prompt"
        );

        // 16. Change address
        let ctxChgA = conversationService.createInitialConversation();
        let rCA1 = conversationService.processConversationTurn(ctxChgA, "garbage not collected");
        let rCA2 = conversationService.processConversationTurn(rCA1.nextContext, "no");
        let rCA3 = conversationService.processConversationTurn(rCA2.nextContext, "Sector 4, Main Market");
        assert(rCA3.nextContext.state === "FINAL_CONFIRMATION", "16a. In FINAL_CONFIRMATION with address set");
        let rCA4 = conversationService.processConversationTurn(rCA3.nextContext, "change address");
        assert(
            rCA4.nextContext.state === "ADDRESS" &&
            rCA4.nextContext.draft.address === null &&
            rCA4.nextContext.draft.description === "garbage not collected" &&
            rCA4.nextContext.draft.department === "Sanitation Dept.",
            "16b. 'change address' clears only address and returns to ADDRESS state, preserving problem and department"
        );

        // ====================================================================
        // SECTION 6: REGRESSION TESTS (PRESERVE PREVIOUS VERIFIED BEHAVIOR)
        // ====================================================================
        console.log("\n--- SECTION 6: Regression Invariants Tests ---");

        // 17. 'nhi' still works
        let ctxReg1 = conversationService.createInitialConversation();
        let regT1 = conversationService.processConversationTurn(ctxReg1, "street light not working");
        let regT2 = conversationService.processConversationTurn(regT1.nextContext, "nhi");
        assert(
            regT2.nextContext.state === "ADDRESS" &&
            regT2.nextContext.draft.description === "street light not working" &&
            regT2.nextContext.draft.department === "Electricity Board",
            "17. 'nhi' skips attachment, preserves Electricity Board department, and does not alter description"
        );

        // 18. 'nahi chahiye' still works
        let ctxReg2 = conversationService.createInitialConversation();
        let reg2T1 = conversationService.processConversationTurn(ctxReg2, "water pipe burst");
        let reg2T2 = conversationService.processConversationTurn(reg2T1.nextContext, "nahi chahiye");
        assert(
            reg2T2.nextContext.state === "ADDRESS" &&
            reg2T2.nextContext.draft.description === "water pipe burst" &&
            reg2T2.nextContext.draft.hasAttachment === false,
            "18. 'nahi chahiye' skips attachment cleanly and moves to ADDRESS"
        );

        // 19. 'no attachment' still works
        let ctxReg3 = conversationService.createInitialConversation();
        let reg3T1 = conversationService.processConversationTurn(ctxReg3, "garbage pile near school");
        let reg3T2 = conversationService.processConversationTurn(reg3T1.nextContext, "no attachment");
        assert(
            reg3T2.nextContext.state === "ADDRESS" &&
            reg3T2.nextContext.draft.description === "garbage pile near school" &&
            reg3T2.nextContext.draft.hasAttachment === false,
            "19. 'no attachment' skips attachment cleanly and moves to ADDRESS"
        );

        // 20. Address stays isolated from description
        let ctxReg4 = conversationService.createInitialConversation();
        let reg4T1 = conversationService.processConversationTurn(ctxReg4, "broken footpath paving");
        let reg4T2 = conversationService.processConversationTurn(reg4T1.nextContext, "no");
        let reg4T3 = conversationService.processConversationTurn(reg4T2.nextContext, "Near Rajwada Gate, Indore");
        assert(
            reg4T3.nextContext.draft.address === "Near Rajwada Gate, Indore" &&
            reg4T3.nextContext.draft.description === "broken footpath paving" &&
            !reg4T3.nextContext.draft.description.includes("Rajwada"),
            "20. Address stays strictly in draft.address and is never appended to draft.description"
        );

        // 21. Department stays stable after conversational commands
        let ctxReg5 = conversationService.createInitialConversation();
        let reg5T1 = conversationService.processConversationTurn(ctxReg5, "street light not working");
        let deptInit = reg5T1.nextContext.draft.department;
        let reg5T2 = conversationService.processConversationTurn(reg5T1.nextContext, "no");
        let reg5T3 = conversationService.processConversationTurn(reg5T2.nextContext, "back");
        let reg5T4 = conversationService.processConversationTurn(reg5T3.nextContext, "skip");
        assert(
            deptInit === "Electricity Board" &&
            reg5T2.nextContext.draft.department === "Electricity Board" &&
            reg5T3.nextContext.draft.department === "Electricity Board" &&
            reg5T4.nextContext.draft.department === "Electricity Board",
            "21. Department remains stable (Electricity Board) across conversational turns ('no', 'back', 'skip')"
        );

        // ====================================================================
        // SECTION 7: End-to-End API & Database Verification
        // ====================================================================
        console.log("\n--- SECTION 7: End-to-End API & Database Payload Verification ---");

        // Start an ephemeral test server on port 5056
        const app = express();
        app.use(cors());
        app.use(express.json());
        app.use("/api/auth", authRoutes);
        app.use("/api/complaints", complaintRoutes);

        const TEST_PORT = 5056;
        const server = app.listen(TEST_PORT);

        // Get or create a test citizen
        const citizens = await queryAsync("SELECT id, phone FROM users WHERE role = 'citizen' LIMIT 1");
        let testCitizen = citizens[0];

        const jwt = require("jsonwebtoken");
        const JWT_SECRET = process.env.JWT_SECRET || "sih2026_awaaz_ai_jwt_secret_dev_key_very_secure_indore_32char";
        const token = jwt.sign(
            { id: testCitizen.id, phone: testCitizen.phone, role: "citizen", name: "Test Citizen" },
            JWT_SECRET,
            { expiresIn: "1h" }
        );

        // Test E2E 1: Submit complaint with null address (simulating user skipped location)
        const payloadNoLoc = {
            title: "Garbage near park",
            description: "garbage dumping near park",
            department_id: 1,
            category: "SOLID_WASTE",
            urgency: "MEDIUM",
            address: null,
            ward_zone: null
        };

        const e2eRes1 = await makeRequest(TEST_PORT, "POST", "/api/complaints", payloadNoLoc, token);
        const comp1Id = e2eRes1.body?.data?.id;

        assert(
            e2eRes1.status === 201 && Boolean(comp1Id),
            "E2E Test 1: POST /api/complaints succeeds with null address"
        );

        // Query database to verify actual stored fields
        const [dbRow1] = await queryAsync("SELECT title, description, department_id, address, ward_zone FROM complaints WHERE id = ?", [comp1Id]);
        assert(
            dbRow1 &&
            dbRow1.description === "garbage dumping near park" &&
            dbRow1.address === null &&
            dbRow1.address !== "Indore, Madhya Pradesh",
            "E2E Test 2: Database verifies description is clean and address is NULL (NOT 'Indore, Madhya Pradesh')"
        );

        // Test E2E 2: Submit complaint with user-provided address
        const payloadWithLoc = {
            title: "Broken footpath",
            description: "broken footpath",
            department_id: 11,
            category: "ROADS",
            urgency: "MEDIUM",
            address: "MG Road, Rajwada Market",
            ward_zone: null
        };

        const e2eRes2 = await makeRequest(TEST_PORT, "POST", "/api/complaints", payloadWithLoc, token);
        const comp2Id = e2eRes2.body?.data?.id;

        const [dbRow2] = await queryAsync("SELECT title, description, department_id, address FROM complaints WHERE id = ?", [comp2Id]);
        assert(
            dbRow2 &&
            dbRow2.description === "broken footpath" &&
            dbRow2.address === "MG Road, Rajwada Market",
            "E2E Test 3: Database verifies user-provided address is stored exactly as specified"
        );

        // Close ephemeral test server
        await new Promise((resolve) => server.close(resolve));

    } catch (err) {
        console.error("❌ Test suite encountered fatal error:", err);
        failedTests++;
    }

    console.log("\n========================================================");
    console.log(`TOTAL CONVERSATION & LOCATION TESTS: ${totalTests}`);
    console.log(`PASSED: ${passedTests}`);
    console.log(`FAILED: ${failedTests}`);
    console.log("========================================================\n");

    if (failedTests > 0) {
        process.exit(1);
    }
}

runConversationTests().then(() => {
    process.exit(0);
}).catch((err) => {
    console.error(err);
    process.exit(1);
});
