# 📜 Awaaz-AI — Project Development Changelog

> **Project**: Awaaz-AI  
> **Team**: NEXORA (SIH 2026)  
> **Repository Baseline**: Phases 0 through 13 + Master Control Phase  

---

## 📅 Chronological Phase History

### Phase 0: Environment Audit & Architecture Baseline
* **Goal**: Establish project integrity, audit existing directory structure, verify Node.js and MySQL prerequisites.
* **Implemented**: Created baseline backups, audited dependencies in `package.json`, aligned Express and Next.js communication ports.
* **Important Files**: `awaaz-backend/package.json`, `awaaz-frontend/package.json`.
* **Status**: ✅ **COMPLETED & VERIFIED**

---

### Phase 1: Database v5 Schema Migration
* **Goal**: Migrate the MySQL database to an enterprise 16-table relational schema.
* **Implemented**: Executed `migrate-v5.sql`. Established core tables (`users`, `departments`, `complaints`, `complaint_assignments`, `complaint_status_history`, `complaint_evidence`, `feedback`, `notifications`, `ai_analysis`, `complaint_clusters`, `otp_codes`, `duplicate_detections`, `hotspot_data`, `ai_recommendations`, `photo_verifications`, `ai_audit_trail`).
* **Important Files**: `awaaz-backend/scripts/migrate-v5.sql`.
* **Status**: ✅ **COMPLETED & VERIFIED**

---

### Phase 2: Authoritative Backend Authentication
* **Goal**: Implement secure dual-mode authentication (Password & Mobile OTP) and strict JWT generation.
* **Implemented**: SHA-256 OTP hashing with 5-minute expiry, Bcrypt password hashing (work factor 10), JWT issuance (24h lifespan), secure `/api/auth/me` profile lookup, and role confirmation checks for legacy officers.
* **Important Files**: `awaaz-backend/routes/auth.js`, `awaaz-backend/controllers/authController.js`, `awaaz-backend/middleware/authMiddleware.js`.
* **Tests**: `awaaz-backend/scripts/test-phase2.js` (**48/48 PASS**).
* **Status**: ✅ **COMPLETED & VERIFIED**

---

### Phases 3, 4 & 5: Grievance Engine, Lifecycle Service & Public Tracking
* **Goal**: Implement the core citizen grievance intake engine, public tracking, and the 12-state grievance machine.
* **Implemented**:
  - Strict 12-state state machine in `services/lifecycleService.js`.
  - Grievance lodgement (`POST /api/complaints`) with Multer photo upload.
  - Public unauthenticated tracking endpoint (`GET /api/complaints/track/:id`).
  - Isolated citizen grievance history (`GET /api/my-complaints`).
* **Important Files**: `awaaz-backend/services/lifecycleService.js`, `awaaz-backend/routes/complaints.js`.
* **Tests**: `awaaz-backend/scripts/test-phases-3-4-5.js` (**40/40 PASS**).
* **Status**: ✅ **COMPLETED & VERIFIED**

---

### Phases 6, 7, 8 & 9: Officer Workflows, Assignments & Citizen Feedback
* **Goal**: Provide custom workflows for all municipal officers and close the citizen redressal loop.
* **Implemented**:
  - Junior Engineer department queue and subordinate worker delegation (`POST /api/officer/complaints/:id/assign`).
  - Field Karamchari inspection updates and resolution photo upload (`POST /api/officer/complaints/:id/resolve`).
  - Senior Officer review, approval, and rejection endpoints.
  - Citizen feedback threshold: Ratings 3–5 advance ticket to `closed`; Ratings 1–2 advance to `not-satisfied` and trigger automated re-escalation.
* **Important Files**: `awaaz-backend/routes/officer.js`, `awaaz-backend/controllers/officerController.js`.
* **Tests**: `awaaz-backend/scripts/test-batch1-integration.js` (**29/29 PASS**).
* **Status**: ✅ **COMPLETED & VERIFIED**

---

### Phase 10: Multimodal AI Grievance Triage & Duplicate Engine
* **Goal**: Integrate Google Gemini 3.6 Flash for automated triage, and deploy spatial/textual duplicate detection.
* **Implemented**:
  - Automated department, priority, and public safety scoring via Gemini SDK (`@google/genai`).
  - Graceful rule fallback (`triageWithRules`) ensuring zero downtime when external AI APIs are unreachable.
  - Haversine distance (<500m) + Jaccard token similarity ($\ge 0.40$) duplicate grievance detector.
* **Important Files**: `awaaz-backend/services/geminiService.js`, `awaaz-backend/services/duplicateService.js`, `awaaz-backend/routes/ai.js`.
* **Tests**: `awaaz-backend/scripts/test-phase10-ai.js` (**28/28 PASS**).
* **Status**: ✅ **COMPLETED & VERIFIED**

---

### Phase 11: Multimodal Photo AI Verification
* **Goal**: Verify field resolution honesty using Gemini Vision comparison.
* **Implemented**:
  - Multimodal before-and-after image ingestion.
  - Confidence scoring and resolution match analysis written to `photo_verifications`.
  - Comprehensive execution logging in `ai_audit_trail`.
* **Important Files**: `awaaz-backend/services/geminiService.js`, `awaaz-backend/routes/ai.js`.
* **Tests**: `awaaz-backend/scripts/test-phase11-photo-ai.js` (**16/16 PASS**).
* **Status**: ✅ **COMPLETED & VERIFIED**

---

### Phase 12: Security Hardening, RBAC & End-to-End Integrity
* **Goal**: Defend against OWASP Top 10 vulnerabilities and ensure strict authorization boundaries.
* **Implemented**:
  - Zero SQL injection vulnerability across all dynamic queries via parameterized SQL.
  - Role-based access control blocking citizen privilege escalation to staff endpoints.
  - Admin emergency status override (`POST /api/admin/override-status`) with mandatory audit reason.
  - Health check sanitization (`GET /api/health`).
* **Important Files**: `awaaz-backend/routes/admin.js`, `awaaz-backend/middleware/roleMiddleware.js`.
* **Tests**: `awaaz-backend/scripts/test-phase12-security-e2e.js` (**38/38 PASS**).
* **Status**: ✅ **COMPLETED & VERIFIED**

---

### Phase 13: System Build & Static Health Audit
* **Goal**: Validate frontend compilation and overall application stability.
* **Implemented**:
  - `npx tsc --noEmit` verified with 0 TypeScript compilation errors.
  - `npm run build` compiled all 9 Next.js App Router routes cleanly with Turbopack.
  - Verified backend health endpoint (`GET /api/health`).
* **Status**: ✅ **COMPLETED & VERIFIED**

---

### Documentation & Master Control Phase
* **Goal**: Create a central, single source of truth control folder for long-term maintenance, debugging, and SIH 2026 judging preparation without modifying working application logic or frozen UI.
* **Implemented**: Created `Awaaz-AI-Project-Control/` containing all 20 standardized, deeply researched technical reference guides.
* **Status**: ✅ **COMPLETED & FULLY AUDITED**

---

### Critical Bugfix: Conversational State Machine & Dynamic Location Isolation
* **Goal**: Fix conversational complaint-lodging bug where responses like "nhi" were appended to description and caused department mismatch; fix automatic defaulting to "Indore, Madhya Pradesh" when location was unprovided.
* **Implemented**:
  - Implemented `ConversationContext` state machine in `awaaz-frontend/app/lib/conversation-machine.ts` and `awaaz-backend/services/conversationService.js`.
  - Negative attachment answers ("nhi", "nahi chahiye", "no attachment") skip attachment without modifying description or triaged department.
  - Positive attachment answers ("haan", "photo hai") transition to attachment upload without appending to description.
  - Location skipping stores `null` in `address` (strictly preventing hardcoded "Indore, Madhya Pradesh" default).
  - User-provided address stored strictly in `address` and never appended to `description`.
  - Removed hardcoded 'Indore, Madhya Pradesh' and 'Ward 1' fallbacks from `complaint-store.tsx` and `warm-profile.tsx`.
  - Added comprehensive test suite `test-conversation-flow.js` (15 tests).
* **Important Files**: `awaaz-frontend/app/lib/conversation-machine.ts`, `awaaz-backend/services/conversationService.js`, `awaaz-frontend/app/components/awaaz/warm-chat.tsx`, `awaaz-frontend/app/lib/complaint-store.tsx`, `awaaz-backend/scripts/test-conversation-flow.js`.
* **Tests**: `awaaz-backend/scripts/test-conversation-flow.js` (**15/15 PASS**).
* **Regression Status**: 214/214 total automated tests passing (199 baseline + 15 new). Zero UI regressions.
