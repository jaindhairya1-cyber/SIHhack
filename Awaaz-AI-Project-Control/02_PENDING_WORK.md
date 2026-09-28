# 📋 Awaaz-AI — Pending Work & Pre-Deployment Action Plan

> **Audited for**: Team NEXORA (SIH 2026)  
> **Repository Target**: Awaaz-AI v5.0  

---

## 🚦 Priority Overview

```text
┌─────────────────────────────────────────────────────────────┐
│ 1. MUST DO            → Mandatory before SIH Live Demo      │
│ 2. SHOULD DO          → High priority for polish & safety   │
│ 3. OPTIONAL           → Enhancements if time permits        │
│ 4. FUTURE / POST-SIH  → Long-term production roadmap        │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔴 1. MUST DO (Mandatory Before SIH Live Demo)

### Item 1.1: Verify & Refresh Google Gemini API Key
* **Task**: Ensure a valid, active Google Gemini API Key is set in `awaaz-backend/.env` with sufficient daily quota.
* **Why Needed**: AI triage (`POST /api/ai/triage`), photo verification (`POST /api/ai/verify-photo`), and strategic recommendations depend on active Gemini API access.
* **Relevant Folder/File**: `awaaz-backend/.env` (`GEMINI_API_KEY=...`)
* **Prerequisites**: Google AI Studio account with Gemini 3.6 Flash / Flash 2.5 API key generated.
* **How to Verify**: Run `node scripts/test-phase10-ai.js` in `awaaz-backend`. Ensure network requests succeed without HTTP 429 quota exhaustion.
* **Risk if Skipped**: Live AI calls during the presentation will drop into rule-based fallback mode. While graceful, it will not showcase real-time multimodal LLM reasoning to judges.

### Item 1.2: Verify Local Storage Upload Folder Exists
* **Task**: Confirm that directory `awaaz-backend/uploads/` exists with proper write permissions.
* **Why Needed**: Multer writes citizen before-photos and Karamchari after-photos to this local directory.
* **Relevant Folder/File**: `awaaz-backend/uploads/` and `awaaz-backend/middleware/uploadMiddleware.js`
* **Prerequisites**: Local filesystem read/write access.
* **How to Verify**: Upload a test photo via `/awaaz/new` or run `node scripts/test-phase11-photo-ai.js`.
* **Risk if Skipped**: Complaint submission with evidence will throw an unhandled `ENOENT` filesystem error.

### Item 1.3: Run Live Demonstration Dry Run
* **Task**: Complete one uninterrupted manual walkthrough through all 5 roles on the actual browser.
* **Why Needed**: Validates session cookies, redirect URLs, modal animations, and user experience timing.
* **Relevant Folder/File**: Browser on `http://localhost:3000` (refer to [16_SIH_DEMO_CHECKLIST.md](file:///c:/Users/HP/OneDrive/Desktop/SIH%202026/Awaaz-AI-Project-Control/16_SIH_DEMO_CHECKLIST.md)).
* **Prerequisites**: MySQL server running, backend running on port 5000, frontend running on port 3000.
* **How to Verify**: Citizen lodges complaint → JE assigns → Karamchari resolves with photo → Senior approves → Citizen rates 5 stars.
* **Risk if Skipped**: Unexpected UI glitch or forgotten demo user password in front of SIH evaluators.

---

## 🟡 2. SHOULD DO (Recommended for High Reliability)

### Item 2.1: Pre-populate Database with Representative Demo Grievances
* **Task**: Ensure the database contains 10–15 diverse, realistic municipal complaints across all 6 departments (Roads, Water, Sanitation, Streetlights, Horticulture, Revenue) with varied statuses.
* **Why Needed**: Makes the Admin and Officer dashboards look rich, active, and realistic during the opening seconds of the presentation.
* **Relevant Folder/File**: `awaaz-backend/scripts/seed.sql` or direct insert via MySQL Workbench.
* **Prerequisites**: Active MySQL `awaaz_ai` database.
* **How to Verify**: Inspect `http://localhost:3000/admin/dashboard` and check chart metrics.
* **Risk if Skipped**: Empty charts and tables give judges the impression of an unproven prototype.

### Item 2.2: Set Up Local Offline Fallback Demonstration Asset
* **Task**: Have pre-loaded sample before-and-after photo pairs saved on the laptop desktop for fast dragging/uploading during the demo.
* **Why Needed**: Prevents fumbling for images during the time-limited SIH hackathon pitch.
* **Relevant Folder/File**: Local desktop folder `SIH-Demo-Assets/` (e.g., `pothole_before.jpg`, `pothole_repaired.jpg`).
* **Prerequisites**: High-quality civic grievance photos.
* **How to Verify**: Drag and drop photos into complaint and resolution forms.
* **Risk if Skipped**: Delay in uploading during live 5-minute presentation.

---

## 🟢 3. OPTIONAL (Polish If Time Permits)

### Item 3.1: Add Automated Database Backup Script
* **Task**: Create a simple PowerShell script `backup-db.ps1` that runs `mysqldump awaaz_ai > backup.sql`.
* **Why Needed**: Safeguards the verified database state against accidental corruption or unwanted manual edits.
* **Relevant Folder/File**: Root directory or `awaaz-backend/scripts/`.
* **Prerequisites**: MySQL Command Line Client in Windows PATH.
* **How to Verify**: Run `.\backup-db.ps1` and inspect the output SQL file.
* **Risk if Skipped**: Low, but manual re-seeding would be required if DB was dropped.

### Item 3.2: Configure Remote Cloud MySQL Database (e.g., Aiven / Railway)
* **Task**: Create a free cloud MySQL instance and test connecting the backend to it via `.env`.
* **Why Needed**: Allows deploying the backend and frontend to public URLs if the team wants judges to test on their own mobile devices.
* **Relevant Folder/File**: `awaaz-backend/.env` (`DB_HOST=...`)
* **Prerequisites**: Cloud provider account.
* **How to Verify**: Run `node test-phase2.js` against cloud DB.
* **Risk if Skipped**: Demo remains restricted to local laptop screen.

---

## 🔵 4. FUTURE / POST-SIH (Long-Term Roadmap)

| Task | Category | Why Needed | Planned Solution |
| :--- | :--- | :--- | :--- |
| **AWS S3 / Cloudinary Storage** | Infrastructure | Local filesystem storage (`/uploads/`) does not scale across multi-server deployments. | Replace local Multer disk storage with S3 presigned URLs. |
| **Production SMS Gateway (Twilio / Gupshup)** | Citizen Access | Local OTP generation displays in response/console for development convenience. | Connect telecom SMS API for real OTP SMS delivery to citizen feature phones. |
| **Interactive Voice Response (IVR)** | Accessibility | Enable illiterate or rural citizens to report grievances by dialing a toll-free number. | Twilio Voice API / Exotel webhook wired to Gemini Audio transcription. |
| **Automated GIS Geo-fencing** | Analytics | Ward-level automatic boundary detection based on latitude/longitude coordinates. | PostGIS extension or Turf.js polygon containment algorithms. |
| **Municipal ERP Integration** | Interoperability | Sync work orders with existing Indian municipal systems (e.g., NIC, PM Gati Shakti). | Secure REST / SOAP webhooks with departmental cryptographic signing. |
