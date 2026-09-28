# ⚠️ Awaaz-AI — Known Technical Limitations & Constraints

> **Audited For**: Team NEXORA (SIH 2026)  
> **Integrity Notice**: These are real technical constraints identified during the repository audit. None are fatal to the prototype, but all are important for maintainers and evaluators to understand.  

---

## 1. Google Gemini API Quota Limits (Free Tier)
* **Limitation**: Free-tier Google AI Studio accounts provide a restricted rate limit of approximately 20 requests per day per project.
* **Impact**: During heavy automated testing or extended live demonstrations, HTTP 429 ("Too Many Requests") errors may be returned by Google's API.
* **Mitigation Already Implemented**: The backend handles this gracefully via `services/geminiService.js`, falling back to keyword-based rule triage (`triageWithRules`) and recording `is_fallback: true` in `ai_audit_trail`.
* **Permanent Fix**: Upgrade to a Google Cloud paid billing account for production.

---

## 2. Local Filesystem Image Upload Storage
* **Limitation**: Multer is currently configured to write uploaded citizen evidence and field resolution photos to local disk storage at `awaaz-backend/uploads/`.
* **Impact**: On serverless cloud hosting environments (such as Render Free Tier, Vercel Serverless Functions, or Heroku), the local filesystem is ephemeral; uploaded images are discarded when the container restarts.
* **Production Recommendation**: Integrate AWS S3 or Cloudinary SDK in `middleware/uploadMiddleware.js` for persistent cloud hosting.

---

## 3. Development OTP Delivery Mode
* **Limitation**: To allow offline local development without incurring telecom SMS charges, the mobile OTP generation system writes codes directly to the local MySQL `otp_codes` table and displays them in development test responses.
* **Impact**: Real SMS text messages are not dispatched to physical citizen feature phones in local development.
* **Production Recommendation**: Connect an Indian SMS gateway (Twilio, Gupshup, or Fast2SMS) in `controllers/authController.js`.

---

## 4. Single-Instance In-Memory Concurrency
* **Limitation**: The backend runs as a single Express process using a local connection pool (max 10 connections).
* **Impact**: Not yet configured for multi-core clustering or load-balanced horizontal scaling across multiple container pods.
* **Production Recommendation**: Use PM2 process clustering or Kubernetes pod replicas backed by Redis for centralized session state.

---

## 5. Gemini Model Deprecation Cycle
* **Limitation**: Google AI Studio models evolve rapidly (e.g. `gemini-1.5-flash`, `gemini-2.0-flash`, `gemini-3.6-flash`).
* **Impact**: Model endpoint names may become deprecated or superseded over a 6–12 month horizon.
* **Maintenance Rule**: Always verify model availability against official Google Gen AI documentation before production deployment and calibrate `MODEL_NAME` in `services/geminiService.js`.
