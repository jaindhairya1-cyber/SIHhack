const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const uploadDir = path.join(__dirname, "../uploads");

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// Disallowed extensions (executables, scripts, etc.)
const DANGEROUS_EXTENSIONS = [
    ".exe", ".sh", ".bat", ".cmd", ".msi", ".bin",
    ".js", ".jsx", ".ts", ".tsx", ".php", ".py", ".rb", ".pl",
    ".vbs", ".jar", ".com", ".scr", ".pif"
];

// Allowed MIME types
const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp"
];

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        // Safe randomized filename using crypto
        const ext = path.extname(file.originalname).toLowerCase();
        const randomName = `${Date.now()}-${crypto.randomBytes(16).toString("hex")}${ext}`;
        cb(null, randomName);
    }
});

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();

    // Check dangerous extension
    if (DANGEROUS_EXTENSIONS.includes(ext)) {
        const error = new Error("Executable and script files are strictly prohibited.");
        error.code = "INVALID_FILE_TYPE";
        return cb(error, false);
    }

    // Check MIME type
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
        const error = new Error("Invalid file type. Only JPEG, PNG, and WebP images are allowed.");
        error.code = "INVALID_FILE_TYPE";
        return cb(error, false);
    }

    cb(null, true);
};

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5 MB limit
    },
    fileFilter: fileFilter
});

/**
 * Middleware wrapper that intercepts Multer errors and returns standard JSON responses
 */
function handleUpload(fieldName = "evidence") {
    const singleUpload = upload.single(fieldName);

    return (req, res, next) => {
        singleUpload(req, res, (err) => {
            if (err) {
                if (err instanceof multer.MulterError) {
                    if (err.code === "LIMIT_FILE_SIZE") {
                        return res.status(413).json({
                            success: false,
                            error: {
                                code: "FILE_TOO_LARGE",
                                message: "File size exceeds the maximum limit of 5 MB."
                            }
                        });
                    }
                    return res.status(400).json({
                        success: false,
                        error: {
                            code: "UPLOAD_ERROR",
                            message: err.message
                        }
                    });
                }

                if (err.code === "INVALID_FILE_TYPE") {
                    return res.status(400).json({
                        success: false,
                        error: {
                            code: "INVALID_FILE_TYPE",
                            message: err.message
                        }
                    });
                }

                return res.status(400).json({
                    success: false,
                    error: {
                        code: "UPLOAD_ERROR",
                        message: err.message || "File upload failed."
                    }
                });
            }

            next();
        });
    };
}

module.exports = {
    handleUpload,
    uploadDir
};
