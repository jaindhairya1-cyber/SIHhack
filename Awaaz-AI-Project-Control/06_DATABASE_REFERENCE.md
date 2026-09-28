# 🗄️ Awaaz-AI — Complete Database Reference & Schema Guide

> **Database Engine**: MySQL 8.0+  
> **Database Name**: `awaaz_ai`  
> **Migration Baseline**: `awaaz-backend/scripts/migrate-v5.sql`  
> **Table Count**: 16 Tables (Verified in Active Database)  
> **Security Notice**: This reference contains no credentials, passwords, or secrets.  

---

## 🗺️ Entity Relationship Overview

The core of Awaaz-AI revolves around the lifecycle of a civic grievance, supported by actors (users), departments, assignments, evidence, AI audits, and citizen feedback.

```text
[departments] ──< [users] (staff)
     │                │
     │                ▼
     ├───────────< [complaints] >─────────── [users] (citizen reporter)
     │                │     │
     │                │     ├──< [complaint_assignments] >── [users] (assigned staff)
     │                │     ├──< [complaint_status_history]
     │                │     ├──< [complaint_evidence]
     │                │     ├──< [feedback]
     │                │     ├──< [ai_analysis]
     │                │     ├──< [ai_recommendations]
     │                │     ├──< [photo_verifications]
     │                │     └──< [duplicate_detections]
     │                │
     ▼                ▼
[hotspot_data]   [notifications] 
                      │
                 [users] (recipient)
```

---

## 📊 Table Categorization

| Category | Tables | Operational Criticality |
| :--- | :--- | :--- |
| **Core Operational** | `users`, `departments`, `complaints`, `complaint_assignments`, `complaint_status_history` | 🔴 **Runtime-Critical** (System fails if missing) |
| **Verification & Evidence** | `complaint_evidence`, `feedback`, `notifications`, `otp_codes` | 🔴 **Runtime-Critical** |
| **AI Intelligence** | `ai_analysis`, `ai_recommendations`, `photo_verifications`, `duplicate_detections`, `complaint_clusters` | 🟡 **AI Operational** (Graceful fallback if down) |
| **Audit & Security** | `ai_audit_trail`, `hotspot_data` | 🟢 **Compliance & Analytics** |

---

## 📑 Detailed Table Catalog (All 16 Tables)

### 1. `users`
Stores all platform actors: citizens, field staff, junior engineers, senior officers, and municipal administrators.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `name`: VARCHAR(255)
  - `phone`: VARCHAR(20) UNIQUE
  - `email`: VARCHAR(255) UNIQUE
  - `password_hash`: VARCHAR(255) (Bcrypt hashed)
  - `role`: ENUM (`citizen`, `senior`, `je`, `karamchari`, `admin`)
  - `department_id`: INT NULL (Foreign key to `departments.id`)
  - `is_active`: BOOLEAN DEFAULT TRUE
  - `is_role_confirmed`: BOOLEAN DEFAULT TRUE (Legacy officer migration safety flag)
  - `created_at`: TIMESTAMP

### 2. `departments`
Municipal corporation functional units.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `name`: VARCHAR(255) (e.g., "Roads & Bridges", "Water Supply & Sewerage", "Sanitation & Solid Waste")
  - `code`: VARCHAR(50) UNIQUE (e.g., `ROADS`, `WATER`, `SANITATION`, `LIGHTING`)
  - `description`: TEXT
  - `created_at`: TIMESTAMP

### 3. `complaints`
The central grievance entity.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `citizen_id`: INT (FK to `users.id`)
  - `department_id`: INT NULL (FK to `departments.id`)
  - `title`: VARCHAR(255)
  - `description`: TEXT
  - `category`: VARCHAR(100)
  - `status`: ENUM (12 States detailed below) DEFAULT `'received'`
  - `priority`: ENUM (`low`, `medium`, `high`, `urgent`) DEFAULT `'medium'`
  - `latitude`: DECIMAL(10, 8) NULL
  - `longitude`: DECIMAL(11, 8) NULL
  - `address`: TEXT NULL
  - `sla_hours`: INT DEFAULT 72
  - `sla_deadline`: DATETIME NULL
  - `created_at`: TIMESTAMP
  - `updated_at`: TIMESTAMP

### 4. `complaint_assignments`
Tracks task delegation from Junior Engineers to Field Workers.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `complaint_id`: INT (FK to `complaints.id` ON DELETE CASCADE)
  - `assigned_by`: INT (FK to `users.id`, usually JE or Admin)
  - `assigned_to`: INT (FK to `users.id`, usually Karamchari)
  - `assigned_at`: TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  - `is_active`: BOOLEAN DEFAULT TRUE
  - `notes`: TEXT NULL

### 5. `complaint_status_history`
Immutable chronological audit log of every grievance transition.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `complaint_id`: INT (FK to `complaints.id` ON DELETE CASCADE)
  - `old_status`: VARCHAR(50)
  - `new_status`: VARCHAR(50)
  - `changed_by`: INT (FK to `users.id`)
  - `reason`: TEXT NULL (Mandatory for Admin emergency overrides)
  - `created_at`: TIMESTAMP DEFAULT CURRENT_TIMESTAMP

### 6. `complaint_evidence`
Physical proof files uploaded during submission or field resolution.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `complaint_id`: INT (FK to `complaints.id` ON DELETE CASCADE)
  - `uploaded_by`: INT (FK to `users.id`)
  - `file_url`: VARCHAR(500)
  - `file_type`: ENUM (`image`, `video`, `audio`, `document`)
  - `stage`: ENUM (`submission`, `inspection`, `resolution`)
  - `created_at`: TIMESTAMP

### 7. `feedback`
Citizen satisfaction reviews submitted after job completion.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `complaint_id`: INT UNIQUE (FK to `complaints.id` ON DELETE CASCADE)
  - `citizen_id`: INT (FK to `users.id`)
  - `rating`: INT (1 to 5 Stars)
  - `comments`: TEXT NULL
  - `created_at`: TIMESTAMP

### 8. `notifications`
In-app communication alerts for citizens and staff.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `user_id`: INT (FK to `users.id` ON DELETE CASCADE)
  - `complaint_id`: INT NULL (FK to `complaints.id`)
  - `title`: VARCHAR(255)
  - `message`: TEXT
  - `is_read`: BOOLEAN DEFAULT FALSE
  - `created_at`: TIMESTAMP

### 9. `ai_analysis`
Structured output from Gemini triage.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `complaint_id`: INT (FK to `complaints.id`)
  - `predicted_department`: VARCHAR(100)
  - `confidence_score`: DECIMAL(5, 4)
  - `priority`: VARCHAR(20)
  - `summary`: TEXT
  - `created_at`: TIMESTAMP

### 10. `duplicate_detections`
Links identical or geographically overlapping grievances.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `complaint_id`: INT (FK to `complaints.id`)
  - `duplicate_of_id`: INT (FK to `complaints.id`)
  - `similarity_score`: DECIMAL(5, 4)
  - `distance_meters`: DECIMAL(10, 2)
  - `status`: ENUM (`flagged`, `confirmed`, `dismissed`)
  - `created_at`: TIMESTAMP

### 11. `photo_verifications`
Results from Gemini multimodal before-and-after photo verification.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `complaint_id`: INT (FK to `complaints.id`)
  - `before_evidence_id`: INT NULL
  - `after_evidence_id`: INT NULL
  - `is_verified`: BOOLEAN
  - `confidence_score`: DECIMAL(5, 4)
  - `match_score`: INT
  - `ai_feedback`: TEXT
  - `created_at`: TIMESTAMP

### 12. `ai_recommendations`
Strategic municipal work order and budget recommendations.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `complaint_id`: INT
  - `recommendation_type`: VARCHAR(100)
  - `action_items`: JSON
  - `estimated_cost`: DECIMAL(12, 2) NULL
  - `created_at`: TIMESTAMP

### 13. `ai_audit_trail`
Cryptographic compliance record of all LLM API invocations.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `complaint_id`: INT NULL
  - `operation`: VARCHAR(100) (e.g., `triage`, `photo_verification`)
  - `model_version`: VARCHAR(100)
  - `prompt_tokens`: INT NULL
  - `response_latency_ms`: INT
  - `is_fallback`: BOOLEAN DEFAULT FALSE
  - `created_at`: TIMESTAMP

### 14. `otp_codes`
Temporary one-time passwords for mobile phone authentication.
* **Primary Key**: `id` (INT AUTO_INCREMENT)
* **Key Columns**:
  - `phone`: VARCHAR(20)
  - `otp_hash`: VARCHAR(255)
  - `expires_at`: DATETIME
  - `is_used`: BOOLEAN DEFAULT FALSE
  - `created_at`: TIMESTAMP

### 15. `hotspot_data`
Geographic density records for civic grievance clusters.
* **Key Columns**: `cluster_id`, `latitude`, `longitude`, `density_weight`, `updated_at`.

### 16. `complaint_clusters` (Legacy)
Preserved for backward compatibility with initial schema drafts (0 rows).

---

## 🔄 The 12 Complaint Status Values (State Machine)

1. `received`: Initial submission, awaiting department dispatch.
2. `assigned-je`: Dispatched to Junior Engineer of the responsible department.
3. `assigned-field`: Assigned by JE to a field Karamchari.
4. `in-progress`: Karamchari is actively working on the site.
5. `inspection`: On-site diagnostic inspection underway.
6. `resolved-pending-review`: Karamchari has uploaded after-photo; pending review.
7. `senior-review`: High-priority or disputed ticket escalated to Senior Officer.
8. `completed`: Work verified and approved; waiting for citizen feedback.
9. `feedback-pending`: Citizen notified to provide satisfaction rating.
10. `closed`: Citizen gave 3–5 star rating or administrative automatic closure.
11. `not-satisfied`: Citizen gave 1–2 star rating; auto-escalated for re-work.
12. `rejected`: Invalid, out-of-jurisdiction, or spam grievance.

---

## 👥 The 5 System Roles

* `citizen`: Can lodge complaints, track public tickets, view own history, submit feedback.
* `je`: Junior Engineer; manages department queue, assigns Karamcharis, oversees progress.
* `karamchari`: Field worker; receives work orders, updates field status, uploads photo proof.
* `senior`: Municipal Executive / Ward Officer; reviews high-impact resolutions, approves/rejects.
* `admin`: IT Commissioner; full system analytics, role management, emergency status override.
