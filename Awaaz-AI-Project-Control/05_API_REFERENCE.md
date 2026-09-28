# 📡 Awaaz-AI — Complete REST API Reference

> **Audited For**: Team NEXORA (SIH 2026)  
> **Base URL**: `http://localhost:5000`  
> **Authentication Header**: `Authorization: Bearer <JWT_TOKEN>`  
> **Standard Response Envelope**: `{ success: boolean, data?: any, error?: { code: string, message: string } }`  

---

## 📑 Endpoint Categories

1. **System & Health**
2. **Authentication (`/api/auth`)**
3. **Citizen Grievance Management (`/api/complaints` & `/api/my-complaints`)**
4. **Officer Workflow (`/api/officer`)**
5. **Municipal Administration (`/api/admin`)**
6. **Artificial Intelligence (`/api/ai`)**
7. **Departments (`/api/departments`)**

---

## 1. System & Health

### `GET /api/health`
* **Method**: `GET`
* **Path**: `/api/health`
* **Auth Required**: No
* **Role Required**: Public
* **Input**: None
* **Output**:
  ```json
  {
    "success": true,
    "status": "healthy",
    "service": "awaaz-ai-backend",
    "timestamp": "2026-09-06T06:00:00.000Z",
    "uptime": 124.5
  }
  ```
* **Important Errors**: `500 Server Error` if server process is dead.
* **Related Frontend File**: Health check monitors.
* **Related Backend File**: `awaaz-backend/server.js` (Line 1083)
* **How to Test**: Run `curl http://localhost:5000/api/health` in terminal.

---

## 2. Authentication Endpoints (`/api/auth`)

### `POST /api/auth/register`
* **Method**: `POST`
* **Path**: `/api/auth/register`
* **Auth Required**: No
* **Role Required**: Public
* **Input**: `Content-Type: application/json`
  ```json
  { "name": "Rahul Sharma", "phone": "9876543210", "password": "Password123!", "email": "rahul@example.com" }
  ```
* **Output**: `201 Created` with `{ success: true, message: "User registered successfully", userId: 42 }`
* **Important Errors**: `400 Bad Request` (Validation error / Phone already registered).
* **Related Frontend File**: `awaaz-frontend/app/login/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/auth.js`
* **How to Test**: Verified via `test-phase2.js`.

---

### `POST /api/auth/login`
* **Method**: `POST`
* **Path**: `/api/auth/login`
* **Auth Required**: No
* **Role Required**: Public
* **Input**: `Content-Type: application/json`
  ```json
  { "phone": "9876543210", "password": "Password123!" }
  ```
* **Output**: `200 OK`
  ```json
  {
    "success": true,
    "token": "eyJhbGciOi...",
    "user": { "id": 1, "name": "Rahul Sharma", "phone": "9876543210", "role": "citizen" }
  }
  ```
* **Important Errors**: `401 Unauthorized` (Invalid credentials or unconfirmed staff account).
* **Related Frontend File**: `awaaz-frontend/app/login/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/auth.js`
* **How to Test**: Run `node scripts/test-phase2.js`.

---

### `POST /api/auth/send-otp`
* **Method**: `POST`
* **Path**: `/api/auth/send-otp`
* **Auth Required**: No
* **Role Required**: Public
* **Input**: `{ "phone": "9876543210" }`
* **Output**: `200 OK` with `{ success: true, message: "OTP sent successfully" }`
* **Important Errors**: `400 Bad Request` (Invalid 10-digit Indian phone format).
* **Related Frontend File**: `awaaz-frontend/app/login/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/auth.js`
* **How to Test**: Verified via `test-phase2.js`.

---

### `POST /api/auth/verify-otp`
* **Method**: `POST`
* **Path**: `/api/auth/verify-otp`
* **Auth Required**: No
* **Role Required**: Public
* **Input**: `{ "phone": "9876543210", "otp": "123456" }`
* **Output**: `200 OK` with `{ success: true, token: "...", user: { ... } }`
* **Important Errors**: `400 Bad Request` (Expired or invalid OTP).
* **Related Frontend File**: `awaaz-frontend/app/login/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/auth.js`
* **How to Test**: Run `node scripts/test-phase2.js`.

---

### `GET /api/auth/me`
* **Method**: `GET`
* **Path**: `/api/auth/me`
* **Auth Required**: Yes (`Bearer <token>`)
* **Role Required**: Any authenticated user
* **Input**: None
* **Output**: `200 OK` with user profile object.
* **Important Errors**: `401 Unauthorized` (Missing or malformed token).
* **Related Frontend File**: `awaaz-frontend/lib/store.ts`
* **Related Backend File**: `awaaz-backend/routes/auth.js`
* **How to Test**: Run `node scripts/test-phase2.js`.

---

## 3. Citizen Grievance Endpoints (`/api/complaints`)

### `POST /api/complaints`
* **Method**: `POST`
* **Path**: `/api/complaints`
* **Auth Required**: Yes (`Bearer <token>`)
* **Role Required**: `citizen`, `admin`
* **Input**: `multipart/form-data` containing:
  - `title`: string (min 5 chars)
  - `description`: string (min 10 chars)
  - `category`: string (optional, e.g. "roads")
  - `latitude`: decimal (optional)
  - `longitude`: decimal (optional)
  - `evidence`: File attachment (image, max 5MB)
* **Output**: `201 Created`
  ```json
  {
    "success": true,
    "message": "Complaint lodged successfully",
    "complaint": { "id": 105, "status": "received", "priority": "high", "department_id": 1 },
    "duplicate": { "is_duplicate": false }
  }
  ```
* **Important Errors**: `400 Bad Request` (Missing title/description).
* **Related Frontend File**: `awaaz-frontend/app/awaaz/new/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/complaints.js`
* **How to Test**: Run `node scripts/test-phases-3-4-5.js`.

---

### `GET /api/complaints/track/:id`
* **Method**: `GET`
* **Path**: `/api/complaints/track/:id`
* **Auth Required**: No (Public Tracking)
* **Role Required**: Public
* **Input**: `:id` parameter (e.g. `105`)
* **Output**: `200 OK` with complaint details, public timeline, and status history.
* **Important Errors**: `404 Not Found` if complaint ID does not exist.
* **Related Frontend File**: `awaaz-frontend/app/awaaz/tracking/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/complaints.js`
* **How to Test**: Open `http://localhost:3000/awaaz/tracking` in browser.

---

### `GET /api/my-complaints`
* **Method**: `GET`
* **Path**: `/api/my-complaints`
* **Auth Required**: Yes
* **Role Required**: `citizen`
* **Input**: None
* **Output**: `200 OK` with array of complaints submitted by the authenticated user.
* **Related Frontend File**: `awaaz-frontend/app/profile/page.tsx`
* **Related Backend File**: `awaaz-backend/server.js` & `routes/complaints.js`
* **How to Test**: Run `node scripts/test-phases-3-4-5.js`.

---

### `POST /api/complaints/:id/feedback`
* **Method**: `POST`
* **Path**: `/api/complaints/:id/feedback`
* **Auth Required**: Yes
* **Role Required**: Owner Citizen
* **Input**: `{ "rating": 5, "comments": "Pothole fixed cleanly!" }`
* **Output**: `200 OK`
  - Rating 3–5: Status transitions to `closed`.
  - Rating 1–2: Status transitions to `not-satisfied` and triggers escalation.
* **Important Errors**: `403 Forbidden` if user does not own complaint; `400 Bad Request` if ticket is not in `completed` or `feedback-pending`.
* **Related Frontend File**: `awaaz-frontend/app/awaaz/tracking/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/complaints.js`
* **How to Test**: Run `node scripts/test-batch1-integration.js`.

---

## 4. Officer Workflow Endpoints (`/api/officer`)

### `GET /api/officer/complaints`
* **Method**: `GET`
* **Path**: `/api/officer/complaints`
* **Auth Required**: Yes
* **Role Required**: `je`, `karamchari`, `senior`, `admin`
* **Input**: Query params: `?status=...&page=1&limit=20`
* **Output**: `200 OK` with list of department-assigned complaints.
* **Related Frontend File**: `awaaz-frontend/app/officer/dashboard/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/officer.js`
* **How to Test**: Run `node scripts/test-batch1-integration.js`.

---

### `POST /api/officer/complaints/:id/assign`
* **Method**: `POST`
* **Path**: `/api/officer/complaints/:id/assign`
* **Auth Required**: Yes
* **Role Required**: `je`, `admin`
* **Input**: `{ "assigned_to": 12, "notes": "Inspect and repair pipeline" }`
* **Output**: `200 OK` with updated status `assigned-field`.
* **Related Frontend File**: `awaaz-frontend/app/officer/dashboard/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/officer.js`
* **How to Test**: Run `node scripts/test-batch1-integration.js`.

---

### `POST /api/officer/complaints/:id/resolve`
* **Method**: `POST`
* **Path**: `/api/officer/complaints/:id/resolve`
* **Auth Required**: Yes
* **Role Required**: `karamchari`, `je`, `admin`
* **Input**: `multipart/form-data` with required resolution image (`evidence`) and `notes`.
* **Output**: `200 OK`, status updated to `resolved-pending-review` or `senior-review`.
* **Related Frontend File**: Officer resolution modal in `dashboard/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/officer.js`
* **How to Test**: Run `node scripts/test-batch1-integration.js`.

---

### `POST /api/officer/complaints/:id/approve`
* **Method**: `POST`
* **Path**: `/api/officer/complaints/:id/approve`
* **Auth Required**: Yes
* **Role Required**: `senior`, `admin`
* **Input**: `{ "notes": "Approved after site inspection." }`
* **Output**: `200 OK`, status updated to `completed` and citizen prompted for feedback.
* **Related Frontend File**: Officer approval controls.
* **Related Backend File**: `awaaz-backend/routes/officer.js`
* **How to Test**: Run `node scripts/test-batch1-integration.js`.

---

## 5. Municipal Administration Endpoints (`/api/admin`)

### `GET /api/admin/analytics`
* **Method**: `GET`
* **Path**: `/api/admin/analytics`
* **Auth Required**: Yes
* **Role Required**: `admin`
* **Output**: `200 OK` with counts by status, priority, department, and satisfaction percentages.
* **Related Frontend File**: `awaaz-frontend/app/admin/dashboard/page.tsx`
* **Related Backend File**: `awaaz-backend/routes/admin.js`
* **How to Test**: Run `node scripts/test-phase12-security-e2e.js`.

---

### `POST /api/admin/override-status`
* **Method**: `POST`
* **Path**: `/api/admin/override-status`
* **Auth Required**: Yes
* **Role Required**: `admin`
* **Input**: `{ "complaint_id": 101, "new_status": "in-progress", "reason": "Commissioner direct order" }`
* **Output**: `200 OK`
* **Important Errors**: `400 Bad Request` if `reason` is omitted.
* **Related Frontend File**: Admin Override Modal.
* **Related Backend File**: `awaaz-backend/routes/admin.js`
* **How to Test**: Run `node scripts/test-phase12-security-e2e.js`.

---

## 6. Artificial Intelligence Endpoints (`/api/ai`)

### `POST /api/ai/triage`
* **Method**: `POST`
* **Path**: `/api/ai/triage`
* **Auth Required**: Yes
* **Role Required**: Authenticated users
* **Input**: `{ "title": "Large crater in main road", "description": "Cars are getting damaged near city hospital." }`
* **Output**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "department": "Roads & Traffic",
      "department_id": 1,
      "priority": "high",
      "severity_score": 8,
      "confidence": 0.94,
      "summary": "Deep road crater creating severe vehicular hazard"
    }
  }
  ```
* **Fallback**: Returns rule-based triage if Gemini API is unreachable or rate-limited.
* **Related Backend File**: `awaaz-backend/routes/ai.js`
* **How to Test**: Run `node scripts/test-phase10-ai.js`.

---

### `POST /api/ai/verify-photo`
* **Method**: `POST`
* **Path**: `/api/ai/verify-photo`
* **Auth Required**: Yes
* **Role Required**: `je`, `senior`, `admin`
* **Input**: `multipart/form-data` with `complaint_id`, `before_image`, and `after_image`.
* **Output**: `200 OK` with `{ verified: true, confidence: 0.88, match_score: 85, notes: "Pothole filled with fresh tarmac." }`
* **Related Backend File**: `awaaz-backend/routes/ai.js`
* **How to Test**: Run `node scripts/test-phase11-photo-ai.js`.

---

### `GET /api/ai/recommendations/:complaintId`
* **Method**: `GET`
* **Path**: `/api/ai/recommendations/:complaintId`
* **Auth Required**: Yes
* **Role Required**: Officer / Admin
* **Output**: `200 OK` with municipal action items and resource estimates.
* **Related Backend File**: `awaaz-backend/routes/ai.js`
* **How to Test**: Run `node scripts/test-phase10-ai.js`.
