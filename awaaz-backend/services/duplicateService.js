const db = require("../db");
const { logAuditTrail } = require("./geminiService");

function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

// Stop words to remove for cleaner token matching
const STOP_WORDS = new Set([
    "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for", "with",
    "by", "about", "against", "between", "into", "through", "during", "before",
    "after", "above", "below", "from", "up", "down", "is", "are", "was", "were",
    "be", "been", "being", "have", "has", "had", "do", "does", "did", "this",
    "that", "these", "those", "my", "our", "near", "road", "gali", "colony", "ward"
]);

/**
 * Tokenize a text string into normalized words
 */
function tokenize(text) {
    if (!text || typeof text !== "string") return new Set();
    return new Set(
        text
            .toLowerCase()
            .replace(/[^\w\s]/g, " ")
            .split(/\s+/)
            .filter(w => w.length > 2 && !STOP_WORDS.has(w))
    );
}

/**
 * Calculate Jaccard Similarity between two token sets
 * Returns float between 0.0 and 1.0
 */
function calculateJaccardSimilarity(tokensA, tokensB) {
    if (tokensA.size === 0 || tokensB.size === 0) return 0.0;
    let intersection = 0;
    for (const token of tokensA) {
        if (tokensB.has(token)) {
            intersection++;
        }
    }
    const union = new Set([...tokensA, ...tokensB]).size;
    return union === 0 ? 0.0 : parseFloat((intersection / union).toFixed(4));
}

/**
 * Deterministic rule-based duplicate detection service
 * Compares complaint with recent active grievances in the same department/ward
 */
async function checkDuplicates(complaint) {
    if (!complaint || !complaint.id) return [];

    try {
        // Query recent complaints in same department or ward (past 45 days, excluding current)
        const candidates = await queryAsync(
            `SELECT id, complaint_number, title, description, category, department_id, ward_zone, address, status, created_at
             FROM complaints
             WHERE id != ?
             AND (department_id = ? OR (ward_zone IS NOT NULL AND ward_zone = ?))
             AND created_at >= DATE_SUB(NOW(), INTERVAL 45 DAY)
             ORDER BY id DESC
             LIMIT 50`,
            [complaint.id, complaint.department_id || 0, complaint.ward_zone || ""]
        );

        if (candidates.length === 0) return [];

        const currentText = `${complaint.title || ""} ${complaint.description || ""}`;
        const currentTokens = tokenize(currentText);
        if (currentTokens.size === 0) return [];

        const duplicatesFound = [];

        for (const candidate of candidates) {
            const candidateText = `${candidate.title || ""} ${candidate.description || ""}`;
            const candidateTokens = tokenize(candidateText);

            const score = calculateJaccardSimilarity(currentTokens, candidateTokens);

            // If lexical overlap >= 0.45, flag as potential duplicate
            if (score >= 0.45) {
                const reason = `Rule-based similarity match: ${(score * 100).toFixed(1)}% lexical overlap in title/description with #${candidate.complaint_number}`;

                // Check if already recorded in duplicate_detections
                const existing = await queryAsync(
                    "SELECT id FROM duplicate_detections WHERE complaint_id = ? AND candidate_complaint_id = ?",
                    [complaint.id, candidate.id]
                );

                let detectionId;
                if (existing.length === 0) {
                    const insertRes = await queryAsync(
                        `INSERT INTO duplicate_detections
                         (complaint_id, candidate_complaint_id, similarity_score, distance_meters, detection_reason, status, created_at)
                         VALUES (?, ?, ?, NULL, ?, 'PENDING', NOW())`,
                        [complaint.id, candidate.id, score, reason]
                    );
                    detectionId = insertRes.insertId;

                    // Audit trail entry
                    await logAuditTrail(
                        complaint.id,
                        null,
                        "DUPLICATE_CHECK",
                        {
                            candidate_id: candidate.id,
                            candidate_number: candidate.complaint_number,
                            similarity_score: score,
                            method: "RULE_BASED_JACCARD"
                        },
                        null,
                        "RULE_BASED_SIMILARITY_CHECK"
                    );

                    // High confidence duplicate -> Recommendation for review
                    if (score >= 0.65) {
                        try {
                            const recTitle = `Cluster Alert: Potential Duplicate #${candidate.complaint_number}`;
                            const recDesc = `Grievance #${complaint.complaint_number || complaint.id} shares ${(score * 100).toFixed(1)}% vocabulary with #${candidate.complaint_number}. Consider consolidating work order.`;
                            await queryAsync(
                                `INSERT INTO ai_recommendations
                                 (complaint_id, department_id, recommendation_type, title, description, status, created_at, updated_at)
                                 VALUES (?, ?, 'SPIKE_ALERT', ?, ?, 'PENDING', NOW(), NOW())`,
                                [complaint.id, complaint.department_id || candidate.department_id, recTitle, recDesc]
                            );
                        } catch (recErr) {
                            console.error("⚠️ Failed to record duplicate recommendation:", recErr.message);
                        }
                    }
                } else {
                    detectionId = existing[0].id;
                }

                duplicatesFound.push({
                    id: detectionId,
                    candidate_id: candidate.id,
                    candidate_number: candidate.complaint_number,
                    similarity_score: score,
                    detection_reason: reason
                });
            }
        }

        return duplicatesFound;

    } catch (err) {
        console.error("❌ Duplicate detection error:", err.message);
        await logAuditTrail(complaint.id, null, "DUPLICATE_CHECK", null, null, `DUPLICATE_CHECK_FAILED: ${err.message}`);
        return [];
    }
}

module.exports = {
    checkDuplicates,
    calculateJaccardSimilarity,
    tokenize
};
