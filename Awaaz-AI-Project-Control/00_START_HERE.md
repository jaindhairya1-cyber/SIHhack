# 🚀 Awaaz-AI — START HERE (Master Project Overview & Control Map)

> **Team**: NEXORA  
> **Project**: Awaaz-AI (AI-Driven Citizen Grievance Redressal & Field Verification System)  
> **Target Event**: Smart India Hackathon (SIH 2026)  
> **Current Version**: v5.0-Production-Ready Architecture  
> **Documentation Version**: 1.0 (Audited & Verified)  

---

## 📌 1. What is Awaaz-AI?
**Awaaz-AI** is an end-to-end, AI-powered citizen grievance redressal and field verification platform built specifically for Indian municipal corporations and government utility departments. 

Citizens lodge civic grievances (e.g., overflowing garbage, pothole repairs, water leakages, streetlight failures) in multiple languages or via voice. The platform automatically:
1. **Triages & Categorizes** the issue using Multimodal AI (Google Gemini).
2. **Assigns Priority and SLA** (Urgent, High, Medium, Low) based on public safety risk.
3. **Detects Duplicates** within geographical and textual similarity windows to prevent redundant municipal work orders.
4. **Dispatches Workflows** through a strict 5-tier role hierarchy: Citizen → Junior Engineer (JE) → Field Worker (Karamchari) → Senior Officer → Municipal Administrator.
5. **Enforces Multimodal Verification**: Requires geotagged before-and-after photographic evidence verified by AI before any complaint can be marked resolved.
6. **Closes the Loop with Citizen Feedback**: Automatic citizen satisfaction tracking with re-escalation if feedback is negative.

---

## 🎯 2. What Problem Does It Solve?
Traditional municipal grievance portals suffer from:
* **Manual Triage Delays**: Weeks wasted manually reading tickets and figuring out which department handles them.
* **Duplicate Fatigue**: Multiple citizens reporting the same pothole, creating redundant field visits.
* **Fake Resolutions**: Contractors/field workers claiming jobs are done without physical proof.
* **Lack of Accountability**: Citizens have zero visibility into who is currently holding the ticket.
* **Weak Escalations**: If a citizen is dissatisfied, complaints remain buried in closed lists.

**Awaaz-AI solves all of these** using automated AI categorization, cryptographic audit trails, strict role-based state machines, and photographic resolution checks.

---

## 💻 3. Technology Stack Summary

| Layer | Technologies Used | Key Libraries / Frameworks |
| :--- | :--- | :--- |
| **Frontend** | Next.js 16.3.4 (App Router), React 19.2.8, TypeScript | Tailwind CSS v4.3.3, Lucide React, HTML5 Audio API |
| **Backend** | Node.js (v20+), Express.js (v4.21) | `mysql2/promise`, `jsonwebtoken`, `bcryptjs`, `multer`, `@google/genai` |
| **Database** | MySQL 8.0+ | Strict Relational Schema (16 tables), Foreign Keys, ACID transactions |
| **AI Engine** | Google Gemini (SDK `@google/genai`) | Model: `gemini-3.6-flash`, Rule-based resilient fallback |
| **Authentication** | Dual: Hybrid Mobile OTP + Password | JWT (JSON Web Tokens), `httpOnly` cookies + Bearer auth |

---

## 📂 4. Project Directory Blueprint

```text
SIH 2026/
├── Awaaz-AI-Project-Control/    <-- [YOU ARE HERE] Single source of truth documentation
├── awaaz-frontend/             <-- Next.js 16 citizen & administrative web application
│   ├── app/                    <-- App Router routes (login, complaints, admin, officer, etc.)
│   ├── components/             <-- Reusable UI components & modals
│   ├── lib/                    <-- API helpers, state stores, utilities
│   ├── middleware.ts           <-- Edge-level route protection
│   └── package.json
├── awaaz-backend/              <-- Node.js Express authoritative REST API server
│   ├── config/                 <-- Database pool & environment configuration
│   ├── controllers/            <-- Route handler logic (auth, complaints, admin, officer, etc.)
│   ├── middleware/             <-- Auth token verification, role guards, multer upload
│   ├── routes/                 <-- REST endpoints definition
│   ├── services/               <-- Gemini AI, Duplicate detection, Lifecycle state engine
│   ├── scripts/                <-- Database migrations, seed scripts, diagnostic tools
│   ├── uploads/                <-- Local multi-part form evidence storage
│   └── server.js               <-- Express server entry point (Port 5000)
└── package.json
```

---

## 🔄 5. How Frontend Communicates with Backend
1. **Network Boundary**: Frontend runs on `http://localhost:3000`; Backend REST API runs on `http://localhost:5000`.
2. **API Proxy / Direct Fetch**: Frontend makes fetch requests to `http://localhost:5000/api/*`.
3. **Authentication Token Flow**:
   - On successful login (`/api/auth/login` or `/api/auth/verify-otp`), backend issues a signed JWT containing `{ id, phone, role, name, department_id }`.
   - Frontend stores the JWT in `localStorage` (`awaaz_token`) and user metadata in `awaaz_user`.
   - Subsequent authenticated requests include the header: `Authorization: Bearer <token>`.
4. **Authoritative Authorization**: Frontend displays role-tailored dashboards based on user state, but **the backend is 100% authoritative**. No citizen can approve a ticket; no JE can override administrative settings.

---

## 📊 6. Current Project & Verification Status

### Build & Code Quality:
* ✅ **Frontend TypeScript**: `npx tsc --noEmit` compiles with **0 errors**.
* ✅ **Frontend Production Build**: `npm run build` compiles **9/9 routes cleanly** with Turbopack.
* ✅ **Backend Syntax & Health**: Verified syntax; `GET /api/health` returns `200 OK`.

### Automated Test Suites:
* 🧪 **Baseline Regression (Phase 2 Auth)**: 48/48 PASS
* 🧪 **Complaint Engine & Roles (Phases 3–5)**: 40/40 PASS
* 🧪 **Officer Workflows & State Machine (Phases 6–9)**: 29/29 PASS
* 🧪 **Gemini AI Triage & Fallback (Phase 10)**: 28/28 PASS
* 🧪 **Photographic AI Verification (Phase 11)**: 16/16 PASS
* 🧪 **Security, RBAC & End-to-End (Phase 12)**: 38/38 PASS
* 🏆 **Automated Test Total**: **199 distinct automated tests PASSING (0 FAILED)**.  
*(Note: A prior turn's arithmetic report of "227" was an accidental double-count of overlapping sub-suites; all 199 unique test cases are fully verified and passing in code).*

---

## 📖 7. Recommended Reading Order for Beginners

If you are new to the project, read the documentation files in this exact sequence:

1. **[00_START_HERE.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/00_START_HERE.md)**: *(Current File)* Understand the whole picture.
2. **[01_PROJECT_STATUS.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/01_PROJECT_STATUS.md)**: See what is 100% completed vs what needs manual checks.
3. **[03_PROJECT_STRUCTURE.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/03_PROJECT_STRUCTURE.md)**: Explore the files and directories without getting lost.
4. **[06_DATABASE_REFERENCE.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/06_DATABASE_REFERENCE.md)**: Master the 16 tables, 12 complaint statuses, and 5 roles.
5. **[08_BACKEND_REFERENCE.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/08_BACKEND_REFERENCE.md)**: Learn how complaints move through the backend lifecycle.
6. **[05_API_REFERENCE.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/05_API_REFERENCE.md)**: Reference all 27+ REST endpoints and payload structures.
7. **[07_FRONTEND_REFERENCE.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/07_FRONTEND_REFERENCE.md)**: Understand Next.js App Router and the **FROZEN UI** design rules.
8. **[09_AI_GEMINI_REFERENCE.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/09_AI_GEMINI_REFERENCE.md)**: Understand Gemini triage, vision verification, and fallback logic.
9. **[12_ENVIRONMENT_SETUP.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/12_ENVIRONMENT_SETUP.md)** & **[13_RUN_AND_DEBUG.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/13_RUN_AND_DEBUG.md)**: Run it on your local machine cleanly.
10. **[16_SIH_DEMO_CHECKLIST.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/16_SIH_DEMO_CHECKLIST.md)**: Exact demo script for SIH judges.

---

## 🗺️ 8. "IF I WANT TO UPDATE SOMETHING, WHERE SHOULD I GO?"

Use this master routing table whenever you need to locate code for a specific feature:

| Feature / Goal | File / Folder to Open | What to Change | What NOT to Break | How to Test |
| :--- | :--- | :--- | :--- | :--- |
| **Login & OTP Logic** | `awaaz-backend/controllers/authController.js`<br>`awaaz-backend/routes/authRoutes.js` | OTP generation, token expiry, hashing | Password bcrypt hash format, JWT secret validation | Run `node scripts/test-phase2.js` |
| **Frontend Auth Pages** | `awaaz-frontend/app/login/page.tsx`<br>`awaaz-frontend/lib/api.ts` | Form inputs, state handling, redirect paths | CSS classes, colors, token storage keys (`awaaz_token`) | Login in browser, verify token in `localStorage` |
| **Citizen Complaint Form** | `awaaz-frontend/app/awaaz/new/page.tsx`<br>`awaaz-frontend/app/complaint/page.tsx` | Form fields, audio recording integration | Multimodal file upload contract (`multipart/form-data`) | Submit complaint via UI, check DB `complaints` table |
| **Complaint Status Machine** | `awaaz-backend/services/lifecycleService.js` | Valid status transitions, allowed roles per status | 12 strict status enum values; do not bypass state checks | Run `node scripts/test-phases-3-4-5.js` |
| **Tracking Page** | `awaaz-frontend/app/awaaz/tracking/page.tsx` | Timeline visual step rendering, feedback popup | Stepper logic, complaint ID search query | Open `/awaaz/tracking` and enter valid Complaint ID |
| **JE Officer Dashboard** | `awaaz-frontend/app/officer/dashboard/page.tsx`<br>`awaaz-backend/controllers/officerController.js` | Table columns, Karamchari assignment modal | Assignment validation, status transition to `assigned-field` | Run `node scripts/test-batch1-integration.js` |
| **Karamchari Field Work** | `awaaz-backend/controllers/officerController.js`<br>`awaaz-backend/middleware/uploadMiddleware.js` | Work order status change, after-photo upload | Evidence insertion in `complaint_evidence` | Karamchari resolves ticket with photo upload |
| **Senior Review Workflow** | `awaaz-backend/controllers/officerController.js` | Senior approval/rejection endpoints | Role guard `requireRole(['senior', 'admin'])` | Senior approves completed ticket |
| **Admin Controls** | `awaaz-frontend/app/admin/dashboard/page.tsx`<br>`awaaz-backend/controllers/adminController.js` | System metrics, user role edits, override modal | Emergency status override audit logging | Run `node scripts/test-phase12-security-e2e.js` |
| **AI Gemini Triage** | `awaaz-backend/services/geminiService.js` | Prompt templates, department keyword mapping | Fallback rule parser (`triageWithRules`) | Run `node scripts/test-phase10-ai.js` |
| **Photo Verification AI** | `awaaz-backend/services/geminiService.js` | Vision comparison prompt, confidence thresholds | Multimodal base64 format, DB table `photo_verifications` | Run `node scripts/test-phase11-photo-ai.js` |
| **Duplicate Detection** | `awaaz-backend/services/duplicateService.js` | Jaccard similarity threshold, location radius | Geo distance formula, table `duplicate_detections` | Submit identical complaint text |
| **Database Schema** | `awaaz-backend/scripts/migrate-v5.sql`<br>`awaaz-backend/config/db.js` | Table definitions, foreign keys, indexes | Existing data rows, column types in active queries | Run queries via MySQL Workbench / CLI |
| **Backend Port & Env** | `awaaz-backend/.env` | `PORT`, `DB_USER`, `GEMINI_API_KEY` | Do NOT commit secrets to Git; keep `.env.example` in sync | Restart server: `npm run dev` |
| **Frontend API Target** | `awaaz-frontend/.env.local` | `NEXT_PUBLIC_API_URL` | Match backend port (`http://localhost:5000/api`) | Run `npm run build` to verify |

---

## 🔒 9. Golden Rule: "DO NOT REDESIGN"
The frontend visual design of Awaaz-AI is **FROZEN**.  
* Do not alter the color scheme, component styling, typography, spacing, or page structure.
* Team NEXORA has finalized the visual presentation for SIH 2026.
* Any future modifications must focus strictly on **backend business logic, data correctness, and reliable integration**.
