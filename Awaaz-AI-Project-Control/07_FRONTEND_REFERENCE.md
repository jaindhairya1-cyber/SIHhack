# 🖥️ Awaaz-AI — Frontend Architecture & Reference Manual

> **Framework**: Next.js 16.3.4 (App Router)  
> **Core Library**: React 19.2.8  
> **Language**: TypeScript (Strict Mode)  
> **Styling**: Tailwind CSS v4.3.3 & Lucide React Icons  
> **Build Status**: Verified Turbopack compilation (0 errors across 9 routes)  

---

## ⛔ CRITICAL NOTICE: "DO NOT REDESIGN"

> [!IMPORTANT]
> The user interface, visual layout, and graphic styling of Awaaz-AI are **FROZEN**.  
> Team NEXORA has locked the visual identity for SIH 2026 judging.

### 🚫 Elements That Must NOT Be Casually Altered:
* **Color Palette**: Do not modify emerald, slate, cyan, or amber branding tones in `globals.css` or Tailwind classes.
* **Component Layouts**: Do not restructure grid splits, card borders, or form layouts.
* **Typography & Fonts**: Keep system font pairings and size hierarchies intact.
* **Buttons & Badges**: Do not change pill radius, hover transitions, or shadow elevations.
* **Navigation & Branding**: Do not modify the header logos, banner placement, or footer links.
* **Responsive Breakpoints**: Grid breakpoints (`md:`, `lg:`) are tuned for mobile field devices and laptop judging displays.

> **Permitted Updates**: You may connect new data attributes, update API query endpoints, fix null checks, or bind backend JSON fields. Do **NOT** perform aesthetic overhauls.

---

## 🧭 Page Routing Architecture (`awaaz-frontend/app`)

| Route | Page File | Allowed Roles | Description |
| :--- | :--- | :--- | :--- |
| `/` | `app/page.tsx` | Public | High-impact landing page with hero, live metrics, and category showcase. |
| `/login` | `app/login/page.tsx` | Public | Unified login supporting mobile OTP and staff password authentication. |
| `/awaaz/new` | `app/awaaz/new/page.tsx` | `citizen`, `admin` | Citizen grievance lodgement with photo evidence and voice recording. |
| `/complaint` | `app/complaint/page.tsx` | `citizen`, `admin` | Quick grievance reporting view. |
| `/awaaz/tracking`| `app/awaaz/tracking/page.tsx` | Public | Real-time timeline tracker with embedded citizen feedback modal. |
| `/awaaz/chat` | `app/awaaz/chat/page.tsx` | `citizen` | Conversational grievance intake assistant. |
| `/profile` | `app/profile/page.tsx` | `citizen` | Citizen dashboard showing active and historical grievances. |
| `/officer/dashboard` | `app/officer/dashboard/page.tsx` | `je`, `karamchari`, `senior`, `admin` | Unified officer hub; renders role-tailored view based on active JWT. |
| `/admin/dashboard` | `app/admin/dashboard/page.tsx` | `admin` | Municipal command center with analytics, user roles, and override tools. |

---

## 🛡️ Edge Route Middleware (`middleware.ts`)

The frontend uses Next.js Edge Middleware to prevent unauthorized screen flashing:
1. **`/admin/*`**: Verifies that the user has an active session with role `admin`. Unauthorized users are redirected to `/login`.
2. **`/officer/*`**: Restricts access to staff roles (`je`, `karamchari`, `senior`, `admin`).
3. **Protected Citizen Routes** (`/profile`, `/awaaz/new`): Redirects unauthenticated visitors to `/login?redirect=...`.

---

## 🔑 Authentication & Token Storage

* **Access Token**: Stored in browser `localStorage` under the key `awaaz_token`.
* **User Identity Metadata**: Stored in `localStorage` under `awaaz_user` (`{ id, name, phone, role, department_id }`).
* **Session Helper**: Located in `awaaz-frontend/lib/store.ts`. Provides helper methods:
  - `getToken()`: Retrieves stored JWT.
  - `getUser()`: Parses cached user JSON.
  - `setSession(token, user)`: Writes credentials on login.
  - `clearSession()`: Clears state on logout and redirects to `/login`.

---

## 🌐 API Communication Layer (`lib/api.ts`)

All communication with the backend passes through `awaaz-frontend/lib/api.ts`.
* **Target Base URL**: Defaults to `process.env.NEXT_PUBLIC_API_URL` or `http://localhost:5000/api`.
* **Authorization Injection**: Automatically appends the `Authorization: Bearer <token>` header to all requests if a token exists in `localStorage`.
* **Multipart Handling**: Correctly handles both standard JSON payloads and binary `FormData` uploads (for before/after photos and audio).

---

## 📱 Role-Based Interface Adaptations

The frontend adapts its layout automatically based on the user's role:
* **Citizen View**: Focuses on simplicity: "Lodge Grievance", "Track Status", and "Rate Resolution".
* **Junior Engineer (JE) View**: Displays an inbox of unassigned department grievances with quick-assignment dropdowns to delegate tickets to subordinate Karamcharis.
* **Karamchari View**: Displays actionable work orders with direct "Start Inspection" and "Upload Proof & Resolve" triggers.
* **Senior Officer View**: Highlights high-priority grievances requiring executive review, approval, or rejection.
* **Admin View**: Displays city-wide operational charts, SLA breach counters, user role administration, and emergency overrides.
