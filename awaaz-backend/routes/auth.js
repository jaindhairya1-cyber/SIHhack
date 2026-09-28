const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const db = require("../db");
const authMiddleware = require("../middleware/authMiddleware");
const otpService = require("../services/otpService");

// Valid phone format: 10 to 15 digits, optional leading '+'
const PHONE_REGEX = /^\+?[0-9]{10,15}$/;

/**
 * Helper to execute parameterized SQL query as a Promise
 */
function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) return reject(err);
            resolve(results);
        });
    });
}

// ============================================================================
// 1. POST /api/auth/send-otp
// ============================================================================
router.post("/send-otp", async (req, res) => {
    try {
        const { phone } = req.body;

        if (!phone || typeof phone !== "string" || !PHONE_REGEX.test(phone.trim())) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Please provide a valid 10-15 digit phone number."
                }
            });
        }

        const cleanPhone = phone.trim();
        const clientIp = req.ip || req.connection?.remoteAddress || "127.0.0.1";

        const result = await otpService.sendOtp(cleanPhone, clientIp);

        if (!result.success) {
            const statusCode = result.error?.code === "RATE_LIMIT_EXCEEDED" ? 429 : 500;
            return res.status(statusCode).json({
                success: false,
                error: result.error
            });
        }

        return res.status(200).json({
            success: true,
            data: {
                expires_in_seconds: result.expiresInSeconds || 300
            },
            message: "OTP sent successfully."
        });
    } catch (error) {
        console.error("❌ Unexpected error in /send-otp:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "An unexpected server error occurred."
            }
        });
    }
});

// ============================================================================
// 2. POST /api/auth/verify-otp
// ============================================================================
router.post("/verify-otp", async (req, res) => {
    try {
        const { phone, otp } = req.body;

        if (!phone || !otp) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Phone number and OTP are required."
                }
            });
        }

        const cleanPhone = String(phone).trim();
        const cleanOtp = String(otp).trim();

        if (!PHONE_REGEX.test(cleanPhone)) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Please provide a valid 10-15 digit phone number."
                }
            });
        }

        // 1. Verify OTP
        const otpResult = await otpService.verifyOtp(cleanPhone, cleanOtp);

        if (!otpResult.success) {
            const statusCode = otpResult.error?.code === "OTP_ATTEMPTS_EXCEEDED" ? 400 : 401;
            return res.status(statusCode).json({
                success: false,
                error: otpResult.error
            });
        }

        // 2. Find or create citizen user
        let users = await queryAsync("SELECT * FROM users WHERE phone = ?", [cleanPhone]);
        let user;

        if (users.length === 0) {
            // New citizen registration
            const defaultName = `Citizen ${cleanPhone.slice(-4)}`;
            const insertResult = await queryAsync(
                `INSERT INTO users (name, phone, role, is_active, is_role_confirmed) 
                 VALUES (?, ?, 'citizen', TRUE, TRUE)`,
                [defaultName, cleanPhone]
            );

            const newUsers = await queryAsync("SELECT * FROM users WHERE id = ?", [insertResult.insertId]);
            user = newUsers[0];
        } else {
            user = users[0];

            // Verify account status
            if (!user.is_active) {
                return res.status(403).json({
                    success: false,
                    error: {
                        code: "ACCOUNT_INACTIVE",
                        message: "Your account has been deactivated. Please contact support."
                    }
                });
            }
        }

        // 3. Generate 7-day stateless JWT
        const token = jwt.sign(
            {
                id: user.id,
                phone: user.phone,
                role: "citizen"
            },
            process.env.JWT_SECRET,
            { expiresIn: "7d" }
        );

        return res.status(200).json({
            success: true,
            data: {
                token: token,
                user: {
                    id: user.id,
                    phone: user.phone,
                    name: user.name,
                    role: "citizen"
                }
            },
            message: "Login successful."
        });
    } catch (error) {
        console.error("❌ Unexpected error in /verify-otp:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "An unexpected server error occurred."
            }
        });
    }
});

// ============================================================================
// 3. POST /api/auth/staff-login
// ============================================================================
router.post("/staff-login", async (req, res) => {
    try {
        const { identifier, password } = req.body;

        if (!identifier || !password) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Identifier and password are required."
                }
            });
        }

        const cleanIdentifier = String(identifier).trim();

        // Search staff account by email (or phone as fallback)
        const users = await queryAsync(
            "SELECT * FROM users WHERE email = ? OR phone = ?",
            [cleanIdentifier, cleanIdentifier]
        );

        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                error: {
                    code: "INVALID_CREDENTIALS",
                    message: "Invalid email or password."
                }
            });
        }

        const user = users[0];
        const staffRoles = ["senior", "je", "karamchari", "admin"];
        const userRole = String(user.role).toLowerCase();

        // Citizens must NOT use staff login
        if (userRole === "citizen") {
            return res.status(403).json({
                success: false,
                error: {
                    code: "FORBIDDEN",
                    message: "Citizen accounts cannot use staff login. Please log in with OTP."
                }
            });
        }

        if (!staffRoles.includes(userRole)) {
            return res.status(403).json({
                success: false,
                error: {
                    code: "FORBIDDEN",
                    message: "Unauthorized role for staff login."
                }
            });
        }

        // Account must be confirmed and active
        if (!user.is_active || !user.is_role_confirmed) {
            return res.status(403).json({
                success: false,
                error: {
                    code: "ACCOUNT_INACTIVE",
                    message: "Staff account is unconfirmed or inactive. Please contact an Administrator."
                }
            });
        }

        // Verify password using bcrypt
        if (!user.password_hash) {
            return res.status(401).json({
                success: false,
                error: {
                    code: "INVALID_CREDENTIALS",
                    message: "Invalid email or password."
                }
            });
        }

        const passwordMatch = await bcrypt.compare(String(password), user.password_hash);

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                error: {
                    code: "INVALID_CREDENTIALS",
                    message: "Invalid email or password."
                }
            });
        }

        // Generate 7-day stateless JWT for staff
        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: userRole,
                department_id: user.department_id,
                ward_zone: user.ward_zone
            },
            process.env.JWT_SECRET,
            { expiresIn: "7d" }
        );

        return res.status(200).json({
            success: true,
            data: {
                token: token,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: userRole,
                    department_id: user.department_id,
                    ward_zone: user.ward_zone
                }
            },
            message: "Login successful."
        });
    } catch (error) {
        console.error("❌ Unexpected error in /staff-login:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "An unexpected server error occurred."
            }
        });
    }
});

// ============================================================================
// 4. GET /api/auth/me
// ============================================================================
router.get("/me", authMiddleware, async (req, res) => {
    try {
        const userId = req.user.id;

        const users = await queryAsync(
            `SELECT id, name, phone, email, role, department_id, designation, 
                    ward_zone, preferred_language, is_active, is_role_confirmed 
             FROM users WHERE id = ?`,
            [userId]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                error: {
                    code: "USER_NOT_FOUND",
                    message: "User not found."
                }
            });
        }

        const user = users[0];

        // If the account has become inactive after JWT was issued, reject access with HTTP 403
        if (!user.is_active) {
            return res.status(403).json({
                success: false,
                error: {
                    code: "ACCOUNT_INACTIVE",
                    message: "Account has been deactivated."
                }
            });
        }

        return res.status(200).json({
            success: true,
            data: {
                user: {
                    id: user.id,
                    name: user.name,
                    phone: user.phone,
                    email: user.email,
                    role: String(user.role).toLowerCase(),
                    department_id: user.department_id,
                    designation: user.designation,
                    ward_zone: user.ward_zone,
                    preferred_language: user.preferred_language,
                    is_active: Boolean(user.is_active),
                    is_role_confirmed: Boolean(user.is_role_confirmed)
                }
            }
        });
    } catch (error) {
        console.error("❌ Unexpected error in /me:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "An unexpected server error occurred."
            }
        });
    }
});

// ============================================================================
// 5. POST /api/auth/logout
// ============================================================================
router.post("/logout", (req, res) => {
    // Stateless JWT: logout is handled client-side by discarding the token
    return res.status(200).json({
        success: true,
        message: "Logged out successfully."
    });
});

// ============================================================================
// 6. POST /api/auth/reset-password/request
// ============================================================================
router.post("/reset-password/request", async (req, res) => {
    try {
        const { identifier } = req.body;

        if (!identifier || typeof identifier !== "string" || !identifier.trim()) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Staff identifier (email or phone) is required."
                }
            });
        }

        const cleanIdentifier = identifier.trim();
        const clientIp = req.ip || req.connection?.remoteAddress || "127.0.0.1";

        // Query staff account using parameterized SQL
        const users = await queryAsync(
            "SELECT id, name, phone, email, role, is_active, is_role_confirmed FROM users WHERE email = ? OR phone = ?",
            [cleanIdentifier, cleanIdentifier]
        );

        // Security requirement: Prevent user enumeration by returning generic success
        const genericSuccess = {
            success: true,
            data: {
                identifier: cleanIdentifier,
                is_demo: true
            },
            message: "If a valid staff account matches this identifier, a verification code has been dispatched."
        };

        if (users.length === 0) {
            return res.status(200).json(genericSuccess);
        }

        const user = users[0];
        const staffRoles = ["senior", "je", "karamchari", "admin"];
        const userRole = String(user.role).toLowerCase();

        // Citizen accounts cannot use staff password reset
        if (userRole === "citizen" || !staffRoles.includes(userRole)) {
            return res.status(200).json(genericSuccess);
        }

        // Must be active and confirmed
        if (!user.is_active || !user.is_role_confirmed) {
            return res.status(200).json(genericSuccess);
        }

        if (!user.phone) {
            return res.status(200).json(genericSuccess);
        }

        // Dispatch verification code via OTP service with rate limiting
        const otpResult = await otpService.sendOtp(user.phone, clientIp);

        if (!otpResult.success) {
            const statusCode = otpResult.error?.code === "RATE_LIMIT_EXCEEDED" ? 429 : 500;
            return res.status(statusCode).json({
                success: false,
                error: otpResult.error
            });
        }

        return res.status(200).json(genericSuccess);
    } catch (error) {
        console.error("❌ Unexpected error in /reset-password/request:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "An unexpected server error occurred."
            }
        });
    }
});

// ============================================================================
// 7. POST /api/auth/reset-password/confirm
// ============================================================================
router.post("/reset-password/confirm", async (req, res) => {
    try {
        const { identifier, otp, new_password, confirm_password } = req.body;

        if (!identifier || !otp || !new_password || !confirm_password) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "All fields (identifier, verification code, new password, confirm password) are required."
                }
            });
        }

        const cleanIdentifier = String(identifier).trim();
        const cleanOtp = String(otp).trim();
        const cleanPassword = String(new_password);
        const cleanConfirm = String(confirm_password);

        // Password requirements: min 8 characters, non-empty, matching
        if (cleanPassword.length < 8) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "WEAK_PASSWORD",
                    message: "Password must be at least 8 characters long."
                }
            });
        }

        if (cleanPassword !== cleanConfirm) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "PASSWORD_MISMATCH",
                    message: "New password and confirmation do not match."
                }
            });
        }

        // Fetch staff user
        const users = await queryAsync(
            "SELECT id, phone, role, is_active, is_role_confirmed FROM users WHERE email = ? OR phone = ?",
            [cleanIdentifier, cleanIdentifier]
        );

        if (users.length === 0) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_RESET_REQUEST",
                    message: "Invalid reset request or verification code."
                }
            });
        }

        const user = users[0];
        const staffRoles = ["senior", "je", "karamchari", "admin"];
        const userRole = String(user.role).toLowerCase();

        // Reject citizen or inactive staff accounts
        if (userRole === "citizen" || !staffRoles.includes(userRole) || !user.is_active || !user.is_role_confirmed) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_RESET_REQUEST",
                    message: "Invalid reset request or verification code."
                }
            });
        }

        // Verify OTP code
        const otpResult = await otpService.verifyOtp(user.phone, cleanOtp);

        if (!otpResult.success) {
            const statusCode = otpResult.error?.code === "OTP_ATTEMPTS_EXCEEDED" ? 400 : 401;
            return res.status(statusCode).json({
                success: false,
                error: otpResult.error
            });
        }

        // Hash new password using bcrypt
        const saltRounds = 10;
        const newPasswordHash = await bcrypt.hash(cleanPassword, saltRounds);

        // Parameterized update of password_hash
        await queryAsync(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            [newPasswordHash, user.id]
        );

        return res.status(200).json({
            success: true,
            message: "Password reset successful. Please login with your new password."
        });
    } catch (error) {
        console.error("❌ Unexpected error in /reset-password/confirm:", error);
        return res.status(500).json({
            success: false,
            error: {
                code: "SERVER_ERROR",
                message: "An unexpected server error occurred."
            }
        });
    }
});

module.exports = router;
