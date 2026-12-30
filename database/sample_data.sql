-- ==============================================================================
-- CampusCare Seed Sample Data
-- Database: campus_db
-- Password for all demo accounts: Campus@123
-- Bcrypt Hash: $2b$12$LCBgP0pl.NVQ61JuWN28QeAmPJz.6Dz9vPVDvTIQ7WWZSjNMSFbkK
-- Safe to rerun (uses INSERT IGNORE / ON DUPLICATE KEY UPDATE)
-- ==============================================================================

USE campus_db;

-- ------------------------------------------------------------------------------
-- 1. USERS
-- ------------------------------------------------------------------------------
INSERT INTO users (id, name, email, password_hash, role, department, phone) VALUES
(1, 'Prof. S. Narayanan', 'admin@campuscare.edu', '$2b$12$LCBgP0pl.NVQ61JuWN28QeAmPJz.6Dz9vPVDvTIQ7WWZSjNMSFbkK', 'admin', 'Campus Estate Administration', '+91 98765 00001'),
(2, 'Arun Kumar', 'arun@campuscare.edu', '$2b$12$LCBgP0pl.NVQ61JuWN28QeAmPJz.6Dz9vPVDvTIQ7WWZSjNMSFbkK', 'staff', 'Electrical Works', '+91 98765 00002'),
(3, 'Rahul Sharma', 'student@campuscare.edu', '$2b$12$LCBgP0pl.NVQ61JuWN28QeAmPJz.6Dz9vPVDvTIQ7WWZSjNMSFbkK', 'student', 'Computer Science Dept', '+91 98765 00003'),
(4, 'Suresh Patel', 'suresh@campuscare.edu', '$2b$12$LCBgP0pl.NVQ61JuWN28QeAmPJz.6Dz9vPVDvTIQ7WWZSjNMSFbkK', 'staff', 'Plumbing Services', '+91 98765 00004'),
(5, 'Lakshmi Raman', 'lakshmi@campuscare.edu', '$2b$12$LCBgP0pl.NVQ61JuWN28QeAmPJz.6Dz9vPVDvTIQ7WWZSjNMSFbkK', 'staff', 'Carpentry & Civil', '+91 98765 00005'),
(6, 'Ravi Madhavan', 'ravi@campuscare.edu', '$2b$12$LCBgP0pl.NVQ61JuWN28QeAmPJz.6Dz9vPVDvTIQ7WWZSjNMSFbkK', 'staff', 'Campus Sanitation', '+91 98765 00006'),
(7, 'Pooja Verma', 'pooja.v@student.campuscare.edu', '$2b$12$LCBgP0pl.NVQ61JuWN28QeAmPJz.6Dz9vPVDvTIQ7WWZSjNMSFbkK', 'student', 'Mechanical Engineering', '+91 98765 00007'),
(8, 'Dr. Anita Desai', 'anita.faculty@campuscare.edu', '$2b$12$LCBgP0pl.NVQ61JuWN28QeAmPJz.6Dz9vPVDvTIQ7WWZSjNMSFbkK', 'student', 'Physics Department (Faculty)', '+91 98765 00008')
ON DUPLICATE KEY UPDATE name=VALUES(name), department=VALUES(department);

-- ------------------------------------------------------------------------------
-- 2. MAINTENANCE STAFF
-- ------------------------------------------------------------------------------
INSERT INTO maintenance_staff (id, user_id, name, email, phone, department, availability) VALUES
(1, 2, 'Arun Kumar', 'arun@campuscare.edu', '+91 98765 00002', 'Electrical Works', 'Available'),
(2, 4, 'Suresh Patel', 'suresh@campuscare.edu', '+91 98765 00004', 'Plumbing Services', 'Available'),
(3, 5, 'Lakshmi Raman', 'lakshmi@campuscare.edu', '+91 98765 00005', 'Carpentry & Civil', 'Busy'),
(4, 6, 'Ravi Madhavan', 'ravi@campuscare.edu', '+91 98765 00006', 'Campus Sanitation', 'Available'),
(5, NULL, 'Manoj Verma', 'manoj.v@campuscare.edu', '+91 98765 00009', 'General Maintenance', 'Available')
ON DUPLICATE KEY UPDATE availability=VALUES(availability), department=VALUES(department);

-- ------------------------------------------------------------------------------
-- 3. STAFF SKILLS
-- ------------------------------------------------------------------------------
INSERT IGNORE INTO staff_skills (staff_id, skill_name, proficiency_level) VALUES
(1, 'Electrical', 'Expert'),
(1, 'Inspection', 'Expert'),
(1, 'Wiring', 'Intermediate'),
(2, 'Plumbing', 'Expert'),
(2, 'Sanitation', 'Intermediate'),
(2, 'Pipe Fitting', 'Expert'),
(3, 'Carpentry', 'Expert'),
(3, 'Furniture', 'Expert'),
(3, 'Infrastructure', 'Intermediate'),
(4, 'Cleaning', 'Expert'),
(4, 'Waste Management', 'Expert'),
(4, 'Recycling', 'Intermediate'),
(5, 'General Maintenance', 'Intermediate'),
(5, 'Painting', 'Intermediate'),
(5, 'Welding', 'Basic');

-- ------------------------------------------------------------------------------
-- 4. COMPLAINTS
-- ------------------------------------------------------------------------------
INSERT INTO complaints (id, user_id, category, title, description, location, priority, status, created_at, resolved_at) VALUES
('CW001', 3, 'Furniture', 'Broken classroom bench and desk joint', 'The joint on the wooden desk is splintered and wobbles severely, making it unsafe for students during lectures.', 'Academic Block A - Room 204', 'Medium', 'In Progress', '2026-10-24 10:30:00', NULL),
('CW002', 7, 'Plumbing', 'Severe pipe water leakage in second-floor washroom', 'Water continuously gushing from main restroom inlet valve causing slippery corridor and wastage.', 'Mechanical Block - 2nd Floor Restroom', 'High', 'Under Review', '2026-10-25 08:15:00', NULL),
('CW003', 8, 'Electrical', 'Exposed live switchboard sparking when pressed', 'Switch plate is cracked with visible copper wiring sparking. Immediate safety hazard in study area.', 'Central Library - Reading Hall West', 'Critical', 'Assigned', '2026-10-25 14:45:00', NULL),
('CW004', 3, 'Waste', 'Overflowing compost dustbin attracting pests', 'Main bio-waste bin at food court exit has not been evacuated and is overflowing on pedestrian pathway.', 'Main Food Court / Canteen Exit', 'Low', 'Resolved', '2026-10-23 09:00:00', '2026-10-24 11:30:00'),
('CW005', 7, 'Infrastructure', 'Cracked glass window pane on corridor emergency door', 'Glass pane fractured diagonally due to heavy wind gust slam; shards risk falling on passersby.', 'Science Block - 1st Floor Hallway', 'Medium', 'Submitted', '2026-10-26 07:20:00', NULL)
ON DUPLICATE KEY UPDATE status=VALUES(status), priority=VALUES(priority);

-- ------------------------------------------------------------------------------
-- 5. MAINTENANCE TASKS
-- ------------------------------------------------------------------------------
INSERT INTO maintenance_tasks (id, complaint_id, staff_id, status, assigned_date, completion_date, work_notes) VALUES
(1, 'CW001', 3, 'In Progress', '2026-10-24', NULL, 'Inspected bench joints; requires steel L-brackets and replacement plywood seat.'),
(2, 'CW003', 1, 'Assigned', '2026-10-25', NULL, 'Power isolated on sub-breaker. Technician dispatched with replacement modular switchboard.'),
(3, 'CW004', 4, 'Resolved', '2026-10-23', '2026-10-24', 'Waste cleared, bin disinfected with lime powder, and dual heavy-duty liner installed.')
ON DUPLICATE KEY UPDATE status=VALUES(status), work_notes=VALUES(work_notes);

-- ------------------------------------------------------------------------------
-- 6. MAINTENANCE ITEMS (REPAIR & REPLACEMENT BREAKDOWN)
-- ------------------------------------------------------------------------------
INSERT INTO maintenance_items (id, task_id, item_name, quantity, action, estimated_cost, actual_cost, remarks, completion_date) VALUES
(1, 1, 'Heavy-duty steel corner brackets (4-pack)', 2, 'Repaired', 250.00, 220.00, 'Reinforced wooden support beams underneath desk', '2026-10-25'),
(2, 1, 'Marine plywood bench top (5x2 ft)', 1, 'Replaced', 1200.00, 1150.00, 'Fitted new smooth surfaced bench plank', '2026-10-25'),
(3, 2, 'Modular 16A safety switch and faceplate', 1, 'Pending', 180.00, 0.00, 'Awaiting afternoon library closure for installation', NULL),
(4, 3, 'Heavy-duty 120L biodegradable bin liners', 2, 'Disposed', 60.00, 60.00, 'Safely transferred organic refuse to campus composting unit', '2026-10-24')
ON DUPLICATE KEY UPDATE actual_cost=VALUES(actual_cost), action=VALUES(action);

-- ------------------------------------------------------------------------------
-- 7. COMPLAINT HISTORY
-- ------------------------------------------------------------------------------
INSERT INTO complaint_history (complaint_id, changed_by_user_id, action, previous_status, new_status, remarks, timestamp) VALUES
('CW001', 3, 'Created', NULL, 'Submitted', 'Initial complaint logged via student portal', '2026-10-24 10:30:00'),
('CW001', 1, 'Reviewed & Approved', 'Submitted', 'Approved', 'Priority confirmed as Medium by Campus Admin', '2026-10-24 11:15:00'),
('CW001', 1, 'Dispatched', 'Approved', 'In Progress', 'Assigned to Lakshmi Raman (Carpentry)', '2026-10-24 14:00:00'),
('CW003', 8, 'Created', NULL, 'Submitted', 'Reported sparking electrical hazard', '2026-10-25 14:45:00'),
('CW003', 1, 'Emergency Dispatch', 'Submitted', 'Assigned', 'Critical hazard flagged; assigned to Senior Electrician Arun Kumar', '2026-10-25 15:00:00'),
('CW004', 3, 'Created', NULL, 'Submitted', 'Waste overflow reported', '2026-10-23 09:00:00'),
('CW004', 6, 'Resolved', 'In Progress', 'Resolved', 'Cleaning completed by Sanitation Team', '2026-10-24 11:30:00');

-- ------------------------------------------------------------------------------
-- 8. NOTIFICATIONS
-- ------------------------------------------------------------------------------
INSERT INTO notifications (id, user_id, title, message, type, is_read, created_at) VALUES
(1, NULL, 'Critical Safety Alert', 'Complaint CW003: Exposed live switch sparking reported at Central Library West Wing.', 'alert', FALSE, '2026-10-25 14:50:00'),
(2, 2, 'New Task Assigned', 'You have been assigned maintenance task for Complaint CW003 at Central Library.', 'assignment', FALSE, '2026-10-25 15:00:00'),
(3, 3, 'Grievance Resolved', 'Complaint CW004 at Main Food Court has been resolved and waste cleared.', 'resolution', TRUE, '2026-10-24 11:35:00')
ON DUPLICATE KEY UPDATE is_read=VALUES(is_read);

