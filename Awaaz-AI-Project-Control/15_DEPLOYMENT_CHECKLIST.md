# 🚀 Awaaz-AI — Cloud Deployment Checklist & Production Roadmap

> **Target Cloud Stack**: Vercel (Frontend) + Render / Railway (Backend) + Aiven / AWS RDS (MySQL)  
> **Team**: NEXORA (SIH 2026)  

---

## 🚦 Deployment Readiness Classification

```text
┌─────────────────────────────────────────────────────────────┐
│ 🟢 CAN DEPLOY NOW            → Fully verified & coded       │
│ 🟡 MUST VERIFY BEFORE PROD   → External cloud prerequisites │
└─────────────────────────────────────────────────────────────┘
```

---

## 🟢 1. Can Deploy Now (Fully Implemented & Verified in Repository)

* [x] **Frontend Turbopack Build**: Clean compilation of all 9 App Router pages (`npm run build` exits 0).
* [x] **Frontend TypeScript Verification**: 0 compilation or lint errors via `npx tsc --noEmit`.
* [x] **Backend Health Check Endpoint**: `/api/health` responds with system uptime and database ping.
* [x] **Configurable API Endpoints**: Frontend uses `NEXT_PUBLIC_API_URL` environment variable for seamless cloud redirection.
* [x] **CORS Middleware**: Backend supports dynamic origins through standard CORS configuration.
* [x] **Authoritative v5 Schema**: Standalone migration script `scripts/migrate-v5.sql` ready to execute on any fresh cloud MySQL database.
* [x] **Defensive AI Fallback**: Keyword rule-based fallback prevents HTTP 500 crashes if cloud outbound IP blocks Gemini or rate-limits apply.

---

## 🟡 2. Must Verify Before Production Cloud Deployment

### A. Cloud MySQL Database Provisioning
* **Provider Options**: Aiven MySQL, Railway MySQL, PlanetScale, or AWS RDS.
* **Actions Required**:
  1. Provision an external MySQL 8 instance with SSL support enabled.
  2. Connect using MySQL Workbench and execute `scripts/migrate-v5.sql`.
  3. Ensure max connection pool limit matches backend settings (pool size: 10).

### B. Persistent File Storage (Evidence Photos)
* **Current State**: Backend Multer currently writes uploaded photos to the local filesystem (`awaaz-backend/uploads/`).
* **Cloud Constraint**: Serverless platforms (e.g. Render Free, Vercel, Heroku) use ephemeral disk storage; uploaded files are wiped upon server restart.
* **Production Action**: Connect an S3-compatible cloud object store (AWS S3, Cloudinary, or Supabase Storage) if persistent public file serving is required in production.

### C. Cloud Environment Variables Checklist

#### Backend Variables (Render / Railway Dashboard):
```ini
PORT=5000
DB_HOST=your-cloud-mysql-host.aivencloud.com
DB_PORT=your-cloud-port
DB_USER=avnadmin
DB_PASSWORD=your-cloud-password
DB_NAME=awaaz_ai
JWT_SECRET=your-production-secure-random-32char-string
JWT_EXPIRES_IN=24h
GEMINI_API_KEY=your-active-google-gemini-api-key
FRONTEND_URL=https://awaaz-ai.vercel.app
```

#### Frontend Variables (Vercel Project Settings):
```ini
NEXT_PUBLIC_API_URL=https://awaaz-backend.onrender.com/api
```

---

## 🛡️ Pre-Flight Verification Script

Once deployed to production URLs, perform this 5-minute health check:
1. `GET https://awaaz-backend.onrender.com/api/health` $\rightarrow$ Must return `200 OK`.
2. Visit `https://awaaz-ai.vercel.app/login` $\rightarrow$ Ensure landing page renders without CORS errors.
3. Submit a test complaint via the public portal.
4. Verify record appears in the cloud MySQL `complaints` table.
