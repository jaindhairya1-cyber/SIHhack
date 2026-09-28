# 🤖 Awaaz-AI — Google Gemini AI Integration & Verification Reference

> **Integration Library**: `@google/genai` (Google Gen AI Official SDK)  
> **Service Implementation**: `awaaz-backend/services/geminiService.js`  
> **Currently Configured Model**: `gemini-3.6-flash`  
> **Availability Notice**: *Model availability should be verified against current official Google Gemini documentation before production/demo deployment.*  

---

## 🔒 Security & Secret Protection Notice
* Never commit or log API keys to version control.
* The Google Gemini API key is configured exclusively via the environment variable `GEMINI_API_KEY` inside `awaaz-backend/.env`.
* If `GEMINI_API_KEY` is missing or empty, the application initiates automatic graceful fallback without halting the server or crashing user requests.

---

## 🎯 AI Features Overview

```text
┌─────────────────────────────────────────────────────────────┐
│ 1. AI Grievance Triage        → Auto-categorize, SLA, Priority
│ 2. Multimodal Photo Verify    → Before/After vision comparison
│ 3. Strategic Recommendations  → Municipal action & budget items
│ 4. Deterministic Duplicate Engine → Text & GPS similarity   
│ 5. Cryptographic Audit Trail  → Complete model execution log
└─────────────────────────────────────────────────────────────┘
```

---

## 1. Automated Grievance Triage

### Mechanism
When a citizen lodges a complaint (or via `POST /api/ai/triage`), the system sends the title, description, and category to the Gemini model with a structured JSON prompt:
```text
Task: Classify this Indian civic grievance.
Return JSON with:
{
  "department": "string",
  "priority": "low" | "medium" | "high" | "urgent",
  "severity_score": number (1-10),
  "confidence": number (0-1),
  "summary": "one-line executive summary"
}
```

### Result Persistence
* Saved to table `ai_analysis` linked via `complaint_id`.
* The predicted priority and department update the `complaints` record, automating the municipal triage desk.

---

## 2. Multimodal Photo AI Verification

### Mechanism
When a field Karamchari uploads an "after-resolution" photograph:
1. `geminiService.verifyResolutionPhoto(complaintId, beforeImagePath, afterImagePath)` loads both images.
2. Converts binary image files into Base64 data parts.
3. Sends multimodal prompt:
   ```text
   Compare Image A (reported civic grievance) with Image B (field resolution proof).
   Assess if the reported issue (e.g. pothole, garbage, broken light) was legitimately fixed.
   Return JSON: { "is_verified": boolean, "confidence_score": 0.0-1.0, "match_score": 0-100, "ai_feedback": string }
   ```
4. Stores verification outcome in table `photo_verifications`.
5. High-confidence repairs can be flagged for automated closure; suspicious or mismatched repairs are flagged for Senior Officer manual inspection.

---

## 3. Duplicate Grievance Detection

### Algorithmic Architecture (`services/duplicateService.js`)
Instead of making costly LLM calls for every database record, Awaaz-AI uses a high-performance deterministic engine:
1. **Spatial Proximity**: Computes Haversine great-circle distance between coordinates. Complaints further than 500 meters (0.5 km) apart are not flagged.
2. **Textual Token Similarity**: Cleans punctuation, removes standard Hindi/English stop words, and computes Jaccard word-set intersection.
3. **Threshold**: If similarity score $\ge 0.40$ within 500m, it flags the ticket as a duplicate and links records in `duplicate_detections`.

---

## 4. Resilience & Fallback Engine

> [!IMPORTANT]
> External AI APIs are susceptible to network outages, DNS errors, or free-tier quota limits (HTTP 429 Too Many Requests). A civic grievance platform can **never** fail to accept a citizen complaint because an AI service is down.

### Fallback Architecture:
1. Every Gemini call is wrapped in defensive `try/catch` blocks.
2. If Gemini fails or times out:
   - The engine logs `is_fallback: true` in `ai_audit_trail`.
   - Invocations seamlessly fall back to `triageWithRules()`:
     - Keywords like *"pothole"*, *"road"*, *"crater"* $\rightarrow$ **Roads & Traffic**
     - Keywords like *"pipe"*, *"leakage"*, *"drain"* $\rightarrow$ **Water Supply**
     - Keywords like *"garbage"*, *"waste"*, *"dump"* $\rightarrow$ **Sanitation**
     - Keywords like *"urgent"*, *"danger"*, *"accident"* $\rightarrow$ Priority **urgent**
   - The complaint is successfully saved, assigned, and processed without disruption.

---

## 🧪 How to Test AI Components

To test without interfering with the live database:

1. **Test Triage & Fallback**:
   ```bash
   cd awaaz-backend
   node scripts/test-phase10-ai.js
   ```
   *Expected Output*: 28/28 tests passing (verifies prompt parsing, confidence scores, duplicate detection, and rule fallback).

2. **Test Photo Verification**:
   ```bash
   cd awaaz-backend
   node scripts/test-phase11-photo-ai.js
   ```
   *Expected Output*: 16/16 tests passing (verifies image reading, multimodal parsing, audit logging).
