-- =====================================================================
--  Refresh HRMS accounts and employee directory on an existing DB.
--  Run from the HRMS-Server folder:
--      C:\xampp\mysql\bin\mysql.exe -u root < tools\sync-accounts.sql
--
--  Safe to re-run. Keeps attendance, leave, payroll, roles, settings and
--  audit history. Replaces old demo logins and demo employee records with
--  the seeded accounts and their linked employee records.
-- =====================================================================

USE hrms_main;

-- Add contact columns to an older users table if they are missing.
SET @col_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email') = 0,
  'ALTER TABLE users ADD COLUMN email VARCHAR(150) NOT NULL DEFAULT '''' AFTER name', 'SELECT 1');
PREPARE col_stmt FROM @col_sql; EXECUTE col_stmt; DEALLOCATE PREPARE col_stmt;

SET @col_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'phone') = 0,
  'ALTER TABLE users ADD COLUMN phone VARCHAR(60) NOT NULL DEFAULT '''' AFTER email', 'SELECT 1');
PREPARE col_stmt FROM @col_sql; EXECUTE col_stmt; DEALLOCATE PREPARE col_stmt;

SET @col_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'address') = 0,
  'ALTER TABLE users ADD COLUMN address VARCHAR(255) NOT NULL DEFAULT '''' AFTER phone', 'SELECT 1');
PREPARE col_stmt FROM @col_sql; EXECUTE col_stmt; DEALLOCATE PREPARE col_stmt;

-- Several employees have no email, so email must not be globally unique.
SET @idx_sql = IF((SELECT COUNT(*) FROM information_schema.statistics
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND INDEX_NAME = 'uq_employees_email') > 0,
  'ALTER TABLE employees DROP INDEX uq_employees_email', 'SELECT 1');
PREPARE idx_stmt FROM @idx_sql; EXECUTE idx_stmt; DEALLOCATE PREPARE idx_stmt;

SET @idx_sql = IF((SELECT COUNT(*) FROM information_schema.statistics
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND INDEX_NAME = 'idx_employees_email') = 0,
  'ALTER TABLE employees ADD INDEX idx_employees_email (email)', 'SELECT 1');
PREPARE idx_stmt FROM @idx_sql; EXECUTE idx_stmt; DEALLOCATE PREPARE idx_stmt;

-- Remove the old demo logins.
DELETE FROM users WHERE username IN ('admin', 'hr', 'manager', 'employee');

-- Drop stale login records for renamed accounts.
DELETE FROM login_attempts
 WHERE username IN ('client', 'cashier', 'inventory', 'welbert', 'aiko');
DELETE FROM login_attempt_history
 WHERE username IN ('client', 'cashier', 'inventory', 'welbert', 'aiko');

-- Accounts use bcrypt password hashes.
INSERT INTO users
  (id, username, password, name, email, phone, address, role, employee_id,
   token_epoch, active, created_at, updated_at)
VALUES
  ('u1', 'user',
   '$2y$12$R4jab5BomNu28rBnsHvN8eAMAwgVKsskcYHnXoCNdrGu4Y9z37avG',
   'User', '', '', '', 'superadmin', NULL, 0, 1, NOW(), NOW()),
  ('u2', 'cauilan',
   '$2y$12$V.d1L5QqlCclmT7hccuRQeoEyj9MeFHhskDir2vs.bhFubva.C8eq',
   'Cauilan Mike Lister', '', '', '', 'hr_manager',
   'e0000000-0000-4000-8000-000000000001', 0, 1, NOW(), NOW()),
  ('u3', 'capillo',
   '$2y$12$d7aoUoszA4GN6c0iE3Mq6uHMrnX4cVIB6CzLR/TLzlfMH30Jl54pq',
   'Capillo Amado', '', '', '', 'employee',
   'e0000000-0000-4000-8000-000000000002', 0, 1, NOW(), NOW()),
  ('u4', 'mariano',
   '$2y$12$.bEry40anKajlYQyZ/5um.6Gz213oWBZnsGwV6EjN7JGr7RWZigSi',
   'Mariano Raven', '', '', '', 'employee',
   'e0000000-0000-4000-8000-000000000003', 0, 1, NOW(), NOW()),
  ('c1', 'verano',
   '$2y$12$8zVC92gjmSCGRu/vb85adu9Ru.Rd5M7v7ZWkgQIDHMx5IfexysOoe',
   'Verano Welbert B.', 'welbertverano123.wv@gmail.com', '09916989583',
   'Brgy. Mamatid, Cabuyao, Laguna', 'employee',
   'e0000000-0000-4000-8000-000000000004', 0, 1, NOW(), NOW()),
  ('c2', 'minowa',
   '$2y$12$7xRbJdHNOusSX1EU4yTgXuXY4IFKRb3vkGpwa0cXTFnXFgMsuQ.o.',
   'Minowa Aiko C.', 'aikominowa@gmail.com', '09164693842',
   'Calamba, Laguna', 'employee',
   'e0000000-0000-4000-8000-000000000005', 0, 1, NOW(), NOW())
ON DUPLICATE KEY UPDATE
  username = VALUES(username),
  password = VALUES(password),
  name = VALUES(name),
  email = VALUES(email),
  phone = VALUES(phone),
  address = VALUES(address),
  role = VALUES(role),
  employee_id = VALUES(employee_id),
  active = 1;

-- Position titles that fit the seeded employees.
INSERT INTO positions (id, title, department_id, description, created_at) VALUES
  ('f0000000-0000-4000-8000-000000000001', 'HR Manager',
   'd0000000-0000-4000-8000-000000000001', 'Leads the HR department.', NOW()),
  ('f0000000-0000-4000-8000-000000000002', 'Operations Staff',
   'd0000000-0000-4000-8000-000000000004', 'Handles day-to-day operations.', NOW()),
  ('f0000000-0000-4000-8000-000000000003', 'Inventory Specialist',
   'd0000000-0000-4000-8000-000000000004', 'Manages stock and supplies.', NOW()),
  ('f0000000-0000-4000-8000-000000000004', 'Customer Service Representative',
   'd0000000-0000-4000-8000-000000000004', 'Supports customers and walk-ins.', NOW()),
  ('f0000000-0000-4000-8000-000000000005', 'HR Staff',
   'd0000000-0000-4000-8000-000000000001', 'Supports HR administration.', NOW())
ON DUPLICATE KEY UPDATE
  title = VALUES(title),
  department_id = VALUES(department_id),
  description = VALUES(description);

-- Replace demo employee records with the people behind the seeded accounts.
-- Existing IDs are reused so attendance, leave and payroll history stays linked.
INSERT INTO employees
  (id, emp_code, first_name, middle_name, last_name, email, phone, gender, dob,
   address, department_id, position_id, manager_id, hire_date, employment_type,
   status, basic_salary, created_at, updated_at)
VALUES
  ('e0000000-0000-4000-8000-000000000001', 'EMP-0001', 'Cauilan', 'Mike', 'Lister',
   '', '', '', NULL,
   NULL, 'd0000000-0000-4000-8000-000000000001',
   'f0000000-0000-4000-8000-000000000001', NULL, NULL, 'Full-time',
   'Active', 0.00, NOW(), NOW()),
  ('e0000000-0000-4000-8000-000000000002', 'EMP-0002', 'Capillo', '', 'Amado',
   '', '', '', NULL,
   NULL, 'd0000000-0000-4000-8000-000000000004',
   'f0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001',
   NULL, 'Full-time', 'Active', 0.00, NOW(), NOW()),
  ('e0000000-0000-4000-8000-000000000003', 'EMP-0003', 'Mariano', '', 'Raven',
   '', '', '', NULL,
   NULL, 'd0000000-0000-4000-8000-000000000004',
   'f0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001',
   NULL, 'Full-time', 'Active', 0.00, NOW(), NOW()),
  ('e0000000-0000-4000-8000-000000000004', 'EMP-0004', 'Welbert', 'B.', 'Verano',
   'welbertverano123.wv@gmail.com', '09916989583', '', NULL,
   'Brgy. Mamatid, Cabuyao, Laguna', 'd0000000-0000-4000-8000-000000000004',
   'f0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001',
   NULL, 'Full-time', 'Active', 0.00, NOW(), NOW()),
  ('e0000000-0000-4000-8000-000000000005', 'EMP-0005', 'Aiko', 'C.', 'Minowa',
   'aikominowa@gmail.com', '09164693842', '', NULL,
   'Calamba, Laguna', 'd0000000-0000-4000-8000-000000000001',
   'f0000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000001',
   NULL, 'Full-time', 'Active', 0.00, NOW(), NOW())
ON DUPLICATE KEY UPDATE
  emp_code = VALUES(emp_code),
  first_name = VALUES(first_name),
  middle_name = VALUES(middle_name),
  last_name = VALUES(last_name),
  email = VALUES(email),
  phone = VALUES(phone),
  gender = VALUES(gender),
  dob = VALUES(dob),
  address = VALUES(address),
  department_id = VALUES(department_id),
  position_id = VALUES(position_id),
  manager_id = VALUES(manager_id),
  hire_date = VALUES(hire_date),
  employment_type = VALUES(employment_type),
  status = VALUES(status),
  basic_salary = VALUES(basic_salary),
  updated_at = NOW();

SELECT id, username, name, role, employee_id FROM users ORDER BY username;
SELECT emp_code, CONCAT(first_name, ' ', last_name) AS name, email, phone
FROM employees ORDER BY emp_code;
