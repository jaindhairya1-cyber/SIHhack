/**
 * Awaaz-AI: Admin Demo Account Seed Script
 * 
 * Safely upserts the documented demo Admin account into the MySQL database
 * using bcrypt password hashing, parameterized SQL, and existing db connection.
 * 
 * Target Demo Credential (from root README.md):
 *   Identifier: admin@awaaz.indore.gov.in
 *   Role:       admin
 *   Password:   Admin@12345
 */

const bcrypt = require("bcrypt");
const db = require("../db");

const DEMO_ADMIN = {
    name: "Indore Municipal Admin",
    email: "admin@awaaz.indore.gov.in",
    phone: "9876543200",
    role: "admin",
    demoPassword: "Admin@12345",
    is_active: 1,
    is_role_confirmed: 1
};

async function seedAdmin() {
    console.log("==================================================");
    console.log("   AWAAZ-AI: SEEDING DEMO ADMIN ACCOUNT           ");
    console.log("==================================================");

    try {
        const saltRounds = 10;
        const passwordHash = await bcrypt.hash(DEMO_ADMIN.demoPassword, saltRounds);

        // Check if account with this email already exists
        db.query(
            "SELECT id, email, role, is_active, is_role_confirmed FROM users WHERE email = ?",
            [DEMO_ADMIN.email],
            (selectErr, rows) => {
                if (selectErr) {
                    console.error("❌ Database query error:", selectErr.message);
                    process.exit(1);
                }

                if (rows && rows.length > 0) {
                    // Update existing record
                    const user = rows[0];
                    db.query(
                        `UPDATE users 
                         SET name = ?, role = 'admin', is_active = 1, is_role_confirmed = 1, password_hash = ?
                         WHERE id = ?`,
                        [DEMO_ADMIN.name, passwordHash, user.id],
                        (updateErr) => {
                            if (updateErr) {
                                console.error("❌ Failed to update admin account:", updateErr.message);
                                process.exit(1);
                            }
                            console.log(`✅ Admin account updated successfully! (User ID: ${user.id})`);
                            printSummary();
                            process.exit(0);
                        }
                    );
                } else {
                    // Insert new record
                    db.query(
                        `INSERT INTO users (name, email, phone, role, is_active, is_role_confirmed, password_hash, created_at)
                         VALUES (?, ?, ?, 'admin', 1, 1, ?, NOW())`,
                        [DEMO_ADMIN.name, DEMO_ADMIN.email, DEMO_ADMIN.phone, passwordHash],
                        (insertErr, result) => {
                            if (insertErr) {
                                console.error("❌ Failed to insert admin account:", insertErr.message);
                                process.exit(1);
                            }
                            console.log(`✅ Admin account created successfully! (User ID: ${result.insertId})`);
                            printSummary();
                            process.exit(0);
                        }
                    );
                }
            }
        );
    } catch (err) {
        console.error("❌ Unexpected error during admin seed:", err.message);
        process.exit(1);
    }
}

function printSummary() {
    console.log("\n--------------------------------------------------");
    console.log("Intended Demo Admin Login:");
    console.log(`  Identifier : ${DEMO_ADMIN.email}`);
    console.log(`  Password   : ${DEMO_ADMIN.demoPassword}`);
    console.log(`  Role       : ${DEMO_ADMIN.role}`);
    console.log(`  Status     : is_active=1, is_role_confirmed=1`);
    console.log("--------------------------------------------------\n");
}

seedAdmin();
