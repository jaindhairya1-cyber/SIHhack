# 📝 Awaaz-AI — File-by-File Changelog & Architectural Map

> **Project**: Awaaz-AI (Team NEXORA)  
> **Repository Baseline**: SIH 2026 / Phases 0–13 Complete Implementation  

---

## 🌟 Overview
This document tracks all critical application files, detailing their development lifecycle, purpose, architectural connections, and clear safety rules for future maintainers.

---

## 📂 Section 1: Detailed File Inventory

### 1. `awaaz-backend/services/lifecycleService.js`
* **Path**: `awaaz-backend/services/lifecycleService.js`
* **Status**: New (Created during Phase 3)
* **Type**: Backend Service / Core Domain Logic
* **What Changed**: Implemented the strict 12-state grievance status machine (`received`, `assigned-je`, `assigned-field`, `in-progress`, `inspection`, `resolved-pending-review`, `senior-review`, `completed`, `feedback-pending`, `closed`, `not-satisfied`, `rejected`). Enforces which roles can execute specific state transitions and writes every change atomically to `complaint_status_history`.
* **Why It Changed**: Replaces uncontrolled manual database updates with an authoritative, audit-trailed state machine.
* **Connected Files**: `awaaz-backend/controllers/complaintController.js`, `awaaz-backend/controllers/officerController.js`, `awaaz-backend/controllers/adminController.js`.
* **If I Need to Update This Later**: If adding a new state (e.g., `escalated-to-commissioner`), add the state to `VALID_STATUSES` and specify allowed transitions in `ALLOWED_TRANSITIONS`.
* **DO NOT CHANGE**: Do not remove validation logic or allow arbitrary status jumps; this prevents unauthorized workflow bypasses.

---

### 2. `awaaz-backend/services/geminiService.js`
* **Path**: `awaaz-backend/services/geminiService.js`
* **Status**: New (Created during Phase 10 & 11)
* **Type**: Backend Service / AI Integration
* **What Changed**: Integrated `@google/genai` using model `gemini-3.6-flash`. Implements structured prompt parsing for automated grievance triage (department, priority, safety score), multimodal before-and-after photo verification (`verifyResolutionPhoto`), strategic recommendations, and graceful fallback to rule-based keyword triage (`triageWithRules`) when the Gemini API is rate-limited or unreachable.
* **Why It Changed**: Provides intelligent municipal automation without failing when external API quotas are exceeded.
* **Connected Files**: `awaaz-backend/controllers/aiController.js`, `awaaz-backend/controllers/complaintController.js`, `awaaz-backend/controllers/officerController.js`.
* **If I Need to Update This Later**: If Google releases a new Gemini model (e.g., `gemini-2.5-flash`), update `MODEL_NAME = '...'` in this file.
* **DO NOT CHANGE**: Do not remove the `try/catch` fallback blocks; without them, quota exhaustion (HTTP 429) will crash citizen complaint submission.

---

### 3. `awaaz-backend/services/duplicateService.js`
* **Path**: `awaaz-backend/services/duplicateService.js`
* **Status**: New (Created during Phase 10)
* **Type**: Backend Service / Algorithmic Engine
* **What Changed**: Implements dual-criteria duplicate grievance detection using:
  1. Text tokenization, stop-word removal, and Jaccard similarity score (threshold: ≥ 0.40).
  2. Haversine spherical distance calculation (threshold: ≤ 0.50 km / 500 meters).
  Writes detected duplicates to `duplicate_detections`.
* **Why It Changed**: Prevents duplicate complaints from generating redundant field work orders for the same physical issue.
* **Connected Files**: `awaaz-backend/controllers/complaintController.js`, `awaaz-backend/routes/complaintRoutes.js`.
* **If I Need to Update This Later**: Adjust `SIMILARITY_THRESHOLD` or `DISTANCE_THRESHOLD_KM` to tune detection sensitivity.
* **DO NOT CHANGE**: Ensure GPS coordinate null-checks remain intact so complaints without GPS don't throw runtime exceptions.

---

### 4. `awaaz-backend/controllers/officerController.js`
* **Path**: `awaaz-backend/controllers/officerController.js`
* **Status**: Existing / Extensively Expanded (Phases 6–9)
* **Type**: Backend Controller
* **What Changed**: Implemented department-filtered grievance queries for Junior Engineers (`je`), subordinate worker assignment (`assigned-field`), Karamchari field inspection and resolution with photo proof upload, and Senior Officer review approval/rejection endpoints.
* **Why It Changed**: Provides complete role-specific workflow handling for all municipal officers.
* **Connected Files**: `awaaz-backend/routes/officerRoutes.js`, `awaaz-backend/services/lifecycleService.js`.
* **If I Need to Update This Later**: Add new officer action endpoints here, ensuring they are wrapped in `requireRole(...)`.
* **DO NOT CHANGE**: Do not bypass the `complaint_assignments` insert queries during assignment; accountability depends on them.

---

### 5. `awaaz-backend/controllers/adminController.js`
* **Path**: `awaaz-backend/controllers/adminController.js`
* **Status**: Existing / Extensively Expanded (Phases 8 & 12)
* **Type**: Backend Controller
* **What Changed**: Added aggregate dashboard metrics (counts by status, department breakdowns, SLA breaches), user role management, and the administrative emergency status override (`POST /api/admin/override-status`) which logs mandatory override rationale directly to `complaint_status_history`.
* **Why It Changed**: Gives municipal commissioners and IT administrators full visibility and emergency control over stalled complaints.
* **Connected Files**: `awaaz-backend/routes/adminRoutes.js`, `awaaz-frontend/app/admin/dashboard/page.tsx`.
* **If I Need to Update This Later**: Add new analytical aggregation queries here.
* **DO NOT CHANGE**: Emergency override must always require a non-empty `reason` string to preserve audit compliance.

---

### 6. `awaaz-backend/controllers/authController.js`
* **Path**: `awaaz-backend/controllers/authController.js`
* **Status**: Existing / Hardened (Phase 2 & Phase 12)
* **Type**: Backend Controller / Authentication
* **What Changed**: Implemented dual-mode authentication (Password login via bcrypt and mobile OTP verification via `otp_codes` table). Generates signed JWTs with 24-hour expiration. Added secure user profile retrieval and password change endpoints.
* **Why It Changed**: Allows citizens to log in seamlessly via mobile phone OTP while officers use secure password credentials.
* **Connected Files**: `awaaz-backend/routes/authRoutes.js`, `awaaz-backend/middleware/authMiddleware.js`.
* **If I Need to Update This Later**: To integrate an external SMS gateway (e.g., Twilio), replace the console OTP output with an HTTP SMS dispatch call.
* **DO NOT CHANGE**: Never return `password_hash` in user query responses.

---

### 7. `awaaz-frontend/lib/api.ts`
* **Path**: `awaaz-frontend/lib/api.ts`
* **Status**: Existing / Updated (Phases 6–13)
* **Type**: Frontend API Client
* **What Changed**: Centralized client for all backend REST calls. Automatically attaches `Authorization: Bearer <token>` from `localStorage` (`awaaz_token`), parses JSON, and provides structured error responses.
* **Why It Changed**: Eliminates duplicate `fetch()` boilerplate across pages and prevents missing auth header bugs.
* **Connected Files**: All pages under `awaaz-frontend/app/`.
* **If I Need to Update This Later**: Add helper functions for newly created REST endpoints here.
* **DO NOT CHANGE**: Preserve the token extraction logic from `localStorage.getItem('awaaz_token')`.

---

## 🆕 Section 2: Important Newly Created Files

| File Path | Created Phase | Runtime Required? | Test-Only? | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `awaaz-backend/services/lifecycleService.js` | Phase 3 | ✅ **Yes** | No | 12-state grievance machine & allowed transition validator |
| `awaaz-backend/services/duplicateService.js` | Phase 10 | ✅ **Yes** | No | Jaccard text similarity and GPS proximity duplicate detection |
| `awaaz-backend/services/geminiService.js` | Phase 10/11 | ✅ **Yes** | No | Gemini 3.6 Flash multimodal triage, vision comparison & fallback |
| `awaaz-backend/controllers/aiController.js` | Phase 10 | ✅ **Yes** | No | AI triage, verification, and recommendations REST controller |
| `awaaz-backend/routes/aiRoutes.js` | Phase 10 | ✅ **Yes** | No | REST routes for `/api/ai/*` |
| `awaaz-backend/scripts/migrate-v5.sql` | Phase 1 | ⚠️ Setup Only | No | Authoritative 16-table MySQL schema definition |
| `awaaz-backend/scripts/test-phase2.js` | Phase 2 | No | 🧪 **Yes** | Automated authentication test suite (48 tests) |
| `awaaz-backend/scripts/test-phases-3-4-5.js` | Phase 3–5 | No | 🧪 **Yes** | Complaint creation, tracking & lifecycle suite (40 tests) |
| `awaaz-backend/scripts/test-batch1-integration.js` | Phase 6–9 | No | 🧪 **Yes** | Officer portals, assignment & feedback suite (29 tests) |
| `awaaz-backend/scripts/test-phase10-ai.js` | Phase 10 | No | 🧪 **Yes** | Gemini triage, rule fallback & duplicate suite (28 tests) |
| `awaaz-backend/scripts/test-phase11-photo-ai.js` | Phase 11 | No | 🧪 **Yes** | Multimodal photo verification suite (16 tests) |
| `awaaz-backend/scripts/test-phase12-security-e2e.js`| Phase 12 | No | 🧪 **Yes** | Security, RBAC, SQL injection & E2E suite (38 tests) |

---

## 🛠️ Section 3: Important Existing Files Modified

| File Path | Nature of Modification | Current State |
| :--- | :--- | :--- |
| `awaaz-backend/server.js` | Added `/api/ai`, `/api/officer`, `/api/admin` routes; enabled CORS and JSON body limits. | Clean, modular, stable. |
| `awaaz-backend/controllers/complaintController.js` | Hooked automated duplicate check and AI triage on creation; wired feedback threshold lifecycle. | Production-ready, fully tested. |
| `awaaz-backend/middleware/authMiddleware.js` | Added Bearer token parsing and standardized user object attachment. | Robust error handling on expired tokens. |
| `awaaz-backend/middleware/roleMiddleware.js` | Implemented strict array-based role check (`requireRole([...])`). | Blocks unauthorized role elevation with HTTP 403. |
| `awaaz-frontend/middleware.ts` | Added route guards for `/admin` and protected `/awaaz/*` citizen paths. | Prevents unauthenticated access at Edge level. |
