USE awaaz_ai;

SET FOREIGN_KEY_CHECKS = 0;

-- =========================================================
-- 1. USERS - Add missing columns safely
-- =========================================================

DROP PROCEDURE IF EXISTS AlterUsersV5;

DELIMITER $$

CREATE PROCEDURE AlterUsersV5()
BEGIN

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'department_id'
    ) THEN
        ALTER TABLE users ADD COLUMN department_id BIGINT NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'designation'
    ) THEN
        ALTER TABLE users ADD COLUMN designation VARCHAR(100) NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'ward_zone'
    ) THEN
        ALTER TABLE users ADD COLUMN ward_zone VARCHAR(100) NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'preferred_language'
    ) THEN
        ALTER TABLE users
        ADD COLUMN preferred_language VARCHAR(20) NULL DEFAULT 'en';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'is_active'
    ) THEN
        ALTER TABLE users
        ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME = 'is_role_confirmed'
    ) THEN
        ALTER TABLE users
        ADD COLUMN is_role_confirmed BOOLEAN NOT NULL DEFAULT FALSE;
    END IF;

END$$

DELIMITER ;

CALL AlterUsersV5();

DROP PROCEDURE IF EXISTS AlterUsersV5;


-- =========================================================
-- 2. USERS - Convert role safely
-- =========================================================

ALTER TABLE users
MODIFY COLUMN role VARCHAR(30) NOT NULL DEFAULT 'citizen';

UPDATE users
SET role = 'citizen',
    is_role_confirmed = TRUE,
    is_active = TRUE
WHERE UPPER(role) = 'CITIZEN';

UPDATE users
SET role = 'admin',
    is_role_confirmed = TRUE,
    is_active = TRUE
WHERE UPPER(role) = 'ADMIN';

UPDATE users
SET role = 'je',
    is_role_confirmed = FALSE,
    is_active = FALSE
WHERE UPPER(role) = 'OFFICER';


-- =========================================================
-- 3. USERS - Lock final v5 roles
-- =========================================================

ALTER TABLE users
MODIFY COLUMN role ENUM(
    'citizen',
    'senior',
    'je',
    'karamchari',
    'admin'
) NOT NULL DEFAULT 'citizen';


-- =========================================================
-- 4. COMPLAINTS - Add v5 columns
-- =========================================================

DROP PROCEDURE IF EXISTS AlterComplaintsV5;

DELIMITER $$

CREATE PROCEDURE AlterComplaintsV5()
BEGIN

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'complaints'
        AND COLUMN_NAME = 'urgency'
    ) THEN
        ALTER TABLE complaints ADD COLUMN urgency INT NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'complaints'
        AND COLUMN_NAME = 'address'
    ) THEN
        ALTER TABLE complaints ADD COLUMN address VARCHAR(500) NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'complaints'
        AND COLUMN_NAME = 'ward_zone'
    ) THEN
        ALTER TABLE complaints ADD COLUMN ward_zone VARCHAR(100) NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'complaints'
        AND COLUMN_NAME = 'sla_hours'
    ) THEN
        ALTER TABLE complaints ADD COLUMN sla_hours INT NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'complaints'
        AND COLUMN_NAME = 'is_escalated'
    ) THEN
        ALTER TABLE complaints
        ADD COLUMN is_escalated BOOLEAN NOT NULL DEFAULT FALSE;
    END IF;

END$$

DELIMITER ;

CALL AlterComplaintsV5();

DROP PROCEDURE IF EXISTS AlterComplaintsV5;


-- =========================================================
-- 5. COMPLAINT STATUS - Convert old statuses
-- =========================================================

ALTER TABLE complaints
MODIFY COLUMN status VARCHAR(30) NOT NULL DEFAULT 'received';

UPDATE complaints
SET status = 'received'
WHERE status = 'REGISTERED';

UPDATE complaints
SET status = 'assigned-je'
WHERE status = 'ASSIGNED';

UPDATE complaints
SET status = 'inspection'
WHERE status = 'IN_PROGRESS';

UPDATE complaints
SET status = 'completed'
WHERE status = 'RESOLVED';

UPDATE complaints
SET status = 'closed'
WHERE status = 'CLOSED';


ALTER TABLE complaints
MODIFY COLUMN status ENUM(
    'received',
    'under-review',
    'assigned-je',
    'assigned-field',
    'inspection',
    'photo-uploaded',
    'senior-review',
    'completed',
    'feedback-pending',
    'not-satisfied',
    'closed',
    'escalated'
) NOT NULL DEFAULT 'received';


-- =========================================================
-- 6. STATUS HISTORY - Convert old statuses
-- =========================================================

ALTER TABLE complaint_status_history
MODIFY COLUMN status VARCHAR(30) NOT NULL;

UPDATE complaint_status_history
SET status = 'received'
WHERE status = 'REGISTERED';

UPDATE complaint_status_history
SET status = 'assigned-je'
WHERE status = 'ASSIGNED';

UPDATE complaint_status_history
SET status = 'inspection'
WHERE status = 'IN_PROGRESS';

UPDATE complaint_status_history
SET status = 'completed'
WHERE status = 'RESOLVED';

UPDATE complaint_status_history
SET status = 'closed'
WHERE status = 'CLOSED';


ALTER TABLE complaint_status_history
MODIFY COLUMN status ENUM(
    'received',
    'under-review',
    'assigned-je',
    'assigned-field',
    'inspection',
    'photo-uploaded',
    'senior-review',
    'completed',
    'feedback-pending',
    'not-satisfied',
    'closed',
    'escalated'
) NOT NULL;


-- =========================================================
-- 7. ASSIGNMENTS - Add v5 fields
-- =========================================================

DROP PROCEDURE IF EXISTS AlterAssignmentsV5;

DELIMITER $$

CREATE PROCEDURE AlterAssignmentsV5()
BEGIN

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'complaint_assignments'
        AND COLUMN_NAME = 'assignment_type'
    ) THEN
        ALTER TABLE complaint_assignments
        ADD COLUMN assignment_type ENUM(
            'PRIMARY',
            'FIELD_ASSIST',
            'REVIEWER'
        ) NOT NULL DEFAULT 'PRIMARY';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'complaint_assignments'
        AND COLUMN_NAME = 'notes'
    ) THEN
        ALTER TABLE complaint_assignments
        ADD COLUMN notes TEXT NULL;
    END IF;

END$$

DELIMITER ;

CALL AlterAssignmentsV5();

DROP PROCEDURE IF EXISTS AlterAssignmentsV5;


-- =========================================================
-- 8. EVIDENCE - Add stage
-- =========================================================

DROP PROCEDURE IF EXISTS AlterEvidenceV5;

DELIMITER $$

CREATE PROCEDURE AlterEvidenceV5()
BEGIN

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'complaint_evidence'
        AND COLUMN_NAME = 'stage'
    ) THEN
        ALTER TABLE complaint_evidence
        ADD COLUMN stage ENUM(
            'INITIAL_LODGE',
            'FIELD_INSPECTION',
            'RESOLUTION_PROOF'
        ) NOT NULL DEFAULT 'INITIAL_LODGE';
    END IF;

END$$

DELIMITER ;

CALL AlterEvidenceV5();

DROP PROCEDURE IF EXISTS AlterEvidenceV5;


-- =========================================================
-- 9. OTP CODES
-- =========================================================

CREATE TABLE IF NOT EXISTS otp_codes (
    id BIGINT NOT NULL AUTO_INCREMENT,
    phone VARCHAR(15) NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    is_used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_otp_phone (phone),
    KEY idx_otp_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- 10. DUPLICATE DETECTIONS
-- =========================================================

CREATE TABLE IF NOT EXISTS duplicate_detections (
    id BIGINT NOT NULL AUTO_INCREMENT,
    complaint_id BIGINT NOT NULL,
    candidate_complaint_id BIGINT NOT NULL,
    similarity_score DECIMAL(5,4) NULL,
    distance_meters DECIMAL(10,2) NULL,
    detection_reason VARCHAR(255) NULL,
    status ENUM(
        'PENDING',
        'CONFIRM_DUPLICATE',
        'REJECT_DUPLICATE'
    ) NOT NULL DEFAULT 'PENDING',
    reviewed_by BIGINT NULL,
    reviewed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_duplicate_complaint (complaint_id),
    KEY idx_duplicate_candidate (candidate_complaint_id),
    CONSTRAINT fk_duplicate_complaint
        FOREIGN KEY (complaint_id)
        REFERENCES complaints(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_duplicate_candidate
        FOREIGN KEY (candidate_complaint_id)
        REFERENCES complaints(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_duplicate_reviewer
        FOREIGN KEY (reviewed_by)
        REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- 11. HOTSPOT DATA
-- =========================================================

CREATE TABLE IF NOT EXISTS hotspot_data (
    id BIGINT NOT NULL AUTO_INCREMENT,
    area_name VARCHAR(255) NOT NULL,
    department_id BIGINT NULL,
    time_window_key VARCHAR(50) NOT NULL,
    complaint_count INT NOT NULL DEFAULT 0,
    critical_count INT NOT NULL DEFAULT 0,
    score DECIMAL(5,4) NOT NULL DEFAULT 0,
    severity ENUM('LOW','MEDIUM','HIGH') NOT NULL DEFAULT 'LOW',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_hotspot (
        area_name,
        department_id,
        time_window_key
    ),
    CONSTRAINT fk_hotspot_department
        FOREIGN KEY (department_id)
        REFERENCES departments(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- 12. AI RECOMMENDATIONS
-- =========================================================

CREATE TABLE IF NOT EXISTS ai_recommendations (
    id BIGINT NOT NULL AUTO_INCREMENT,
    complaint_id BIGINT NULL,
    department_id BIGINT NULL,
    recommendation_type ENUM(
        'SPIKE_ALERT',
        'SLA_BREACH_RISK',
        'STAFF_OVERLOAD',
        'RECURRING_DEFECT'
    ) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NULL,
    status ENUM(
        'PENDING',
        'ACCEPTED',
        'REJECTED',
        'DISMISSED'
    ) NOT NULL DEFAULT 'PENDING',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_ai_rec_complaint (complaint_id),
    KEY idx_ai_rec_department (department_id),
    CONSTRAINT fk_ai_rec_complaint
        FOREIGN KEY (complaint_id)
        REFERENCES complaints(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_ai_rec_department
        FOREIGN KEY (department_id)
        REFERENCES departments(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- 13. PHOTO VERIFICATIONS
-- =========================================================

CREATE TABLE IF NOT EXISTS photo_verifications (
    id BIGINT NOT NULL AUTO_INCREMENT,
    complaint_id BIGINT NOT NULL,
    evidence_id BIGINT NULL,
    status ENUM(
        'PENDING_AI',
        'VERIFIED_CLEAN',
        'VERIFIED_DEFECT_PERSISTS',
        'INCONCLUSIVE',
        'AI_UNAVAILABLE'
    ) NOT NULL DEFAULT 'PENDING_AI',
    confidence_score DECIMAL(5,4) NULL,
    result_message TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_photo_complaint (complaint_id),
    CONSTRAINT fk_photo_complaint
        FOREIGN KEY (complaint_id)
        REFERENCES complaints(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_photo_evidence
        FOREIGN KEY (evidence_id)
        REFERENCES complaint_evidence(id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- 14. AI AUDIT TRAIL
-- =========================================================

CREATE TABLE IF NOT EXISTS ai_audit_trail (
    id BIGINT NOT NULL AUTO_INCREMENT,
    complaint_id BIGINT NULL,
    actor_id BIGINT NULL,
    audit_type ENUM(
        'TRIAGE',
        'DUPLICATE_CHECK',
        'PHOTO_VERIFY',
        'RECOMMENDATION',
        'STATUS_OVERRIDE'
    ) NOT NULL,
    ai_output JSON NULL,
    human_decision VARCHAR(100) NULL,
    reason TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_ai_audit_complaint (complaint_id),
    KEY idx_ai_audit_actor (actor_id),
    CONSTRAINT fk_ai_audit_complaint
        FOREIGN KEY (complaint_id)
        REFERENCES complaints(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_ai_audit_actor
        FOREIGN KEY (actor_id)
        REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =========================================================
-- 15. FINISH
-- =========================================================

SET FOREIGN_KEY_CHECKS = 1;

SELECT 'V5 MIGRATION COMPLETED SUCCESSFULLY' AS message;

SELECT
    (SELECT COUNT(*) FROM users) AS users,
    (SELECT COUNT(*) FROM departments) AS departments,
    (SELECT COUNT(*) FROM complaints) AS complaints,
    (SELECT COUNT(*) FROM complaint_status_history) AS status_history,
    (SELECT COUNT(*) FROM complaint_assignments) AS assignments,
    (SELECT COUNT(*) FROM complaint_evidence) AS evidence,
    (SELECT COUNT(*) FROM feedback) AS feedback,
    (SELECT COUNT(*) FROM notifications) AS notifications,
    (SELECT COUNT(*) FROM ai_analysis) AS ai_analysis,
    (SELECT COUNT(*) FROM complaint_clusters) AS clusters,
    (SELECT COUNT(*) FROM otp_codes) AS otp_codes,
    (SELECT COUNT(*) FROM duplicate_detections) AS duplicate_detections,
    (SELECT COUNT(*) FROM hotspot_data) AS hotspot_data,
    (SELECT COUNT(*) FROM ai_recommendations) AS ai_recommendations,
    (SELECT COUNT(*) FROM photo_verifications) AS photo_verifications,
    (SELECT COUNT(*) FROM ai_audit_trail) AS ai_audit_trail;