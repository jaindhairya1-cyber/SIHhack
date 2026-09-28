# 🛡️ Awaaz-AI — Authentication, Authorization & Security Architecture

> **Security Standard**: Enterprise Civic Defense  
> **Target Audience**: Maintainers & SIH Technical Evaluators  
> **Key Protocols**: JWT (HS256), Bcrypt (Salt 10), One-Time-Password (SHA256 hashed)  

---

## 🔐 1. Authentication Architecture

### Dual-Mode Login Flow
Awaaz-AI provides two distinct authentication pathways suited to different user roles:
1. **Citizen Mobile OTP Pathway**:
   - Citizen enters a 10-digit Indian phone number (`/api/auth/send-otp`).
   - Backend generates a 6-digit random code, hashes it with SHA-256, and stores it in `otp_codes` with a 5-minute expiry.
   - Citizen submits OTP (`/api/auth/verify-otp`).
   - If valid and unused, backend creates/retrieves citizen record and issues JWT.
2. **Staff Password Pathway**:
   - Municipal officers (`je`, `karamchari`, `senior`, `admin`) log in using email/phone and password (`/api/auth/login`).
   - Backend compares password against `password_hash` using `bcrypt.compare`.
   - Legacy officer security flag: If `is_active = FALSE` or `is_role_confirmed = FALSE`, login is halted until an Administrator confirms the account.

---

## 🛡️ 2. Defense Mechanisms

### A. SQL Injection Prevention
* **Zero String Interpolation**: Every dynamic query across the codebase uses parameterized `?` placeholders handled by `mysql2`.
* **Verified**: Phase 12 automated security suite executes raw SQL injection payloads (`' OR 1=1 --`, `UNION SELECT`) against login, tracking, and filter parameters; all are safely treated as literal text.

### B. Role-Based Access Control (RBAC)
* **Authoritative Server**: Frontend hiding of buttons is purely cosmetic. The backend intercepts every request with `requireRole(['allowed_role'])`.
* **Elevation Defense**: If a citizen attempts to call `/api/officer/complaints/:id/assign` or `/api/admin/analytics`, the server immediately responds with `403 Forbidden`.

### C. Resource Ownership Protection
* **Citizen Data Isolation**: When submitting feedback or updating a grievance, the server verifies `complaint.citizen_id === req.user.id`. Citizens cannot view other citizens' private grievance contact details or submit fake ratings.

### D. File Upload Security
* **Multer Filtering**: File extensions and MIME types are restricted to images (`.jpg`, `.jpeg`, `.png`, `.webp`).
* **Payload Size Ceiling**: Strict 5MB limit enforced per file to prevent Denial-of-Service (DoS) buffer attacks.
* **Storage Sanitization**: Files are saved with randomized millisecond-epoch prefixes, eliminating path traversal attacks (`../../evil.sh`).

### E. Emergency Administrative Override & Audit Log
* If a grievance is stalled in an unexpected state, an Administrator can invoke `POST /api/admin/override-status`.
* **Mandatory Rationale**: The API rejects overrides if the `reason` parameter is empty.
* **Audit Trail**: The action, previous status, new status, timestamp, and admin ID are committed immutably to `complaint_status_history`.

---

## ⚠️ 3. Beginner Guide: "If I change authentication, what can break?"

If you plan to modify authentication code in `controllers/authController.js` or `middleware/authMiddleware.js`, be aware of these cascading dependencies:

| If you modify... | This will break... | How to avoid breaking it |
| :--- | :--- | :--- |
| **JWT Payload Structure** (`{ id, role, phone }`) | `roleMiddleware.js`, `officerController.js`, `complaintController.js` | Always include `id`, `role`, and `department_id` in the token payload. |
| **Token Expiry Duration** | Active user sessions in frontend | Set expiration reasonably (default: 24h). |
| **Password Hashing Salt** | Existing user password validation | Never reduce salt below 10; do not alter bcrypt algorithm. |
| **OTP Expiry Window** | Mobile verification form in frontend | Keep OTP expiry between 3 to 5 minutes. |
| **Bearer Header Format** | Frontend API client `lib/api.ts` | Always expect `Authorization: Bearer <token>`. |
| **User Role Enum** | Database integrity and frontend role guards | Keep the 5 canonical roles: `citizen`, `je`, `karamchari`, `senior`, `admin`. |
