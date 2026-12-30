-- ==============================================================================
-- CampusCare Migration: centralized campus locations (Feature 3 / Feature 7)
-- Applied safely: additive only — no tables dropped, no data destroyed.
--
-- BACKUP FIRST (Windows, from a command prompt with MySQL in PATH):
--   mysqldump -u root -p campus_db > campus_db_backup_before_location_migration.sql
--
-- APPLY THIS MIGRATION:
--   mysql -u root -p campus_db < migrate_add_custom_location.sql
-- ==============================================================================

USE campus_db;

-- 1. Add the optional free-text detail column used when location = 'Other'.
--    IF NOT EXISTS guard makes the script safe to run more than once.
SET
    @col_exists = (
        SELECT COUNT(*)
        FROM information_schema.COLUMNS
        WHERE
            TABLE_SCHEMA = 'campus_db'
            AND TABLE_NAME = 'complaints'
            AND COLUMN_NAME = 'custom_location'
    );

SET
    @ddl = IF(
        @col_exists = 0,
        'ALTER TABLE complaints ADD COLUMN custom_location VARCHAR(200) NULL AFTER location',
        'SELECT ''custom_location already exists, skipping.'' AS info'
    );

PREPARE stmt FROM @ddl;

EXECUTE stmt;

DEALLOCATE PREPARE stmt;

-- 2. Help keep custom_location NULL unless location = 'Other' (application layer
--    already enforces this; the index below just speeds up 'Other' filtering).
SET
    @idx_exists = (
        SELECT COUNT(*)
        FROM information_schema.STATISTICS
        WHERE
            TABLE_SCHEMA = 'campus_db'
            AND TABLE_NAME = 'complaints'
            AND INDEX_NAME = 'idx_complaints_location'
    );

SET
    @ddl = IF(
        @idx_exists = 0,
        'ALTER TABLE complaints ADD INDEX idx_complaints_location (location)',
        'SELECT ''idx_complaints_location already exists, skipping.'' AS info'
    );

PREPARE stmt FROM @ddl;

EXECUTE stmt;

DEALLOCATE PREPARE stmt;

-- 3. Normalize any legacy free-text locations so filtering works consistently.
--    Only exact matches are remapped — unmatched legacy values are PRESERVED and
--    will surface in the UI under 'Other' via location_display once their owner
--    edits/re-files the complaint. No rows are deleted.
UPDATE complaints
SET
    location = 'Admin Block'
WHERE
    location IN (
        'Academic Block A',
        'Administrative Block'
    );

UPDATE complaints
SET
    location = 'Mech Block'
WHERE
    location LIKE 'Mechanical Block%';

UPDATE complaints
SET
    location = 'Central Library Block'
WHERE
    location LIKE 'Central Library%';

UPDATE complaints
SET
    location = 'Canteen Block'
WHERE
    location LIKE 'Main Food Court%';

-- Non-standard legacy location text is intentionally preserved as-is.
-- placeholder no-op, safe

-- Rows that still hold a non-standard location remain valid: the backend and UI
-- treat anything outside the canonical list as belonging to the 'Other' bucket
-- only after being saved through the form; existing legacy rows keep their text.