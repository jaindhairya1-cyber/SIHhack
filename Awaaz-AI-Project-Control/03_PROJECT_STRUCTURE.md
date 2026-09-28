# 📁 Awaaz-AI — Complete Project Directory Structure

> **Audited for**: Team NEXORA (SIH 2026)  
> **Platform**: Next.js 16 App Router (Frontend) + Express.js & MySQL 8 (Backend)  

---

## 🌳 High-Level Repository Tree

```text
SIH 2026/
├── Awaaz-AI-Project-Control/          # Central Project Control & Documentation Folder
│   ├── 00_START_HERE.md               # Master onboarding & quick-edit routing table
│   ├── 01_PROJECT_STATUS.md           # 25-point audit status breakdown
│   ├── 02_PENDING_WORK.md             # Must-do vs optional vs future roadmap
│   ├── 03_PROJECT_STRUCTURE.md        # This file: complete annotated directory map
│   ├── 04_FILE_CHANGELOG.md           # Detailed file changes, new files vs modified
│   ├── 05_API_REFERENCE.md            # Complete REST API endpoint reference
│   ├── 06_DATABASE_REFERENCE.md       # 16 tables, 12 statuses, 5 roles, relationships
│   ├── 07_FRONTEND_REFERENCE.md       # Next.js architecture, App Router, Frozen UI rules
│   ├── 08_BACKEND_REFERENCE.md        # Express server, lifecycle state machine, services
│   ├── 09_AI_GEMINI_REFERENCE.md      # Gemini 3.6 Flash triage, photo vision, fallback
│   ├── 10_AUTH_SECURITY_REFERENCE.md  # JWT, bcrypt, OTP, RBAC, SQL injection protection
│   ├── 11_TESTING_REFERENCE.md        # 199 verified tests, suites, audit methodology
│   ├── 12_ENVIRONMENT_SETUP.md        # Windows setup guide (Node, MySQL, .env templates)
│   ├── 13_RUN_AND_DEBUG.md            # Troubleshooting guide (ports, DB, quotas, uploads)
│   ├── 14_GIT_AND_GITHUB.md           # Git workflow, branch management, secret security
│   ├── 15_DEPLOYMENT_CHECKLIST.md     # Production deployment checklist (Vercel, Render)
│   ├── 16_SIH_DEMO_CHECKLIST.md       # Live judging demo script (5-role walkthrough)
│   ├── 17_FUTURE_FEATURES.md          # Post-hackathon architectural extensions
│   ├── 18_KNOWN_LIMITATIONS.md        # Real-world constraints (quotas, local storage)
│   └── CHANGELOG.md                   # Phase-by-phase chronological changelog
│
├── awaaz-frontend/                    # Next.js 16.3.4 App Router Frontend Application
│   ├── app/                           # App Router routes & layouts
│   │   ├── admin/                     # Administrator views
│   │   │   ├── dashboard/page.tsx     # Admin metric cards, user list, override modal
│   │   │   └── layout.tsx             # Admin dashboard wrapper
│   │   ├── awaaz/                     # Citizen grievance submission & tracking
│   │   │   ├── chat/page.tsx          # Interactive conversational grievance submission
│   │   │   ├── new/page.tsx           # Standard citizen complaint submission form
│   │   │   └── tracking/page.tsx      # Public complaint tracking & feedback modal
│   │   ├── complaint/                 # Alternate grievance submission flow
│   │   │   └── page.tsx               # Quick-lodge form
│   │   ├── login/                     # Citizen & officer unified login
│   │   │   └── page.tsx               # Dual OTP and Password authentication UI
│   │   ├── officer/                   # Officer portal
│   │   │   └── dashboard/page.tsx     # Unified JE, Karamchari, Senior workflow view
│   │   ├── profile/                   # Citizen profile & grievance history
│   │   │   └── page.tsx               # User history & submitted grievances
│   │   ├── globals.css                # Tailwind CSS design tokens & animations
│   │   ├── layout.tsx                 # Root layout (Navbar, Footer, Providers)
│   │   └── page.tsx                   # Public landing page (Hero, Stats, Testimonials)
│   ├── components/                    # Reusable React UI components
│   │   ├── Navbar.tsx                 # Global navigation with role-aware profile links
│   │   ├── Footer.tsx                 # Site footer with SIH 2026 & NEXORA branding
│   │   └── ui/                        # Buttons, cards, badges, modal primitives
│   ├── lib/                           # Frontend utilities & clients
│   │   ├── api.ts                     # Centralized API fetch wrapper (attaches JWT)
│   │   └── store.ts                   # Client-side user auth state & session helper
│   ├── middleware.ts                  # Next.js edge route protection (protects /admin, /officer)
│   ├── next.config.ts                 # Next.js compiler & domain configuration
│   ├── package.json                   # Frontend dependencies (Next 16, React 19, Tailwind)
│   ├── tsconfig.json                  # Strict TypeScript configuration
│   └── .env.local                     # Frontend environment variables (API URL)
│
├── awaaz-backend/                     # Node.js + Express + MySQL Backend Server
│   ├── config/                        # Database & runtime configuration
│   │   └── db.js                      # MySQL2 connection pool with promise support
│   ├── controllers/                   # Route business logic handlers
│   │   ├── adminController.js         # Admin metrics, users, status override logic
│   │   ├── aiController.js            # Gemini triage, photo verification, recommendations
│   │   ├── authController.js          # Password login, OTP request/verify, profile
│   │   ├── complaintController.js     # Citizen CRUD, public tracking, feedback submission
│   │   ├── notificationController.js  # User notifications fetch & read status
│   │   └── officerController.js       # JE assignment, Karamchari resolution, Senior sign-off
│   ├── middleware/                    # Express request processing middleware
│   │   ├── authMiddleware.js          # JWT verification & `req.user` attachment
│   │   ├── roleMiddleware.js          # Strict RBAC guard (`requireRole(['admin', 'je'])`)
│   │   └── uploadMiddleware.js        # Multer disk upload config (max 5MB, image types)
│   ├── routes/                        # REST endpoint definitions
│   │   ├── adminRoutes.js             # `/api/admin/*`
│   │   ├── aiRoutes.js                # `/api/ai/*`
│   │   ├── authRoutes.js              # `/api/auth/*`
│   │   ├── complaintRoutes.js         # `/api/complaints/*` & `/api/my-complaints`
│   │   ├── departmentRoutes.js        # `/api/departments/*`
│   │   ├── notificationRoutes.js      # `/api/notifications/*`
│   │   └── officerRoutes.js           # `/api/officer/*`
│   ├── services/                      # Core domain engines
│   │   ├── duplicateService.js        # Jaccard text similarity + GPS coordinate calculation
│   │   ├── geminiService.js           # Multimodal Gemini 3.6 Flash triage & vision verification
│   │   └── lifecycleService.js        # 12-state grievance machine & allowed transitions
│   ├── scripts/                       # Migration, testing, and diagnostic scripts
│   │   ├── migrate-v5.sql             # Authoritative v5 MySQL 16-table database schema
│   │   ├── seed.sql                   # Initial test departments and users
│   │   ├── test-phase2.js             # Auth test suite (48 tests)
│   │   ├── test-phases-3-4-5.js       # Complaints & lifecycle suite (40 tests)
│   │   ├── test-batch1-integration.js # Officer workflows suite (29 tests)
│   │   ├── test-phase10-ai.js         # Gemini triage & fallback suite (28 tests)
│   │   ├── test-phase11-photo-ai.js   # Photo AI verification suite (16 tests)
│   │   └── test-phase12-security-e2e.js # Security, RBAC & E2E suite (38 tests)
│   ├── uploads/                       # Local directory for uploaded grievance evidence photos
│   ├── server.js                      # Main Express application initialization & mounting
│   ├── package.json                   # Backend dependencies (Express, mysql2, JWT, bcrypt)
│   ├── .env                           # Server secrets (PORT, DB credentials, GEMINI_API_KEY)
│   └── .env.example                   # Sanitized environment template
│
└── package.json                       # Root convenience workspace script package
```

---

## 🔍 Detailed File Annotation Table (Key Project Files)

| File Path | Primary Purpose | Who Uses It? | Safe to Modify? | Key Dependencies |
| :--- | :--- | :--- | :--- | :--- |
| `awaaz-backend/server.js` | Express HTTP server bootstrap, CORS, route mounting | Node.js Runtime | ⚠️ **Proceed with Caution** (Do not alter route prefixes or middleware order) | All route files, `config/db.js` |
| `awaaz-backend/config/db.js` | MySQL pool manager (`createPool`) | All Controllers & Services | ⚠️ **Do Not Change** (Pool parameters tuned for concurrency) | `mysql2/promise`, `.env` |
| `awaaz-backend/services/lifecycleService.js` | Strict 12-state grievance status machine | Complaint & Officer Controllers | ⛔ **DO NOT ALTER CASUALLY** (Controls state transitions and data integrity) | DB table `complaint_status_history` |
| `awaaz-backend/services/geminiService.js` | Gemini API client + rule fallback | AI & Complaint Controllers | ✅ **Safe to Tune** (Prompts and thresholds can be calibrated) | `@google/genai`, `.env` |
| `awaaz-backend/services/duplicateService.js` | Text tokenization & GPS proximity | Complaint Controller | ✅ **Safe to Tune** (Jaccard similarity threshold, radius km) | DB table `duplicate_detections` |
| `awaaz-backend/middleware/authMiddleware.js` | Validates JWT Bearer tokens | Protected REST routes | ⛔ **DO NOT ALTER** (Core authentication boundary) | `jsonwebtoken`, `process.env.JWT_SECRET` |
| `awaaz-backend/middleware/roleMiddleware.js` | Restricts access by user role (`requireRole`) | Officer & Admin routes | ⛔ **DO NOT ALTER** (Enforces strict administrative security) | `authMiddleware.js` |
| `awaaz-frontend/middleware.ts` | Next.js Edge protection for `/admin` & `/officer` | Browser requests | ⚠️ **Caution** (Must match cookie/token keys) | Next.js runtime |
| `awaaz-frontend/lib/api.ts` | Frontend fetch wrapper, token injection | All frontend pages | ✅ **Safe to Extend** (Add new endpoint helpers here) | `localStorage` |
| `awaaz-frontend/app/globals.css` | Tailwind styling, custom animations, color variables | All pages & UI | ⛔ **FROZEN** (Do not change styles/colors for SIH 2026) | Tailwind CSS compiler |
