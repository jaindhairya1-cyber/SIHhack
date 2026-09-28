# 💻 Awaaz-AI — Environment Setup Guide (Windows / Local Dev)

> **Platform**: Windows 10 / 11 (PowerShell or Command Prompt)  
> **Prerequisites**: Node.js v20+, npm v10+, MySQL 8.0 Server  
> **Security Notice**: Never commit `.env` or `.env.local` files to GitHub. Placeholders are used below.  

---

## 🛠️ 1. Install Prerequisites

### A. Node.js & npm
1. Download Node.js LTS (v20 or v22) from [nodejs.org](https://nodejs.org/).
2. Run the installer and ensure "Add to PATH" is checked.
3. Verify in PowerShell:
   ```powershell
   node -v
   npm -v
   ```

### B. MySQL 8.0 & MySQL Workbench
1. Download the MySQL Installer from [mysql.com](https://dev.mysql.com/downloads/installer/).
2. Install **MySQL Server 8.0** and **MySQL Workbench**.
3. During installation, configure the `root` user and set a password (e.g., `rootpassword`).
4. Ensure the MySQL Windows Service (`MySQL80`) is running.

---

## 🗄️ 2. Database Initialization

1. Open **MySQL Workbench** and connect to your local MySQL instance (`localhost:3306`).
2. Create the database:
   ```sql
   CREATE DATABASE IF NOT EXISTS awaaz_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. Open and run the authoritative migration file:
   - File location: `c:\Users\HP\OneDrive\Desktop\SIH 2026\awaaz-backend\scripts\migrate-v5.sql`
   - Execute the entire script to generate all 16 tables.
4. (Optional) Run `awaaz-backend/scripts/seed.sql` to populate initial departments and demo accounts.

---

## ⚙️ 3. Backend Environment Configuration

Navigate to `awaaz-backend`:
```powershell
cd "c:\Users\HP\OneDrive\Desktop\SIH 2026\awaaz-backend"
npm install
```

Create a file named `.env` in `awaaz-backend/` (or copy from `.env.example`):

```ini
# ==========================================
# AWAAZ-AI BACKEND ENVIRONMENT CONFIGURATION
# Location: awaaz-backend/.env
# ==========================================

PORT=5000

# Database Credentials
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=YOUR_LOCAL_MYSQL_ROOT_PASSWORD
DB_NAME=awaaz_ai
DB_PORT=3306

# Authentication Secrets
JWT_SECRET=YOUR_SECURE_RANDOM_JWT_SECRET_STRING_32_CHARS
JWT_EXPIRES_IN=24h

# Google Gemini API
GEMINI_API_KEY=YOUR_OFFICIAL_GEMINI_API_KEY

# Frontend Public URL (For CORS)
FRONTEND_URL=http://localhost:3000
```

---

## 🖥️ 4. Frontend Environment Configuration

Navigate to `awaaz-frontend`:
```powershell
cd "c:\Users\HP\OneDrive\Desktop\SIH 2026\awaaz-frontend"
npm install
```

Create a file named `.env.local` in `awaaz-frontend/`:

```ini
# ===========================================
# AWAAZ-AI FRONTEND ENVIRONMENT CONFIGURATION
# Location: awaaz-frontend/.env.local
# ===========================================

NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

---

## 🚀 5. How to Start the System

Open **two separate terminal windows**:

### Terminal 1: Backend Server (Port 5000)
```powershell
cd "c:\Users\HP\OneDrive\Desktop\SIH 2026\awaaz-backend"
npm run dev
# or: node server.js
```
*Expected Output*:  
`🚀 Awaaz-AI Backend running on port 5000`  
`✅ MySQL Connected to database: awaaz_ai`

### Terminal 2: Frontend Web App (Port 3000)
```powershell
cd "c:\Users\HP\OneDrive\Desktop\SIH 2026\awaaz-frontend"
npm run dev
```
*Expected Output*:  
`▲ Next.js 16.3.4 (Turbopack)`  
`- Local: http://localhost:3000`

Now open your browser and navigate to: **`http://localhost:3000`**
