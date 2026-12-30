-- ==============================================================================
-- CampusCare Database Schema
-- Database Name: campus_db
-- Engine: MySQL Community Server 8.0+ / 9.0+ / 26.0+
-- ==============================================================================

CREATE DATABASE IF NOT EXISTS campus_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE campus_db;

-- ------------------------------------------------------------------------------
-- 1. USERS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'admin', 'staff') NOT NULL DEFAULT 'student',
  department VARCHAR(120) NULL,
  phone VARCHAR(20) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_email (email)
) ENGINE=InnoDB;

-- ------------------------------------------------------------------------------
-- 2. MAINTENANCE STAFF TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS maintenance_staff (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(20) NULL,
  department VARCHAR(120) NOT NULL DEFAULT 'General Maintenance',
  availability ENUM('Available', 'Busy', 'On Leave') NOT NULL DEFAULT 'Available',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_staff_availability (availability),
  CONSTRAINT fk_staff_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ------------------------------------------------------------------------------
-- 3. STAFF SKILLS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staff_skills (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id INT NOT NULL,
  skill_name VARCHAR(80) NOT NULL,
  proficiency_level ENUM('Basic', 'Intermediate', 'Expert') NOT NULL DEFAULT 'Intermediate',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_staff_skill (staff_id, skill_name),
  INDEX idx_skills_name (skill_name),
  CONSTRAINT fk_skills_staff FOREIGN KEY (staff_id) REFERENCES maintenance_staff(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------------------------
-- 4. COMPLAINTS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaints (
  id VARCHAR(20) PRIMARY KEY,
  user_id INT NOT NULL,
  category ENUM('Waste', 'Furniture', 'Electrical', 'Plumbing', 'Infrastructure', 'Other') NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  location VARCHAR(200) NOT NULL,
  custom_location VARCHAR(200) NULL,
  is_manual_address BOOLEAN NOT NULL DEFAULT FALSE,
  address_building VARCHAR(100) NULL,
  address_floor VARCHAR(50) NULL,
  address_room VARCHAR(50) NULL,
  address_landmark VARCHAR(150) NULL,
  address_directions TEXT NULL,
  photo_url VARCHAR(255) NULL,
  priority ENUM('Critical', 'High', 'Medium', 'Low') NOT NULL DEFAULT 'Medium',
  status ENUM('Submitted', 'Under Review', 'Approved', 'Assigned', 'In Progress', 'Resolved', 'Rejected') NOT NULL DEFAULT 'Submitted',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL,
  INDEX idx_complaints_category (category),
  INDEX idx_complaints_status (status),
  INDEX idx_complaints_priority (priority),
  INDEX idx_complaints_user (user_id),
  INDEX idx_complaints_created (created_at),
  CONSTRAINT fk_complaints_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ------------------------------------------------------------------------------
-- 5. MAINTENANCE TASKS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS maintenance_tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_id VARCHAR(20) NOT NULL,
  staff_id INT NOT NULL,
  status ENUM('Assigned', 'In Progress', 'Resolved', 'Cancelled') NOT NULL DEFAULT 'Assigned',
  assigned_date DATE NOT NULL,
  completion_date DATE NULL,
  work_notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tasks_complaint (complaint_id),
  INDEX idx_tasks_staff (staff_id),
  INDEX idx_tasks_status (status),
  CONSTRAINT fk_tasks_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_staff FOREIGN KEY (staff_id) REFERENCES maintenance_staff(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ------------------------------------------------------------------------------
-- 6. MAINTENANCE ITEMS (REPAIR & REPLACEMENT TRACKING)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS maintenance_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  task_id INT NOT NULL,
  item_name VARCHAR(150) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  action ENUM('Pending', 'Repaired', 'Replaced', 'Disposed', 'Not Required') NOT NULL DEFAULT 'Pending',
  estimated_cost DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  actual_cost DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  remarks VARCHAR(255) NULL,
  completion_date DATE NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_items_task (task_id),
  INDEX idx_items_action (action),
  CONSTRAINT fk_items_task FOREIGN KEY (task_id) REFERENCES maintenance_tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------------------------
-- 7. COMPLAINT HISTORY (AUDIT LOG)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_id VARCHAR(20) NOT NULL,
  changed_by_user_id INT NULL,
  action VARCHAR(100) NOT NULL,
  previous_status VARCHAR(50) NULL,
  new_status VARCHAR(50) NULL,
  remarks TEXT NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_history_complaint (complaint_id),
  CONSTRAINT fk_history_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_history_user FOREIGN KEY (changed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ------------------------------------------------------------------------------
-- 8. NOTIFICATIONS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  title VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  type ENUM('assignment', 'resolution', 'alert', 'info') NOT NULL DEFAULT 'info',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notifications_user (user_id),
  INDEX idx_notifications_read (is_read),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

