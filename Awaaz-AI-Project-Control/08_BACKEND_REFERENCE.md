# ⚙️ Awaaz-AI — Backend Architecture & Service Reference

> **Runtime**: Node.js v20+ / Express.js v4.21  
> **Database Client**: `mysql2/promise`  
> **Port**: `5000` (Configurable via `PORT` environment variable)  
> **Architecture**: Layered Controller-Service-Data Pattern  

---

## 🏗️ Architectural Overview

Awaaz-AI's backend is designed with strict separation of concerns:
1. **Network Layer (`server.js`)**: Configures Express, CORS, static `/uploads` serving, JSON parsing, and route mounting.
2. **Route Layer (`routes/`)**: Declares endpoints, attaches authentication middleware, and enforces role-based access control (RBAC).
3. **Controller Layer (`controllers/`)**: Validates HTTP input, delegates business logic, and formats standardized JSON envelopes.
4. **Domain Services (`services/`)**: Houses core algorithms:
   - `lifecycleService.js`: Grievance state machine.
   - `duplicateService.js`: Semantic and spatial duplicate detection.
   - `geminiService.js`: Multimodal Google Gemini triage and vision verification.
5. **Data Layer (`config/db.js` / `db.js`)**: Manages MySQL connection pools with parameterized query execution.

---

## 🔄 The Complete Journey of a Complaint (Creation to Closure)

Here is how a complaint moves through the backend step-by-step:

```text
[Citizen Submits] 
       │
       ▼
1. POST /api/complaints
       │──> Multi-part upload handled by Multer (saves to /uploads)
       │──> Duplicate Service checks text & GPS distance (detects duplicates)
       │──> Gemini AI triages department, priority, and public safety impact
       │──> Inserts record into `complaints` with status: 'received'
       │──> Inserts initial entry into `complaint_status_history`
       │──> Dispatches notification to responsible department
       │
       ▼
2. Dispatched to JE
       │──> Lifecycle status advances to 'assigned-je'
       │──> JE views complaint via GET /api/officer/complaints
       │
       ▼
3. JE Delegates to Field Worker
       │──> JE calls POST /api/officer/complaints/:id/assign
       │──> Inserts active assignment into `complaint_assignments`
       │──> Status transitions to 'assigned-field'
       │──> Karamchari receives notification
       │
       ▼
4. Field Worker Inspects & Executes
       │──> Karamchari updates status to 'in-progress' or 'inspection'
       │──> Once physical repair is complete, Karamchari uploads 'after' photo
       │──> Calls POST /api/officer/complaints/:id/resolve
       │──> Evidence saved to `complaint_evidence`
       │──> Status transitions to 'resolved-pending-review' (or 'senior-review' if urgent)
       │
       ▼
5. Multimodal AI / Senior Verification
       │──> Gemini Vision AI verifies before/after photos (match score & confidence)
       │──> Senior officer reviews and calls POST /api/officer/complaints/:id/approve
       │──> Status transitions to 'completed'
       │
       ▼
6. Citizen Feedback & Closure
       │──> Citizen notified: 'feedback-pending'
       │──> Citizen calls POST /api/complaints/:id/feedback with rating (1–5)
       │──> If Rating >= 3: Complaint moves to 'closed'
       │──> If Rating <= 2: Complaint moves to 'not-satisfied' & triggers re-escalation
```

---

## 🧩 Middleware Pipeline

### 1. `middleware/authMiddleware.js`
* Intercepts incoming requests.
* Checks header: `Authorization: Bearer <token>`.
* Verifies signature using `process.env.JWT_SECRET`.
* Decodes payload and injects `req.user = { id, role, phone, department_id }`.
* Returns `401 Unauthorized` if token is invalid or expired.

### 2. `middleware/roleMiddleware.js`
* Enforces role-based permissions: `roleMiddleware(['admin', 'je'])`.
* Checks `req.user.role` against the permitted roles array.
* Rejects unauthorized requests immediately with `403 Forbidden`.

### 3. `middleware/uploadMiddleware.js`
* Configured using `multer.diskStorage`.
* Validates MIME types (restricting to `image/jpeg`, `image/png`, `image/webp`).
* Enforces maximum file size limit: **5 Megabytes**.
* Automatically creates `awaaz-backend/uploads/` directory if missing.

---

## 🔒 Security & Defensive Engineering

* **Parameterized SQL**: All database queries strictly use `?` placeholders (e.g., `db.query('SELECT * FROM users WHERE id = ?', [id])`), eliminating SQL injection vulnerabilities.
* **Password Hashing**: User passwords are encrypted with `bcrypt` using a salt work factor of 10.
* **No Plaintext Passwords**: Database queries explicitly exclude `password_hash` from user lists and profile returns.
* **Safe Health Probes**: `/api/health` exposes system uptime and database connectivity without leaking directory structures or environment variable keys.
