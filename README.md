# Awaaz-AI (आवाज़-AI) — Smart Civic Grievance Redressal System
**Team NEXORA | Smart India Hackathon (SIH 2026)**

Awaaz-AI is an end-to-end AI-powered municipal grievance registration, triage, workflow lifecycle, and tracking platform designed for Indian urban local bodies (starting with Indore Municipal Corporation). It combines a high-accessibility citizen interface with an operational officer console and administrative dashboard.

---

## 🏛️ System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Awaaz-AI Frontend                        │
│   Next.js 16 (App Router) • React 19 • Tailwind CSS v4     │
│       Citizen Portal  •  Officer & Admin Console            │
└──────────────────────────────┬──────────────────────────────┘
                               │ REST / JSON (JWT Bearer)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                     Awaaz-AI Backend                        │
│    Node.js • Express 5 • Multer • JWT • Bcrypt Auth Guard   │
│         Port: 5000 (Local) / Custom Reverse Proxy           │
└──────────────┬──────────────────────────────┬───────────────┘
               │                              │
               ▼                              ▼
┌─────────────────────────────┐┌──────────────────────────────┐
│       MySQL 8.x (v5)        ││   Google Gemini 3.6 Flash    │
│  16 Tables: Users, Roles,   ││  Multimodal Complaint Triage │
│  Complaints, Status History,││  Photo Evidence Verification │
│  Evidence, AI Audit & Dups  ││  Deterministic Duplicates    │
└─────────────────────────────┘└──────────────────────────────┘
```

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js**: v18+ (tested on Node.js v24)
- **MySQL**: 8.0+
- **Google Gemini API Key**: (free-tier or standard)

### 1. Database Setup
```bash
# Log in to MySQL and create database
mysql -u root -p
CREATE DATABASE awaaz_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
EXIT;

# Apply migration schema v5
mysql -u root -p awaaz_ai < awaaz-backend/scripts/migrate-v5.sql
```

### 2. Backend Setup
```bash
cd awaaz-backend
npm install

# Copy example environment file
cp .env.example .env
# Edit .env with your local MySQL credentials and GEMINI_API_KEY
```

**Environment Variables (`awaaz-backend/.env`):**
```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=awaaz_ai
JWT_SECRET=sih2026_awaaz_ai_jwt_secret_dev_key_very_secure_indore_32char
GEMINI_API_KEY=your_gemini_api_key_here
```

Start the backend server:
```bash
node server.js
# Output: Awaaz-AI Backend running on http://localhost:5000
```

### 3. Frontend Setup
```bash
cd awaaz-frontend
npm install

# Verify backend URL in environment
# NEXT_PUBLIC_API_URL=http://localhost:5000 (default fallback)

npm run dev
# Open http://localhost:3000 in browser
```

---

## 👥 Demo Login Credentials & Roles

| Role | Interface | Login Method | Identifier | Password / OTP |
| :--- | :--- | :--- | :--- | :--- |
| **Citizen** | Citizen Portal (`/login` → `/`) | Mobile OTP | `9876543210` | Dev OTP: `123456` |
| **Admin** | Officer Console (`/admin`) | Email & Password | `admin@awaaz.indore.gov.in` | `Admin@12345` |
| **Senior Officer** | Officer Console (`/admin`) | Email & Password | `senior.pwd@awaaz.indore.gov.in` | `Officer@12345` |
| **Junior Engineer (JE)** | Officer Console (`/admin`) | Email & Password | `je.zone1@awaaz.indore.gov.in` | `Officer@12345` |
| **Karamchari (Field)** | Officer Console (`/admin`) | Email & Password | `karamchari.zone1@awaaz.indore.gov.in` | `Officer@12345` |

> **Development OTP Note:** In non-production development mode, any 10-digit mobile number accepts the simulated development OTP `123456` while printing the OTP to the console for easy verification.

---

## 🔄 Complaint 12-Stage Lifecycle

1. `received` — Complaint submitted by citizen
2. `under-review` — Triage by Senior Officer
3. `assigned-je` — Assigned to Junior Engineer
4. `assigned-field` — Assigned to Field Karamchari
5. `inspection` — On-site inspection underway
6. `photo-uploaded` — Field evidence collected
7. `senior-review` — Final verification by Senior Officer
8. `completed` — Field work finished
9. `feedback-pending` — Citizen feedback requested
10. `not-satisfied` — Citizen rated 1–2 stars; re-routed to review
11. `closed` — Concluded (Citizen rated 3–5 stars or admin sign-off)
12. `escalated` — SLA breached or operational delay

*Administrative Emergency Override:* Admins can transition grievances directly when accompanied by a mandatory operational reason. Every override is immutably logged in `ai_audit_trail` and `complaint_status_history`.

---

## 🤖 AI Features & Graceful Fallback

### 1. Complaint Triage (`gemini-3.6-flash`)
- Extracts summary, category, responsible department, and priority (LOW, MEDIUM, HIGH, CRITICAL).
- Operates asynchronously (non-blocking) during complaint creation so core civic submission is never delayed.

### 2. Photo Evidence Verification
- Multimodal image inspection evaluating whether the uploaded image depicts the reported civic defect or clean state.
- Stores status (`VERIFIED_CLEAN`, `VERIFIED_DEFECT_PERSISTS`, `INCONCLUSIVE`, `AI_UNAVAILABLE`) in `photo_verifications`.

### 3. Deterministic Duplicate Detection
- Rule-based lexical matching using Jaccard token similarity across active grievances in the same department and ward.
- Prevents redundant work orders without inventing fake AI similarity scores.

### 4. Non-Blocking AI Resilience
If the Gemini API is rate-limited, times out, or the API key is missing:
- Grievance creation and status transitions proceed normally (100% core lifecycle uptime).
- Safe technical reason is logged to `ai_audit_trail`.
- No fake or hallucinated scores are shown.

---

## 🧪 Comprehensive Test Suite

Run the full automated test suite from the `awaaz-backend` directory:

```bash
cd awaaz-backend

# 1. Phase 2: Authentication Security Suite (48 tests)
node scripts/test-phase2.js

# 2. Phase 3–5: Lifecycle, Assignment & Evidence Suite (40 tests)
node scripts/test-phases-3-4-5.js

# 3. Batch 1: Frontend/Integration Regression Suite (29 tests)
node scripts/test-batch1-integration.js

# 4. Phase 10: Gemini AI Triage & Duplicate Suite (29 tests)
node scripts/test-phase10-ai.js

# 5. Phase 11: Multimodal Photo AI Verification Suite (16 tests)
node scripts/test-phase11-photo-ai.js

# 6. Phase 12: Security & E2E Attack Matrix Suite (38 tests)
node scripts/test-phase12-security-e2e.js
```

---

## 🔒 Security & Privacy Features

- **No Secret Leakage**: `GEMINI_API_KEY`, database credentials, and JWT secrets exist only in backend environment variables.
- **Role Isolation**: Citizen access is strictly constrained to their own complaints. Officers cannot view or assign outside their department/ward.
- **SQL Injection Defense**: 100% of database queries use parameterized SQL bindings (`?`).
- **File Protections**: Strict MIME validation (JPEG, PNG, WebP), 5MB size limit, and randomized filenames to prevent directory traversal.
- **Health Check**: Safe health endpoint at `GET /api/health` without exposing internal paths or credentials.
