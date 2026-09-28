# 🔧 Awaaz-AI — Run, Inspect & Debugging Manual

> **Scope**: Diagnostic procedures, system checks, and error solutions for Windows / Local Dev.  
> **Team**: NEXORA (SIH 2026)  

---

## 🔍 System Verification Checklist

Before reporting bugs, run these quick status checks:

```powershell
# 1. Check MySQL Service
Get-Service -Name "MySQL*"

# 2. Check Backend Health
curl http://localhost:5000/api/health

# 3. Check Frontend Compilation
cd awaaz-frontend; npx tsc --noEmit
```

---

## 🚑 Troubleshooting Common Issues

### 1. Port 5000 Already in Use
* **Symptom**: `Error: listen EADDRINUSE: address already in use :::5000`
* **Cause**: A previous Node.js server process was left running in the background.
* **Check**: In PowerShell, run: `Get-NetTCPConnection -LocalPort 5000`
* **Fix**: Kill the orphaned process by PID:
  ```powershell
  Stop-Process -Id (Get-NetTCPConnection -LocalPort 5000).OwningProcess -Force
  ```
* **Verify**: Run `npm run dev` in `awaaz-backend`.

---

### 2. MySQL Connection Failure (`ECONNREFUSED`)
* **Symptom**: `Error: connect ECONNREFUSED 127.0.0.1:3306`
* **Cause**: MySQL Windows service is stopped or port is misconfigured.
* **Check**: Open Windows Services (`services.msc`) and search for `MySQL80`.
* **Fix**: Start the service via PowerShell:
  ```powershell
  Start-Service -Name MySQL80
  ```
  Check that `DB_PASSWORD` in `awaaz-backend/.env` matches your root MySQL password.
* **Verify**: Run `node -e "require('./config/db').query('SELECT 1').then(() => console.log('OK'))"` in `awaaz-backend`.

---

### 3. Google Gemini Quota Exhaustion (`HTTP 429 Too Many Requests`)
* **Symptom**: AI triage returns fallback department instead of LLM reasoning, or log says `Quota exceeded`.
* **Cause**: Google Gemini free-tier project reached its daily rate limit (20 requests/day).
* **Check**: Review `ai_audit_trail` table in MySQL (`SELECT * FROM ai_audit_trail WHERE is_fallback = 1`).
* **Fix**:
  1. Generate a fresh API key in Google AI Studio using a new project or account.
  2. Update `GEMINI_API_KEY` in `awaaz-backend/.env`.
  3. Restart the backend server.
* **Verify**: Run `node scripts/test-phase10-ai.js`.

---

### 4. Multer File Upload Failure (`ENOENT: no such file or directory`)
* **Symptom**: `POST /api/complaints` crashes when attaching an evidence image.
* **Cause**: The `awaaz-backend/uploads/` directory does not exist on disk.
* **Check**: Run `Test-Path "awaaz-backend/uploads"` in PowerShell.
* **Fix**: Create the directory manually:
  ```powershell
  mkdir "awaaz-backend/uploads"
  ```
* **Verify**: Upload a photo through the citizen complaint form at `/awaaz/new`.

---

### 5. Frontend API Connection Failure (CORS / Network Error)
* **Symptom**: Browser console shows `Access to fetch at 'http://localhost:5000' from origin 'http://localhost:3000' has been blocked by CORS policy`.
* **Cause**: Backend CORS origin does not match frontend port, or backend is not running.
* **Check**: Ensure `app.use(cors())` is present in `server.js` and backend terminal is active on port 5000.
* **Fix**: Ensure `NEXT_PUBLIC_API_URL=http://localhost:5000/api` in `awaaz-frontend/.env.local`.
* **Verify**: Reload `http://localhost:3000` and check network tab in Chrome DevTools.

---

### 6. Invalid or Expired JWT Token (`401 Unauthorized`)
* **Symptom**: Submitting complaints or opening officer dashboard redirects back to `/login`.
* **Cause**: Token expired (> 24 hours) or `JWT_SECRET` was modified in `.env`.
* **Check**: In browser DevTools, inspect `localStorage.getItem('awaaz_token')`.
* **Fix**: Log out via profile menu, then log in again with phone/password to obtain a fresh token.
* **Verify**: Network requests show `200 OK` on `/api/complaints` and `/api/officer/complaints`.

---

### 7. Next.js Build Failure (`npx next build`)
* **Symptom**: Turbopack build errors during `npm run build`.
* **Cause**: TypeScript type mismatch or missing property on complaint interface.
* **Check**: Run `npx tsc --noEmit` in `awaaz-frontend` to locate line numbers.
* **Fix**: Add optional chaining (`?.`) or safe null checks in relevant page file.
* **Verify**: Run `npm run build`; ensure 0 errors and all routes compiled.
