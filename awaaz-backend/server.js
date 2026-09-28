const express = require("express");
const cors = require("cors");
const db = require("./db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const authMiddleware = require("./middleware/authMiddleware");
const roleMiddleware = require("./middleware/roleMiddleware");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const model = require("./gemini");
// ===============================
// EVIDENCE UPLOAD CONFIGURATION
// ===============================

const uploadDir = path.join(__dirname, "uploads");

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },

    filename: (req, file, cb) => {
        const uniqueName =
            Date.now() + "-" + Math.round(Math.random() * 1E9) + path.extname(file.originalname);

        cb(null, uniqueName);
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024
    }
});

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Mount Modular Authentication Routes (Phase 2)
const authRoutes = require("./routes/auth");
app.use("/api/auth", authRoutes);

// Mount Modular Grievance, Officer, Admin, and AI Routes (Phases 3, 4, 5, 10, 11)
const complaintRoutes = require("./routes/complaints");
const officerRoutes = require("./routes/officer");
const adminRoutes = require("./routes/admin");
const aiRoutes = require("./routes/ai");

app.use("/api/complaints", complaintRoutes);
app.get("/api/my-complaints", authMiddleware, roleMiddleware("citizen"), complaintRoutes.myComplaintsHandler);
app.use("/api/officer", officerRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ai", aiRoutes);

app.get("/api/departments", (req, res) => {
    db.query("SELECT id, name, code, description FROM departments ORDER BY name ASC", (err, results) => {
        if (err) {
            return res.status(500).json({
                success: false,
                error: { code: "SERVER_ERROR", message: "Failed to fetch departments." }
            });
        }
        res.json({ success: true, data: results });
    });
});

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.get("/", (req, res) => {
    res.json({
        message: "Awaaz-AI Backend is running 🚀"
    });
});
app.get("/api/test-db", (req, res) => {
    db.query("SELECT 1 AS test", (err, result) => {
        if (err) {
            return res.status(500).json({
                success: false,
                message: "Database query failed",
                error: err.message
            });
        }

        res.json({
            success: true,
            message: "Database is working!",
            result: result
        });
    });
});
app.get("/api/users", (req, res) => {
    db.query("SELECT * FROM users", (err, results) => {
        if (err) {
            return res.status(500).json({
                success: false,
                message: "Failed to fetch users",
                error: err.message
            });
        }

        res.json({
            success: true,
            users: results
        });
    });
});
app.post("/api/users", async (req, res) => {
    const { name, phone, email, password, role, language } = req.body;

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        const sql = `
            INSERT INTO users 
            (name, phone, email, password_hash, role, language)
            VALUES (?, ?, ?, ?, ?, ?)
        `;

        const values = [
            name,
            phone,
            email,
            hashedPassword,
            role || "CITIZEN",
            language || "en"
        ];

        db.query(sql, values, (err, result) => {
            if (err) {
                return res.status(500).json({
                    success: false,
                    message: "Failed to create user",
                    error: err.message
                });
            }

            res.status(201).json({
                success: true,
                message: "User created successfully!",
                userId: result.insertId
            });
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Password hashing failed",
            error: error.message
        });
    }
});
app.post("/api/login", (req, res) => {
    const { email, password } = req.body;

    const sql = "SELECT * FROM users WHERE email = ?";

    db.query(sql, [email], async (err, results) => {
        if (err) {
            return res.status(500).json({
                success: false,
                message: "Database error"
            });
        }

        if (results.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const user = results[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                role: user.role,
                email: user.email
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "7d"
            }
        );

        res.json({
            success: true,
            message: "Login successful!",
            token: token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                language: user.language
            }
        });
    });
});
app.get("/api/profile", authMiddleware, (req, res) => {
    res.json({
        success: true,
        message: "Protected route accessed successfully!",
        user: req.user
    });
});
app.get("/api/admin-test", authMiddleware, roleMiddleware("ADMIN"), (req, res) => {
    res.json({
        success: true,
        message: "Welcome Admin! You have access to this route.",
        user: req.user
    });
});
app.post("/api/complaints", authMiddleware, roleMiddleware("CITIZEN"), (req, res) => {
    const {
        title,
        description,
        department_id,
        language,
        category,
        priority,
        latitude,
        longitude
    } = req.body;

    if (!title || !description || !department_id) {
        return res.status(400).json({
            success: false,
            message: "Title, description and department are required."
        });
    }

    const complaintNumber = "CMP-" + Date.now();

    const sql = `
        INSERT INTO complaints
        (
            complaint_number,
            citizen_id,
            department_id,
            title,
            description,
            language,
            category,
            priority,
            status,
            latitude,
            longitude
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'REGISTERED', ?, ?)
    `;

    const values = [
        complaintNumber,
        req.user.id,
        department_id,
        title,
        description,
        language || "en",
        category || "GENERAL",
        priority || "MEDIUM",
        latitude || null,
        longitude || null
    ];

    db.query(sql, values, (err, result) => {
        if (err) {
            return res.status(500).json({
                success: false,
                message: "Failed to create complaint",
                error: err.message
            });
        }

        res.status(201).json({
            success: true,
            message: "Complaint submitted successfully!",
            complaintId: result.insertId,
            complaintNumber: complaintNumber
        });
    });
});
app.get("/api/my-complaints", authMiddleware, roleMiddleware("CITIZEN"), (req, res) => {
    const sql = `
        SELECT
            c.id,
            c.complaint_number,
            c.title,
            c.description,
            c.category,
            c.priority,
            c.status,
            c.language,
            c.latitude,
            c.longitude,
            c.created_at,
            c.updated_at,
            d.name AS department_name,
            d.code AS department_code
        FROM complaints c
        JOIN departments d
            ON c.department_id = d.id
        WHERE c.citizen_id = ?
        ORDER BY c.created_at DESC
    `;

    db.query(sql, [req.user.id], (err, results) => {
        if (err) {
            return res.status(500).json({
                success: false,
                message: "Failed to fetch complaints",
                error: err.message
            });
        }

        res.json({
            success: true,
            complaints: results
        });
    });
});

// ===============================
// ADMIN - ASSIGN COMPLAINT
// ===============================

app.post(
    "/api/admin/complaints/:complaintId/assign",
    authMiddleware,
    roleMiddleware("ADMIN"),
    (req, res) => {

        const complaintId = req.params.complaintId;
        const { officer_id } = req.body;

        if (!officer_id) {
            return res.status(400).json({
                success: false,
                message: "Officer ID is required."
            });
        }

        // Step 1: Check officer exists and has OFFICER role
        const officerSql = `
            SELECT id
            FROM users
            WHERE id = ?
            AND role = 'OFFICER'
        `;

        db.query(officerSql, [officer_id], (err, officerResults) => {

            if (err) {
                return res.status(500).json({
                    success: false,
                    message: "Failed to verify officer",
                    error: err.message
                });
            }

            if (officerResults.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid officer ID."
                });
            }

            // Step 2: Assign complaint
            const assignSql = `
                INSERT INTO complaint_assignments
                (complaint_id, officer_id, assigned_by)
                VALUES (?, ?, ?)
            `;

            db.query(
                assignSql,
                [complaintId, officer_id, req.user.id],
                (err, result) => {

                    if (err) {
                        return res.status(500).json({
                            success: false,
                            message: "Failed to assign complaint",
                            error: err.message
                        });
                    }

                    // Step 3: Update complaint status
                    const updateSql = `
                        UPDATE complaints
                        SET status = 'ASSIGNED',
                            updated_at = NOW()
                        WHERE id = ?
                    `;

                    db.query(
                        updateSql,
                        [complaintId],
                        (err) => {

                            if (err) {
                                return res.status(500).json({
                                    success: false,
                                    message: "Complaint assigned but status update failed",
                                    error: err.message
                                });
                            }

                            // Step 4: Save status history
                            const historySql = `
                                INSERT INTO complaint_status_history
                                (complaint_id, status, remark, updated_by)
                                VALUES (?, 'ASSIGNED', ?, ?)
                            `;

                            db.query(
                                historySql,
                                [
                                    complaintId,
                                    "Complaint assigned to officer.",
                                    req.user.id
                                ],
                                (err) => {

                                    if (err) {
                                        return res.status(500).json({
                                            success: false,
                                            message: "Assignment successful but history could not be saved",
                                            error: err.message
                                        });
                                    }

                                    res.json({
                                        success: true,
                                        message: "Complaint assigned successfully!",
                                        complaintId: complaintId,
                                        officerId: officer_id,
                                        status: "ASSIGNED",
                                        assignmentId: result.insertId
                                    });
                                }
                            );
                        }
                    );
                }
            );
        });
    }
);
// ===============================
// OFFICER - UPDATE COMPLAINT STATUS
// ===============================

app.put(
    "/api/officer/complaints/:complaintId/status",
    authMiddleware,
    roleMiddleware("OFFICER"),
    (req, res) => {

        const complaintId = req.params.complaintId;
        const { status, remark } = req.body;

        const allowedStatuses = [
            "ASSIGNED",
            "IN_PROGRESS",
            "RESOLVED",
            "CLOSED"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid status."
            });
        }

        // Step 1: Check complaint assignment
        const checkSql = `
            SELECT id
            FROM complaint_assignments
            WHERE complaint_id = ?
            AND officer_id = ?
            ORDER BY assigned_at DESC
            LIMIT 1
        `;

        db.query(
            checkSql,
            [complaintId, req.user.id],
            (err, assignmentResults) => {

                if (err) {
                    return res.status(500).json({
                        success: false,
                        message: "Failed to verify assignment",
                        error: err.message
                    });
                }

                if (assignmentResults.length === 0) {
                    return res.status(403).json({
                        success: false,
                        message: "This complaint is not assigned to you."
                    });
                }

                // Step 2: Update complaint status
                const updateSql = `
                    UPDATE complaints
                    SET status = ?, updated_at = NOW()
                    WHERE id = ?
                `;

                db.query(
                    updateSql,
                    [status, complaintId],
                    (err) => {

                        if (err) {
                            return res.status(500).json({
                                success: false,
                                message: "Failed to update complaint status",
                                error: err.message
                            });
                        }

                        // Step 3: Save status history
                        const historySql = `
                            INSERT INTO complaint_status_history
                            (complaint_id, status, remark, updated_by)
                            VALUES (?, ?, ?, ?)
                        `;

                        db.query(
                            historySql,
                            [
                                complaintId,
                                status,
                                remark || null,
                                req.user.id
                            ],
                            (err) => {

                                if (err) {
                                    return res.status(500).json({
                                        success: false,
                                        message: "Status updated but history could not be saved",
                                        error: err.message
                                    });
                                }

                                // Step 4: Get citizen ID
                                const citizenSql = `
                                    SELECT citizen_id, complaint_number
                                    FROM complaints
                                    WHERE id = ?
                                `;

                                db.query(
                                    citizenSql,
                                    [complaintId],
                                    (err, complaintResults) => {

                                        if (err) {
                                            return res.status(500).json({
                                                success: false,
                                                message: "Status updated but citizen could not be found",
                                                error: err.message
                                            });
                                        }

                                        if (complaintResults.length === 0) {
                                            return res.status(404).json({
                                                success: false,
                                                message: "Complaint not found"
                                            });
                                        }

                                        const citizenId = complaintResults[0].citizen_id;
                                        const complaintNumber = complaintResults[0].complaint_number;

                                        // Step 5: Create notification
                                        const notificationSql = `
                                            INSERT INTO notifications
                                            (user_id, complaint_id, title, message)
                                            VALUES (?, ?, ?, ?)
                                        `;

                                        const notificationTitle =
                                            "Complaint Status Updated";

                                        const notificationMessage =
                                            `Your complaint ${complaintNumber} status has been updated to ${status}.`;

                                        db.query(
                                            notificationSql,
                                            [
                                                citizenId,
                                                complaintId,
                                                notificationTitle,
                                                notificationMessage
                                            ],
                                            (err, notificationResult) => {

                                                if (err) {
                                                    return res.status(500).json({
                                                        success: false,
                                                        message: "Status updated but notification could not be created",
                                                        error: err.message
                                                    });
                                                }

                                                res.json({
                                                    success: true,
                                                    message: "Complaint status updated successfully!",
                                                    status: status,
                                                    notificationId: notificationResult.insertId
                                                });
                                            }
                                        );
                                    }
                                );
                            }
                        );
                    }
                );
            }
        );
    }
);
// ===============================
// CITIZEN - COMPLAINT STATUS HISTORY
// ===============================

app.get(
    "/api/complaints/:complaintId/history",
    authMiddleware,
    roleMiddleware("CITIZEN"),
    (req, res) => {

        const complaintId = req.params.complaintId;

        const sql = `
            SELECT
                h.id,
                h.complaint_id,
                h.status,
                h.remark,
                h.updated_by,
                h.created_at
            FROM complaint_status_history h
            JOIN complaints c
                ON h.complaint_id = c.id
            WHERE h.complaint_id = ?
            AND c.citizen_id = ?
            ORDER BY h.created_at ASC
        `;

        db.query(
            sql,
            [complaintId, req.user.id],
            (err, results) => {

                if (err) {
                    return res.status(500).json({
                        success: false,
                        message: "Failed to fetch complaint history",
                        error: err.message
                    });
                }

                res.json({
                    success: true,
                    complaintId: complaintId,
                    history: results
                });
            }
        );
    }
);
// ===============================
// ADMIN - DASHBOARD
// ===============================

app.get(
    "/api/admin/dashboard",
    authMiddleware,
    roleMiddleware("ADMIN"),
    (req, res) => {

        const countSql = `
            SELECT
                COUNT(*) AS total,
                SUM(status = 'REGISTERED') AS registered,
                SUM(status = 'ASSIGNED') AS assigned,
                SUM(status = 'IN_PROGRESS') AS in_progress,
                SUM(status = 'RESOLVED') AS resolved,
                SUM(status = 'CLOSED') AS closed
            FROM complaints
        `;

        const complaintsSql = `
            SELECT
                c.id,
                c.complaint_number,
                c.title,
                c.category,
                c.priority,
                c.status,
                c.created_at,
                d.name AS department_name,
                u.name AS citizen_name
            FROM complaints c
            JOIN departments d
                ON c.department_id = d.id
            JOIN users u
                ON c.citizen_id = u.id
            ORDER BY c.created_at DESC
        `;

        db.query(countSql, (err, countResults) => {

            if (err) {
                return res.status(500).json({
                    success: false,
                    message: "Failed to fetch dashboard statistics",
                    error: err.message
                });
            }

            db.query(complaintsSql, (err, complaintResults) => {

                if (err) {
                    return res.status(500).json({
                        success: false,
                        message: "Failed to fetch complaints",
                        error: err.message
                    });
                }

                res.json({
                    success: true,
                    statistics: countResults[0],
                    complaints: complaintResults
                });
            });
        });
    }
);
// ===============================
// CITIZEN - GET NOTIFICATIONS
// ===============================

app.get(
    "/api/notifications",
    authMiddleware,
    roleMiddleware("CITIZEN"),
    (req, res) => {

        const sql = `
            SELECT
                n.id,
                n.complaint_id,
                n.title,
                n.message,
                n.is_read,
                n.created_at,
                c.complaint_number
            FROM notifications n
            LEFT JOIN complaints c
                ON n.complaint_id = c.id
            WHERE n.user_id = ?
            ORDER BY n.created_at DESC
        `;

        db.query(sql, [req.user.id], (err, results) => {

            if (err) {
                return res.status(500).json({
                    success: false,
                    message: "Failed to fetch notifications",
                    error: err.message
                });
            }

            res.json({
                success: true,
                notifications: results
            });
        });
    }
);

// ===============================
// OFFICER DASHBOARD
// ===============================

app.get(
    "/api/officer/complaints",
    authMiddleware,
    roleMiddleware("OFFICER"),
    (req, res) => {

        const sql = `
            SELECT
                c.id,
                c.complaint_number,
                c.title,
                c.description,
                c.category,
                c.priority,
                c.status,
                c.created_at,
                d.name AS department_name,
                u.name AS citizen_name
            FROM complaints c
            JOIN complaint_assignments ca
                ON c.id = ca.complaint_id
            JOIN departments d
                ON c.department_id = d.id
            JOIN users u
                ON c.citizen_id = u.id
            WHERE ca.officer_id = ?
            ORDER BY c.created_at DESC
        `;

        db.query(sql, [req.user.id], (err, results) => {

            if (err) {
                return res.status(500).json({
                    success: false,
                    message: "Failed to fetch officer complaints",
                    error: err.message
                });
            }

            res.json({
                success: true,
                complaints: results
            });
        });
    }
);
// ===============================
// CITIZEN - UPLOAD COMPLAINT EVIDENCE
// ===============================

app.post(
    "/api/complaints/:complaintId/evidence",
    authMiddleware,
    roleMiddleware("CITIZEN"),
    upload.single("evidence"),
    (req, res) => {

        const complaintId = req.params.complaintId;

        // Check file uploaded
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Evidence file is required."
            });
        }

        // Step 1: Check complaint belongs to logged-in citizen
        const checkSql = `
            SELECT id
            FROM complaints
            WHERE id = ?
            AND citizen_id = ?
        `;

        db.query(
            checkSql,
            [complaintId, req.user.id],
            (err, results) => {

                if (err) {
                    return res.status(500).json({
                        success: false,
                        message: "Failed to verify complaint",
                        error: err.message
                    });
                }

                if (results.length === 0) {
                    return res.status(403).json({
                        success: false,
                        message: "You can only upload evidence for your own complaint."
                    });
                }

                // Step 2: Save evidence information in database
                const fileUrl = `/uploads/${req.file.filename}`;

                const sql = `
                    INSERT INTO complaint_evidence
                    (complaint_id, uploaded_by, file_url, file_type)
                    VALUES (?, ?, ?, ?)
                `;

                db.query(
                    sql,
                    [
                        complaintId,
                        req.user.id,
                        fileUrl,
                        req.file.mimetype
                    ],
                    (err, result) => {

                        if (err) {
                            return res.status(500).json({
                                success: false,
                                message: "File uploaded but database save failed",
                                error: err.message
                            });
                        }

                        res.status(201).json({
                            success: true,
                            message: "Evidence uploaded successfully!",
                            evidenceId: result.insertId,
                            complaintId: complaintId,
                            file: {
                                filename: req.file.filename,
                                originalName: req.file.originalname,
                                type: req.file.mimetype,
                                size: req.file.size,
                                url: fileUrl
                            }
                        });
                    }
                );
            }
        );
    }
);
// ===============================
// CITIZEN - SUBMIT FEEDBACK
// ===============================

app.post(
    "/api/complaints/:complaintId/feedback",
    authMiddleware,
    roleMiddleware("CITIZEN"),
    (req, res) => {

        const complaintId = req.params.complaintId;
        const { rating, comment } = req.body;

        // Check rating
        if (!rating || rating < 1 || rating > 5) {
            return res.status(400).json({
                success: false,
                message: "Rating must be between 1 and 5."
            });
        }

        // Check complaint belongs to logged-in citizen
        const checkSql = `
            SELECT id
            FROM complaints
            WHERE id = ?
            AND citizen_id = ?
        `;

        db.query(
            checkSql,
            [complaintId, req.user.id],
            (err, results) => {

                if (err) {
                    return res.status(500).json({
                        success: false,
                        message: "Failed to verify complaint",
                        error: err.message
                    });
                }

                if (results.length === 0) {
                    return res.status(403).json({
                        success: false,
                        message: "You can only give feedback for your own complaint."
                    });
                }

                // Save feedback
                const sql = `
                    INSERT INTO feedback
                    (complaint_id, citizen_id, rating, comment)
                    VALUES (?, ?, ?, ?)
                `;

                db.query(
                    sql,
                    [
                        complaintId,
                        req.user.id,
                        rating,
                        comment || null
                    ],
                    (err, result) => {

                        if (err) {
                            return res.status(500).json({
                                success: false,
                                message: "Failed to save feedback",
                                error: err.message
                            });
                        }

                        res.status(201).json({
                            success: true,
                            message: "Feedback submitted successfully!",
                            feedbackId: result.insertId,
                            complaintId: complaintId,
                            rating: rating,
                            comment: comment || null
                        });
                    }
                );
            }
        );
    }
);
// ===============================
// GEMINI AI TEST
// ===============================

app.get("/api/ai/test", async (req, res) => {

    try {
        const result = await model.generateContent(
            "Explain in one short sentence what a citizen complaint management system does."
        );

        const response = result.response.text();

        res.json({
            success: true,
            message: "Gemini AI is working!",
            ai_response: response
        });

    } catch (error) {

        console.error("Gemini Error:", error);

        res.status(500).json({
            success: false,
            message: "Gemini AI request failed",
            error: error.message
        });
    }
});
// ===============================
// HEALTH CHECK ENDPOINT (Phase 13)
// Safe, no secrets, no internal paths
// ===============================
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        status: "healthy",
        service: "awaaz-ai-backend",
        timestamp: new Date().toISOString()
    });
});
app.listen(PORT, () => {
    console.log(`Awaaz-AI Backend running on http://localhost:${PORT}`);
});