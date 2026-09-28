const bcrypt = require("bcrypt");
const db = require("../db");

// In-memory rate limiting store: key -> array of timestamps
const rateLimitStore = new Map();
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REQUESTS_PER_WINDOW = 3;

/**
 * Check if a key has remaining quota (does NOT record hit)
 * @param {string} key - phone or IP identifier
 * @returns {boolean} - true if allowed, false if limit exceeded
 */
function isAllowed(key) {
    const now = Date.now();
    const timestamps = rateLimitStore.get(key) || [];
    const valid = timestamps.filter(ts => now - ts < RATE_LIMIT_WINDOW_MS);
    rateLimitStore.set(key, valid);
    return valid.length < MAX_REQUESTS_PER_WINDOW;
}

/**
 * Record hit for a key
 * @param {string} key
 */
function recordHit(key) {
    const now = Date.now();
    const timestamps = rateLimitStore.get(key) || [];
    timestamps.push(now);
    rateLimitStore.set(key, timestamps);
}

/**
 * Reset rate limit for a key or all keys
 */
function resetRateLimit(key) {
    if (key) {
        rateLimitStore.delete(key);
    } else {
        rateLimitStore.clear();
    }
}

/**
 * Send OTP (generates dev OTP, logs to console, hashes and saves to database)
 * @param {string} phone
 * @param {string} ip
 * @returns {Promise<{success: boolean, error?: {code: string, message: string}, expiresInSeconds?: number}>}
 */
async function sendOtp(phone, ip) {
    const phoneKey = `phone_${phone}`;
    const ipKey = ip ? `ip_${ip}` : null;

    // 1. Check rate limits on phone and IP (without consuming yet)
    if (!isAllowed(phoneKey)) {
        return {
            success: false,
            error: {
                code: "RATE_LIMIT_EXCEEDED",
                message: "Too many OTP requests for this phone number. Please try again after 10 minutes."
            }
        };
    }

    if (ipKey && !isAllowed(ipKey)) {
        return {
            success: false,
            error: {
                code: "RATE_LIMIT_EXCEEDED",
                message: "Too many OTP requests from this IP address. Please try again after 10 minutes."
            }
        };
    }

    // Record hits now that both are allowed
    recordHit(phoneKey);
    if (ipKey) recordHit(ipKey);

    // 2. Fixed Development OTP
    const otp = process.env.DEV_OTP || "123456";

    // 3. Log OTP on server console only (never send via SMS in dev mode)
    console.log(`\n========================================`);
    console.log(`[DEV OTP] Phone: ${phone} | OTP: ${otp}`);
    console.log(`========================================\n`);

    // 4. Hash the OTP before storing
    const saltRounds = 10;
    const otpHash = await bcrypt.hash(otp, saltRounds);

    // 5. Expiry = 5 minutes from now
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    // 6. Store in database
    return new Promise((resolve) => {
        const query = `
            INSERT INTO otp_codes (phone, otp_hash, expires_at, attempts, is_used)
            VALUES (?, ?, ?, 0, FALSE)
        `;
        db.query(query, [phone, otpHash, expiresAt], (err) => {
            if (err) {
                // If column is named attempts_count instead of attempts, fallback gracefully
                if (err.code === "ER_BAD_FIELD_ERROR" && err.message.includes("attempts")) {
                    const fallbackQuery = `
                        INSERT INTO otp_codes (phone, otp_hash, expires_at, attempts_count, is_used)
                        VALUES (?, ?, ?, 0, FALSE)
                    `;
                    db.query(fallbackQuery, [phone, otpHash, expiresAt], (fallbackErr) => {
                        if (fallbackErr) {
                            console.error("❌ Failed to save OTP:", fallbackErr.message);
                            return resolve({
                                success: false,
                                error: {
                                    code: "DATABASE_ERROR",
                                    message: "Failed to generate OTP. Please try again."
                                }
                            });
                        }
                        resolve({ success: true, expiresInSeconds: 300 });
                    });
                    return;
                }

                console.error("❌ Failed to save OTP:", err.message);
                return resolve({
                    success: false,
                    error: {
                        code: "DATABASE_ERROR",
                        message: "Failed to generate OTP. Please try again."
                    }
                });
            }

            resolve({ success: true, expiresInSeconds: 300 });
        });
    });
}

/**
 * Verify OTP against database record
 * @param {string} phone
 * @param {string} otp
 * @returns {Promise<{success: boolean, error?: {code: string, message: string}}>}
 */
async function verifyOtp(phone, otp) {
    return new Promise((resolve) => {
        const query = `
            SELECT * FROM otp_codes 
            WHERE phone = ? 
            ORDER BY id DESC 
            LIMIT 1
        `;

        db.query(query, [phone], async (err, results) => {
            if (err) {
                console.error("❌ Database query error during OTP verification:", err.message);
                return resolve({
                    success: false,
                    error: {
                        code: "DATABASE_ERROR",
                        message: "Database error during OTP verification."
                    }
                });
            }

            if (!results || results.length === 0) {
                return resolve({
                    success: false,
                    error: {
                        code: "INVALID_OTP",
                        message: "No OTP request found for this phone number. Please request a new OTP."
                    }
                });
            }

            const record = results[0];
            const attemptsCol = record.attempts !== undefined ? "attempts" : "attempts_count";
            const currentAttempts = record[attemptsCol] || 0;

            // 1. Check if already used
            if (record.is_used) {
                return resolve({
                    success: false,
                    error: {
                        code: "INVALID_OTP",
                        message: "This OTP has already been used. Please request a new OTP."
                    }
                });
            }

            // 2. Check if expired
            const now = new Date();
            const expiresAt = new Date(record.expires_at);
            if (now > expiresAt) {
                return resolve({
                    success: false,
                    error: {
                        code: "INVALID_OTP",
                        message: "OTP has expired. Please request a new OTP."
                    }
                });
            }

            // 3. Check attempt limit (Max 5 attempts allowed)
            if (currentAttempts >= 5) {
                // Invalidate this OTP
                db.query(`UPDATE otp_codes SET is_used = TRUE WHERE id = ?`, [record.id]);
                return resolve({
                    success: false,
                    error: {
                        code: "OTP_ATTEMPTS_EXCEEDED",
                        message: "Maximum OTP verification attempts exceeded. Please request a new OTP."
                    }
                });
            }

            // 4. Compare OTP hash with bcrypt
            const isMatch = await bcrypt.compare(otp, record.otp_hash);

            if (!isMatch) {
                const newAttempts = currentAttempts + 1;
                if (newAttempts >= 5) {
                    db.query(
                        `UPDATE otp_codes SET ${attemptsCol} = ?, is_used = TRUE WHERE id = ?`,
                        [newAttempts, record.id]
                    );
                    return resolve({
                        success: false,
                        error: {
                            code: "OTP_ATTEMPTS_EXCEEDED",
                            message: "Maximum OTP verification attempts exceeded. Please request a new OTP."
                        }
                    });
                } else {
                    db.query(
                        `UPDATE otp_codes SET ${attemptsCol} = ? WHERE id = ?`,
                        [newAttempts, record.id]
                    );
                    return resolve({
                        success: false,
                        error: {
                            code: "INVALID_OTP",
                            message: `Invalid OTP. ${5 - newAttempts} attempts remaining.`
                        }
                    });
                }
            }

            // 5. Success: mark OTP as used
            db.query(`UPDATE otp_codes SET is_used = TRUE WHERE id = ?`, [record.id], (updateErr) => {
                if (updateErr) {
                    console.error("❌ Failed to mark OTP as used:", updateErr.message);
                }
            });

            return resolve({ success: true });
        });
    });
}

module.exports = {
    sendOtp,
    verifyOtp,
    checkRateLimit: isAllowed,
    resetRateLimit
};
