const { GoogleGenerativeAI } = require("@google/generative-ai");
const db = require("../db");

// Helper for database queries with Promise
function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

// Initialize Gemini Client safely
let geminiModel = null;
try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
        const genAI = new GoogleGenerativeAI(apiKey);
        geminiModel = genAI.getGenerativeModel({ model: "gemini-3.6-flash" });
    } else {
        console.warn("⚠️ GEMINI_API_KEY is not set. Real AI operations will fail gracefully.");
    }
} catch (initErr) {
    console.error("⚠️ Failed to initialize Gemini client:", initErr.message);
    geminiModel = null;
}

/**
 * Run a promise with a specified timeout (default 10,000 ms)
 */
function withTimeout(promise, ms = 25000) {
    return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini API request timed out")), ms))
    ]);
}

/**
 * Record an audit log entry in ai_audit_trail
 */
async function logAuditTrail(complaintId, actorId, auditType, aiOutput, humanDecision, reason) {
    try {
        const sql = `
            INSERT INTO ai_audit_trail
            (complaint_id, actor_id, audit_type, ai_output, human_decision, reason, created_at)
            VALUES (?, ?, ?, ?, ?, ?, NOW())
        `;
        const outputJson = aiOutput ? JSON.stringify(aiOutput) : null;
        await queryAsync(sql, [complaintId || null, actorId || null, auditType, outputJson, humanDecision || null, reason || null]);
    } catch (auditErr) {
        console.error("❌ Failed to log ai_audit_trail:", auditErr.message);
    }
}

/**
 * Analyze a civic complaint using Gemini 3.6 Flash
 * Structured JSON response with validation and audit trail
 */
async function analyzeComplaint(complaint) {
    if (!complaint || !complaint.id) {
        return { success: false, error: "Invalid complaint data" };
    }

    if (!geminiModel) {
        const safeMsg = "Gemini AI model is not configured or unavailable.";
        await logAuditTrail(complaint.id, null, "TRIAGE", null, null, `AI_UNAVAILABLE: ${safeMsg}`);
        return { success: false, error: safeMsg };
    }

    const prompt = `
You are an expert municipal AI triage assistant for the Awaaz-AI Indian civic grievance system.
Analyze the following citizen complaint and return ONLY a valid JSON object matching this schema:

{
  "summary": "Concise 1-2 sentence executive summary of the civic problem",
  "detected_category": "Standard category (e.g., ROADS, WATER_SUPPLY, SANITATION, ELECTRICITY, DRAINAGE, STREET_LIGHTING, SOLID_WASTE, GENERAL)",
  "detected_department": "Name of responsible municipal department (e.g., Public Works Department (PWD), Water Supply & Sewerage, Municipal Health & Sanitation, Electricity Board)",
  "detected_priority": "Must be exactly one of: LOW, MEDIUM, HIGH, CRITICAL",
  "confidence_score": 0.85,
  "detected_location": "Identified locality, ward, or landmark from text, or 'Unknown'",
  "ai_response": "Helpful civic explanation of the triage decision and required operational steps",
  "recommended_action": "Actionable next step for junior engineer or field worker"
}

RULES:
1. Return ONLY the JSON object. Do not include markdown codeblocks (no \`\`\`json).
2. Priority MUST be one of: LOW, MEDIUM, HIGH, CRITICAL.
3. confidence_score must be a decimal between 0.0 and 1.0.
4. Do NOT fabricate facts not implied by the complaint.

COMPLAINT DETAILS:
Title: ${complaint.title || ""}
Description: ${complaint.description || ""}
User Category: ${complaint.category || ""}
User Priority: ${complaint.priority || ""}
Urgency Level: ${complaint.urgency || 2}
Location: ${complaint.address || complaint.ward_zone || "Not specified"}
`;

    try {
        const result = await withTimeout(geminiModel.generateContent(prompt), 25000);
        const aiRaw = result?.response?.text() || "";

        // Clean any markdown formatting or extra whitespace
        const cleanText = aiRaw
            .replace(/```json/gi, "")
            .replace(/```/g, "")
            .trim();

        let parsed;
        try {
            parsed = JSON.parse(cleanText);
        } catch (jsonErr) {
            console.error("⚠️ Malformed AI JSON response from Gemini:", cleanText);
            await logAuditTrail(complaint.id, null, "TRIAGE", null, null, "AI_PARSE_ERROR: Received non-JSON response from Gemini");
            return { success: false, error: "AI returned an unparseable response" };
        }

        // Validate and normalize required fields
        const validPriorities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
        const detectedPriority = validPriorities.includes(String(parsed.detected_priority).toUpperCase())
            ? String(parsed.detected_priority).toUpperCase()
            : "MEDIUM";

        const confidenceScore = typeof parsed.confidence_score === "number" && !isNaN(parsed.confidence_score)
            ? Math.max(0.0, Math.min(1.0, parseFloat(parsed.confidence_score.toFixed(4))))
            : 0.8000;

        const summary = typeof parsed.summary === "string" ? parsed.summary.slice(0, 1000) : "Complaint logged and processed.";
        const detectedCategory = typeof parsed.detected_category === "string" ? parsed.detected_category.slice(0, 100) : (complaint.category || "GENERAL");
        const detectedDepartment = typeof parsed.detected_department === "string" ? parsed.detected_department.slice(0, 100) : "Municipal Services";
        const detectedLocation = typeof parsed.detected_location === "string" ? parsed.detected_location.slice(0, 255) : (complaint.address || "Unknown");
        const aiResponse = typeof parsed.ai_response === "string" ? parsed.ai_response.slice(0, 2000) : "Triaged automatically by Awaaz-AI.";

        // Store into ai_analysis
        const insertAnalysisSql = `
            INSERT INTO ai_analysis
            (complaint_id, summary, detected_category, detected_department, detected_priority, confidence_score, detected_location, ai_response, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
        `;
        const insertRes = await queryAsync(insertAnalysisSql, [
            complaint.id,
            summary,
            detectedCategory,
            detectedDepartment,
            detectedPriority,
            confidenceScore,
            detectedLocation,
            aiResponse
        ]);

        const analysisData = {
            id: insertRes.insertId,
            complaint_id: complaint.id,
            summary,
            detected_category: detectedCategory,
            detected_department: detectedDepartment,
            detected_priority: detectedPriority,
            confidence_score: confidenceScore,
            detected_location: detectedLocation,
            ai_response: aiResponse,
            recommended_action: parsed.recommended_action || "Dispatch inspection crew"
        };

        // Record in ai_audit_trail
        await logAuditTrail(
            complaint.id,
            null,
            "TRIAGE",
            analysisData,
            null,
            "AUTOMATED_TRIAGE_SUCCESS"
        );

        // If priority is CRITICAL or HIGH, record supervisory recommendation
        if (detectedPriority === "CRITICAL" || detectedPriority === "HIGH" || complaint.urgency >= 4) {
            try {
                const recSql = `
                    INSERT INTO ai_recommendations
                    (complaint_id, department_id, recommendation_type, title, description, status, created_at, updated_at)
                    VALUES (?, ?, 'SLA_BREACH_RISK', ?, ?, 'PENDING', NOW(), NOW())
                `;
                const recTitle = `Urgent Triage Alert: ${detectedPriority} Priority Detected`;
                const recDesc = `Automated triage identified ${detectedCategory} issue requiring immediate inspection: ${summary}`;
                await queryAsync(recSql, [complaint.id, complaint.department_id || null, recTitle, recDesc]);
            } catch (recErr) {
                console.error("⚠️ Failed to record ai_recommendation:", recErr.message);
            }
        }

        return {
            success: true,
            data: analysisData
        };

    } catch (err) {
        // Safe logging without leaking secrets or tokens
        console.error("❌ Gemini Analysis Technical Error:", err.message);
        await logAuditTrail(complaint.id, null, "TRIAGE", null, null, `AI_FAILED: ${err.message}`);
        return {
            success: false,
            error: "AI analysis encountered an error and could not complete."
        };
    }
}

/**
 * Multimodal Photo Verification using Gemini 3.6 Flash
 * Checks if uploaded photo matches the complaint defect
 */
async function verifyEvidencePhoto(imageBuffer, mimeType, complaintContext = {}) {
    const complaintId = complaintContext.complaint_id || complaintContext.id;
    const evidenceId = complaintContext.evidence_id || null;

    if (!imageBuffer || !mimeType) {
        return {
            status: "INCONCLUSIVE",
            confidence_score: null,
            result_message: "Invalid image buffer or MIME type provided."
        };
    }

    if (!geminiModel) {
        const fallbackMsg = "Multimodal AI verification unavailable: Gemini model not initialized.";
        if (complaintId) {
            await logAuditTrail(complaintId, null, "PHOTO_VERIFY", null, null, `AI_UNAVAILABLE: ${fallbackMsg}`);
            if (evidenceId) {
                await queryAsync(
                    `INSERT INTO photo_verifications (complaint_id, evidence_id, status, confidence_score, result_message, created_at, updated_at)
                     VALUES (?, ?, 'AI_UNAVAILABLE', NULL, ?, NOW(), NOW())`,
                    [complaintId, evidenceId, fallbackMsg]
                );
            }
        }
        return {
            status: "AI_UNAVAILABLE",
            confidence_score: null,
            result_message: fallbackMsg
        };
    }

    const prompt = `
You are an expert civic municipal inspection AI for Awaaz-AI.
Inspect the attached image against the following citizen grievance context:

Grievance Title: ${complaintContext.title || "Civic Grievance"}
Grievance Category: ${complaintContext.category || "General"}
Stage: ${complaintContext.stage || "EVIDENCE"}

Evaluate whether the photo appears relevant to the complaint, the visible condition, and whether it shows an active defect or clean/resolved state.
Return ONLY a valid JSON object matching this schema:

{
  "status": "One of: VERIFIED_DEFECT_PERSISTS, VERIFIED_CLEAN, INCONCLUSIVE",
  "confidence_score": 0.85,
  "result_message": "Concise factual observation of visible civic conditions in the photograph."
}

RULES:
1. Do NOT guess or fabricate certainty where image is blurry or ambiguous.
2. Return ONLY JSON without markdown code fences.
3. confidence_score must be a decimal between 0.0 and 1.0.
`;

    try {
        const imagePart = {
            inlineData: {
                data: imageBuffer.toString("base64"),
                mimeType: mimeType
            }
        };

        const result = await withTimeout(geminiModel.generateContent([prompt, imagePart]), 12000);
        const aiRaw = result?.response?.text() || "";
        const cleanText = aiRaw.replace(/```json/gi, "").replace(/```/g, "").trim();

        let parsed;
        try {
            parsed = JSON.parse(cleanText);
        } catch {
            parsed = {
                status: "INCONCLUSIVE",
                confidence_score: 0.5,
                result_message: cleanText.slice(0, 255) || "Photo verified but structured verdict was inconclusive."
            };
        }

        const validStatuses = ["VERIFIED_CLEAN", "VERIFIED_DEFECT_PERSISTS", "INCONCLUSIVE", "AI_UNAVAILABLE"];
        const status = validStatuses.includes(parsed.status) ? parsed.status : "INCONCLUSIVE";
        const confidenceScore = typeof parsed.confidence_score === "number" && !isNaN(parsed.confidence_score)
            ? Math.max(0.0, Math.min(1.0, parseFloat(parsed.confidence_score.toFixed(4))))
            : null;
        const resultMessage = (parsed.result_message || "Photo evidence inspected successfully.").slice(0, 500);

        if (complaintId && evidenceId) {
            await queryAsync(
                `INSERT INTO photo_verifications (complaint_id, evidence_id, status, confidence_score, result_message, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
                [complaintId, evidenceId, status, confidenceScore, resultMessage]
            );

            await logAuditTrail(
                complaintId,
                null,
                "PHOTO_VERIFY",
                { evidence_id: evidenceId, status, confidence_score: confidenceScore, result_message: resultMessage },
                null,
                "PHOTO_VERIFICATION_COMPLETE"
            );
        }

        return {
            status,
            confidence_score: confidenceScore,
            result_message: resultMessage
        };

    } catch (err) {
        console.error("❌ Photo AI Verification Technical Error:", err.message);
        const errVerdict = {
            status: "AI_UNAVAILABLE",
            confidence_score: null,
            result_message: "AI photo verification could not be completed."
        };

        if (complaintId) {
            await logAuditTrail(complaintId, null, "PHOTO_VERIFY", null, null, `PHOTO_VERIFY_FAILED: ${err.message}`);
            if (evidenceId) {
                await queryAsync(
                    `INSERT INTO photo_verifications (complaint_id, evidence_id, status, confidence_score, result_message, created_at, updated_at)
                     VALUES (?, ?, 'AI_UNAVAILABLE', NULL, ?, NOW(), NOW())`,
                    [complaintId, evidenceId, errVerdict.result_message]
                );
            }
        }

        return errVerdict;
    }
}

module.exports = {
    analyzeComplaint,
    verifyEvidencePhoto,
    logAuditTrail
};
