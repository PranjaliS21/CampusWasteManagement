-- ==============================================================================
-- CampusCare Dedicated Application Database User Creation Script
-- Creates dedicated user 'campus_user' with minimum necessary privileges
-- Run this in MySQL Workbench or mysql CLI as root/admin
-- ==============================================================================

-- 1. Create the dedicated application user
CREATE USER IF NOT EXISTS 'campus_user'@'localhost' IDENTIFIED BY 'CampusPass@2026';

-- 2. Grant minimum required DML permissions on campus_db tables
GRANT SELECT, INSERT, UPDATE, DELETE ON campus_db.* TO 'campus_user'@'localhost';

-- 3. Flush privileges to apply changes immediately
FLUSH PRIVILEGES;

-- Verification query:
-- SHOW GRANTS FOR 'campus_user'@'localhost';

