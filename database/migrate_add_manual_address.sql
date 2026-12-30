-- ==============================================================================
-- CampusCare Migration: Add Manual Address Columns to Complaints Table
-- Safe and additive: preserves all existing complaints and location data.
-- ==============================================================================

USE campus_db;

-- 1. Add is_manual_address boolean flag
SET @col_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = 'campus_db' AND TABLE_NAME = 'complaints' AND COLUMN_NAME = 'is_manual_address'
);
SET @ddl = IF(@col_exists = 0,
    'ALTER TABLE complaints ADD COLUMN is_manual_address BOOLEAN NOT NULL DEFAULT FALSE AFTER custom_location',
    'SELECT ''is_manual_address already exists'' AS info'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Add address_building
SET @col_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = 'campus_db' AND TABLE_NAME = 'complaints' AND COLUMN_NAME = 'address_building'
);
SET @ddl = IF(@col_exists = 0,
    'ALTER TABLE complaints ADD COLUMN address_building VARCHAR(100) NULL AFTER is_manual_address',
    'SELECT ''address_building already exists'' AS info'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Add address_floor
SET @col_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = 'campus_db' AND TABLE_NAME = 'complaints' AND COLUMN_NAME = 'address_floor'
);
SET @ddl = IF(@col_exists = 0,
    'ALTER TABLE complaints ADD COLUMN address_floor VARCHAR(50) NULL AFTER address_building',
    'SELECT ''address_floor already exists'' AS info'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Add address_room
SET @col_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = 'campus_db' AND TABLE_NAME = 'complaints' AND COLUMN_NAME = 'address_room'
);
SET @ddl = IF(@col_exists = 0,
    'ALTER TABLE complaints ADD COLUMN address_room VARCHAR(50) NULL AFTER address_floor',
    'SELECT ''address_room already exists'' AS info'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Add address_landmark
SET @col_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = 'campus_db' AND TABLE_NAME = 'complaints' AND COLUMN_NAME = 'address_landmark'
);
SET @ddl = IF(@col_exists = 0,
    'ALTER TABLE complaints ADD COLUMN address_landmark VARCHAR(150) NULL AFTER address_room',
    'SELECT ''address_landmark already exists'' AS info'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 6. Add address_directions
SET @col_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = 'campus_db' AND TABLE_NAME = 'complaints' AND COLUMN_NAME = 'address_directions'
);
SET @ddl = IF(@col_exists = 0,
    'ALTER TABLE complaints ADD COLUMN address_directions TEXT NULL AFTER address_landmark',
    'SELECT ''address_directions already exists'' AS info'
);
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

