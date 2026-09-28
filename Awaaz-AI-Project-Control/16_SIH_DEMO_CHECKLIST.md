# 🏆 Awaaz-AI — SIH 2026 Live Demonstration Script & Judging Checklist

> **Team**: NEXORA  
> **Target Audience**: SIH Evaluators & Technical Jury  
> **Demo Duration**: 5 to 7 Minutes  
> **Strategy**: Showcase the complete citizen-to-field-to-closure loop across all 5 roles.  

---

## 🎬 Master Live Demo Flow (Step-by-Step)

```text
[Citizen lodges with AI Triage] 
         │
         ▼
[JE delegates to Karamchari]
         │
         ▼
[Karamchari uploads proof & resolves]
         │
         ▼
[AI Vision compares Before/After]
         │
         ▼
[Senior Officer approves]
         │
         ▼
[Citizen gives 5-Star Feedback & closes]
         │
         ▼
[Admin inspects analytics & audit trail]
```

---

### Step 1: Citizen Login & Intake
* **Actor**: Citizen (e.g., Ramesh Kumar)
* **Screen**: `/login` $\rightarrow$ `/awaaz/new`
* **Action**: Citizen logs in via mobile phone OTP (`9876543210`), navigates to "Lodge Grievance", enters title: *"Huge open pothole causing traffic jam near Civil Hospital"*, records voice audio, and uploads an initial picture.
* **Backend API**: `POST /api/complaints`
* **Database Effect**: Record inserted into `complaints` with status `received`, before-image stored in `complaint_evidence`.
* **AI Effect**: Gemini automatically triages: predicts Department = *"Roads & Traffic"*, Priority = *"high"*, and calculates severity score.

---

### Step 2: Public Real-Time Tracking
* **Actor**: Citizen
* **Screen**: `/awaaz/tracking`
* **Action**: Citizen inputs the generated Complaint ID (e.g., `#105`).
* **Expected Result**: Visual timeline renders showing Stage 1 (Received) marked green, SLA deadline countdown, and assigned department.
* **Backend API**: `GET /api/complaints/track/:id`

---

### Step 3: Junior Engineer (JE) Work Order Dispatch
* **Actor**: Junior Engineer (`je_roads`)
* **Screen**: `/officer/dashboard`
* **Action**: JE logs in, views the incoming grievance inbox for the Roads Department, clicks on the pothole ticket, selects field Karamchari (e.g., Suresh Worker), and clicks "Assign Field Work".
* **Backend API**: `POST /api/officer/complaints/:id/assign`
* **Database Effect**: `complaint_assignments` record created; status advances to `assigned-field` in `complaint_status_history`.

---

### Step 4: Karamchari (Field Worker) Execution & Proof Upload
* **Actor**: Field Karamchari (`suresh_field`)
* **Screen**: `/officer/dashboard` (Field View)
* **Action**: Karamchari inspects his assigned work order, marks status as `in-progress`, completes physical tarmac repair, and clicks "Upload Resolution Proof" with the repaired road photograph.
* **Backend API**: `POST /api/officer/complaints/:id/resolve`
* **Database Effect**: Status moves to `resolved-pending-review`, photo saved to `complaint_evidence` with stage `resolution`.

---

### Step 5: Multimodal AI Photo Verification
* **Actor**: System AI Engine
* **Screen**: `/officer/dashboard` (Verification Modal)
* **Action**: System compares Before and After images via Google Gemini Vision.
* **Backend API**: `POST /api/ai/verify-photo`
* **AI Effect**: Gemini analyzes the patch, returns `{ "is_verified": true, "match_score": 88, "notes": "Road surface repaired with fresh asphalt." }`. Results committed to `photo_verifications`.

---

### Step 6: Senior Officer Review & Approval
* **Actor**: Senior Officer (`senior_executive`)
* **Screen**: `/officer/dashboard` (Review Queue)
* **Action**: Senior Officer reviews the AI confidence score and inspection report, clicks "Approve Resolution".
* **Backend API**: `POST /api/officer/complaints/:id/approve`
* **Database Effect**: Status transitions to `completed`; automated notification dispatched to Citizen.

---

### Step 7: Citizen Satisfaction Rating & Closure
* **Actor**: Citizen
* **Screen**: `/awaaz/tracking`
* **Action**: Citizen reloads tracking page, sees "Work Completed", rates the resolution 5 Stars with comments *"Quick and smooth repair, thank you!"*.
* **Backend API**: `POST /api/complaints/:id/feedback`
* **Database Effect**: Status advances to `closed` in `complaint_status_history`. (Note: If citizen rated 1–2 stars, status would transition to `not-satisfied` and trigger automated re-escalation).

---

### Step 8: Municipal Command Analytics & Audit Inspection
* **Actor**: Administrator (`admin`)
* **Screen**: `/admin/dashboard`
* **Action**: Administrator showcases the live analytical graphs, department resolution times, duplicate prevention metrics, and the tamper-evident LLM execution logs (`ai_audit_trail`).

---

## 🚨 WHAT TO DO IF GEMINI IS DOWN DURING DEMO

If Google Gemini experiences API downtime, rate limits (HTTP 429), or network dropouts during judging:

> [!TIP]
> **Do not panic! The system is architected for zero-crash resilience.**

1. **Rule-Based Triage Activates Automatically**:
   - The backend catches the Gemini network error.
   - It seamlessly triggers `triageWithRules()`.
   - The complaint is still categorized correctly (e.g. "pothole" maps to "Roads & Traffic"), priority is assigned, and the workflow continues uninterrupted.
2. **What to Say to the Judges**:
   > *"Notice how Awaaz-AI maintains municipal operational continuity. When external cloud AI services experience rate limits or network drops, our defensive fallback engine seamlessly assumes control, classifying grievances deterministically without crashing or stalling municipal operations."*
   *(This demonstrates enterprise-grade resilience, which hackathon judges value highly!)*
