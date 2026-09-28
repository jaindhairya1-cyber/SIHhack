/**
 * Role Authorization Middleware
 * Validates that req.user.role matches one of the allowed roles.
 * Supports variadic args: roleMiddleware("admin"), roleMiddleware("senior", "admin"), or arrays roleMiddleware(["admin", "senior"])
 */
const roleMiddleware = (...roles) => {
    // Flatten in case an array was passed as a single argument
    const allowedRoles = roles.flat().map(r => String(r).toLowerCase());

    return (req, res, next) => {
        if (!req.user || !req.user.role) {
            return res.status(401).json({
                success: false,
                error: {
                    code: "UNAUTHORIZED",
                    message: "Authentication required."
                }
            });
        }

        const userRole = String(req.user.role).toLowerCase();

        if (!allowedRoles.includes(userRole)) {
            return res.status(403).json({
                success: false,
                error: {
                    code: "FORBIDDEN",
                    message: "You do not have permission to perform this action."
                }
            });
        }

        next();
    };
};

module.exports = roleMiddleware;