-- =====================================================================
--  HRMS - Human Resource Management System (PHP / MySQL edition)
--  Inspired by Horilla HRMS, rebuilt for XAMPP (MySQL / MariaDB).
--
--  Import via phpMyAdmin  OR  from a terminal:
--      C:\xampp\mysql\bin\mysql.exe -u root < database.sql
--
--  Seeded accounts (username / password):
--      user     / superadmin   (superadmin)
--      cauilan  / cauilan      (hr_manager)
--      capillo  / capillo      (employee)
--      mariano  / mariano      (employee)
--      verano   / verano       (employee)
--      minowa   / minowa       (employee)
--  Display names, email, phone and address are stored on the user accounts.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS hrms_main
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE hrms_main;

SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------- users
CREATE TABLE IF NOT EXISTS roles (
  role_key   VARCHAR(40)  NOT NULL PRIMARY KEY,
  name       VARCHAR(60)  NOT NULL,
  is_system  TINYINT(1)   NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL,
  updated_at DATETIME     NOT NULL,
  UNIQUE KEY uq_roles_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_key       VARCHAR(40) NOT NULL,
  permission_key VARCHAR(80) NOT NULL,
  PRIMARY KEY (role_key, permission_key),
  CONSTRAINT fk_role_permission_role FOREIGN KEY (role_key)
    REFERENCES roles(role_key) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id          CHAR(36)     NOT NULL PRIMARY KEY,
  username    VARCHAR(100) NOT NULL,
  password    VARCHAR(255) NOT NULL,
  name        VARCHAR(150) NOT NULL,
  email       VARCHAR(150) NOT NULL DEFAULT '',
  phone       VARCHAR(60)  NOT NULL DEFAULT '',
  address     VARCHAR(255) NOT NULL DEFAULT '',
  role        VARCHAR(40)  NOT NULL,
  employee_id CHAR(36)     NULL DEFAULT NULL,
  token_epoch INT          NOT NULL DEFAULT 0,
  active      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  DATETIME     NOT NULL,
  updated_at  DATETIME     NOT NULL,
  UNIQUE KEY uq_users_username (username),
  INDEX idx_users_role (role)
) ENGINE=InnoDB;

-- ------------------------------------------------------- org structure
CREATE TABLE IF NOT EXISTS branches (
  id          CHAR(36)     NOT NULL PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  code        VARCHAR(30)  NULL DEFAULT NULL,
  address     TEXT         NULL,
  created_at  DATETIME     NOT NULL,
  UNIQUE KEY uq_branches_name (name),
  UNIQUE KEY uq_branches_code (code)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS departments (
  id          CHAR(36)     NOT NULL PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  manager_id  CHAR(36)     NULL DEFAULT NULL,
  description TEXT         NULL,
  created_at  DATETIME     NOT NULL,
  UNIQUE KEY uq_departments_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS positions (
  id            CHAR(36)     NOT NULL PRIMARY KEY,
  title         VARCHAR(120) NOT NULL,
  department_id CHAR(36)     NULL DEFAULT NULL,
  description   TEXT         NULL,
  created_at    DATETIME     NOT NULL,
  INDEX idx_positions_department (department_id),
  CONSTRAINT fk_positions_department FOREIGN KEY (department_id)
    REFERENCES departments(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS employees (
  id              CHAR(36)      NOT NULL PRIMARY KEY,
  emp_code        VARCHAR(30)   NOT NULL,
  first_name      VARCHAR(80)   NOT NULL,
  middle_name     VARCHAR(80)   NOT NULL DEFAULT '',
  last_name       VARCHAR(80)   NOT NULL,
  email           VARCHAR(150)  NOT NULL,
  phone           VARCHAR(40)   NOT NULL DEFAULT '',
  gender          VARCHAR(20)   NOT NULL DEFAULT '',
  dob             DATE          NULL DEFAULT NULL,
  address         TEXT          NULL,
  department_id   CHAR(36)      NULL DEFAULT NULL,
  position_id     CHAR(36)      NULL DEFAULT NULL,
  branch_id       CHAR(36)      NULL DEFAULT NULL,
  manager_id      CHAR(36)      NULL DEFAULT NULL,
  hire_date       DATE          NULL DEFAULT NULL,
  employment_type VARCHAR(30)   NOT NULL DEFAULT 'Full-time',
  status          VARCHAR(30)   NOT NULL DEFAULT 'Active',
  basic_salary    DECIMAL(12,2) NOT NULL DEFAULT 0,
  photo           VARCHAR(255)  NOT NULL DEFAULT '',
  created_at      DATETIME      NOT NULL,
  updated_at      DATETIME      NOT NULL,
  UNIQUE KEY uq_employees_code (emp_code),
  INDEX idx_employees_email (email),
  INDEX idx_employees_department (department_id),
  INDEX idx_employees_position (position_id),
  INDEX idx_employees_branch (branch_id),
  INDEX idx_employees_status (status),
  INDEX idx_employees_sort_name (last_name, first_name),
  CONSTRAINT fk_employees_department FOREIGN KEY (department_id)
    REFERENCES departments(id) ON DELETE SET NULL,
  CONSTRAINT fk_employees_position FOREIGN KEY (position_id)
    REFERENCES positions(id) ON DELETE SET NULL,
  CONSTRAINT fk_employees_branch FOREIGN KEY (branch_id)
    REFERENCES branches(id) ON DELETE SET NULL,
  CONSTRAINT fk_employees_manager FOREIGN KEY (manager_id)
    REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------- attendance
CREATE TABLE IF NOT EXISTS attendance (
  id          CHAR(36)     NOT NULL PRIMARY KEY,
  employee_id CHAR(36)     NOT NULL,
  work_date   DATE         NOT NULL,
  time_in     DATETIME     NULL DEFAULT NULL,
  lunch_out   DATETIME     NULL DEFAULT NULL,
  lunch_in    DATETIME     NULL DEFAULT NULL,
  coffee_out  DATETIME     NULL DEFAULT NULL,
  coffee_in   DATETIME     NULL DEFAULT NULL,
  time_out    DATETIME     NULL DEFAULT NULL,
  status      VARCHAR(20)  NOT NULL DEFAULT 'Present',
  note        VARCHAR(255) NOT NULL DEFAULT '',
  created_at  DATETIME     NOT NULL,
  updated_at  DATETIME     NOT NULL,
  UNIQUE KEY uq_attendance_day (employee_id, work_date),
  INDEX idx_attendance_date (work_date),
  CONSTRAINT fk_attendance_employee FOREIGN KEY (employee_id)
    REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------- leave
CREATE TABLE IF NOT EXISTS leave_types (
  id            CHAR(36)     NOT NULL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  days_per_year INT          NOT NULL DEFAULT 0,
  paid          TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME     NOT NULL,
  UNIQUE KEY uq_leave_types_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS leave_requests (
  id            CHAR(36)     NOT NULL PRIMARY KEY,
  employee_id   CHAR(36)     NOT NULL,
  leave_type_id CHAR(36)     NOT NULL,
  start_date    DATE         NOT NULL,
  end_date      DATE         NOT NULL,
  days          DECIMAL(5,1) NOT NULL DEFAULT 1,
  reason        TEXT         NULL,
  status        VARCHAR(20)  NOT NULL DEFAULT 'Pending',
  decided_by    CHAR(36)     NULL DEFAULT NULL,
  decided_at    DATETIME     NULL DEFAULT NULL,
  created_at    DATETIME     NOT NULL,
  INDEX idx_leave_employee (employee_id),
  INDEX idx_leave_status (status),
  CONSTRAINT fk_leave_employee FOREIGN KEY (employee_id)
    REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_leave_type FOREIGN KEY (leave_type_id)
    REFERENCES leave_types(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- -------------------------------------------------------------- payroll
CREATE TABLE IF NOT EXISTS payroll_periods (
  id         CHAR(36)     NOT NULL PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,
  start_date DATE         NOT NULL,
  end_date   DATE         NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'Draft',
  created_at DATETIME     NOT NULL,
  UNIQUE KEY uq_payroll_period_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payslips (
  id               CHAR(36)      NOT NULL PRIMARY KEY,
  period_id        CHAR(36)      NOT NULL,
  employee_id      CHAR(36)      NOT NULL,
  basic_pay        DECIMAL(12,2) NOT NULL DEFAULT 0,
  allowances       DECIMAL(12,2) NOT NULL DEFAULT 0,
  ot_hours         DECIMAL(8,2)  NOT NULL DEFAULT 0,
  overtime_pay     DECIMAL(12,2) NOT NULL DEFAULT 0,
  sss              DECIMAL(12,2) NOT NULL DEFAULT 0,
  philhealth       DECIMAL(12,2) NOT NULL DEFAULT 0,
  pagibig          DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax              DECIMAL(12,2) NOT NULL DEFAULT 0,
  other_deductions DECIMAL(12,2) NOT NULL DEFAULT 0,
  component_earnings DECIMAL(12,2) NOT NULL DEFAULT 0,
  loan_deductions  DECIMAL(12,2) NOT NULL DEFAULT 0,
  net_pay          DECIMAL(12,2) NOT NULL DEFAULT 0,
  status           VARCHAR(20)   NOT NULL DEFAULT 'Draft',
  created_at       DATETIME      NOT NULL,
  updated_at       DATETIME      NOT NULL,
  UNIQUE KEY uq_payslip_period_employee (period_id, employee_id),
  INDEX idx_payslips_employee (employee_id),
  CONSTRAINT fk_payslip_period FOREIGN KEY (period_id)
    REFERENCES payroll_periods(id) ON DELETE CASCADE,
  CONSTRAINT fk_payslip_employee FOREIGN KEY (employee_id)
    REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------- system
CREATE TABLE IF NOT EXISTS settings (
  skey   VARCHAR(80) NOT NULL PRIMARY KEY,
  svalue TEXT        NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS activity_log (
  id         BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    CHAR(36)    NULL DEFAULT NULL,
  username   VARCHAR(100) NOT NULL DEFAULT '',
  action     VARCHAR(80)  NOT NULL,
  detail     VARCHAR(500) NOT NULL DEFAULT '',
  ip         VARCHAR(60)  NOT NULL DEFAULT '',
  created_at DATETIME     NOT NULL,
  INDEX idx_log_created (created_at),
  INDEX idx_log_action (action)
) ENGINE=InnoDB;

-- Sign-in limiting, long-term history and IP blocks (Superadmin > Security).
CREATE TABLE IF NOT EXISTS login_attempts (
  username   VARCHAR(100) NOT NULL,
  ip         VARCHAR(64)  NOT NULL,
  fails      INT          NOT NULL DEFAULT 0,
  first_fail BIGINT       NOT NULL,
  last_fail  BIGINT       NOT NULL,
  PRIMARY KEY (username, ip),
  INDEX idx_login_last_fail (last_fail)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_attempt_history (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  username     VARCHAR(100) NOT NULL,
  ip           VARCHAR(64)  NOT NULL,
  attempted_at DATETIME     NOT NULL,
  outcome      VARCHAR(12)  NOT NULL DEFAULT 'failed',
  INDEX idx_login_history_time (attempted_at, id),
  INDEX idx_login_history_user_time (username, attempted_at, id),
  INDEX idx_login_history_ip_time (ip, attempted_at, id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ip_blocks (
  ip            VARCHAR(64)  NOT NULL PRIMARY KEY,
  reason        VARCHAR(255) NOT NULL DEFAULT '',
  blocked_by    VARCHAR(100) NOT NULL DEFAULT '',
  created_at    DATETIME     NOT NULL,
  blocked_until BIGINT       NULL DEFAULT NULL,
  INDEX idx_ip_blocks_until (blocked_until)
) ENGINE=InnoDB;

-- Short-window throttle for writes (password changes use a stricter bucket).
CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket        VARCHAR(180) NOT NULL PRIMARY KEY,
  hits          INT          NOT NULL DEFAULT 0,
  window_start  BIGINT       NOT NULL,
  blocked_until BIGINT       NULL DEFAULT NULL,
  INDEX idx_rate_window (window_start)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
--  SEED DATA
-- =====================================================================
INSERT IGNORE INTO roles (role_key, name, is_system, created_at, updated_at) VALUES
  ('superadmin', 'Superadmin', 1, NOW(), NOW()),
  ('hr_manager', 'HR Manager', 1, NOW(), NOW()),
  ('manager',    'Manager',    1, NOW(), NOW()),
  ('employee',   'Employee',   1, NOW(), NOW());

-- superadmin -> everything
INSERT IGNORE INTO role_permissions (role_key, permission_key)
SELECT 'superadmin', p.key FROM (
  SELECT 'dashboard.view' AS `key` UNION ALL
  SELECT 'employees.view' UNION ALL SELECT 'employees.create' UNION ALL
  SELECT 'employees.edit' UNION ALL SELECT 'employees.delete' UNION ALL
  SELECT 'departments.view' UNION ALL SELECT 'departments.manage' UNION ALL
  SELECT 'attendance.view' UNION ALL SELECT 'attendance.manage' UNION ALL
  SELECT 'leave.view' UNION ALL SELECT 'leave.manage' UNION ALL
  SELECT 'leave.approve' UNION ALL SELECT 'payroll.view' UNION ALL
  SELECT 'payroll.manage' UNION ALL SELECT 'reports.view' UNION ALL
  SELECT 'users.manage' UNION ALL SELECT 'audit.view' UNION ALL
  SELECT 'settings.manage'
) p;

-- hr_manager -> everything except account management
INSERT IGNORE INTO role_permissions (role_key, permission_key)
SELECT 'hr_manager', p.key FROM (
  SELECT 'dashboard.view' AS `key` UNION ALL
  SELECT 'employees.view' UNION ALL SELECT 'employees.create' UNION ALL
  SELECT 'employees.edit' UNION ALL SELECT 'employees.delete' UNION ALL
  SELECT 'departments.view' UNION ALL SELECT 'departments.manage' UNION ALL
  SELECT 'attendance.view' UNION ALL SELECT 'attendance.manage' UNION ALL
  SELECT 'leave.view' UNION ALL SELECT 'leave.manage' UNION ALL
  SELECT 'leave.approve' UNION ALL SELECT 'payroll.view' UNION ALL
  SELECT 'payroll.manage' UNION ALL SELECT 'reports.view' UNION ALL
  SELECT 'audit.view' UNION ALL SELECT 'settings.manage'
) p;

-- manager -> team level
INSERT IGNORE INTO role_permissions (role_key, permission_key) VALUES
  ('manager', 'dashboard.view'),
  ('manager', 'employees.view'),
  ('manager', 'departments.view'),
  ('manager', 'attendance.view'),
  ('manager', 'attendance.manage'),
  ('manager', 'leave.view'),
  ('manager', 'leave.approve'),
  ('manager', 'reports.view');

-- employee -> self service
INSERT IGNORE INTO role_permissions (role_key, permission_key) VALUES
  ('employee', 'dashboard.view'),
  ('employee', 'employees.view'),
  ('employee', 'departments.view'),
  ('employee', 'attendance.view'),
  ('employee', 'leave.view'),
  ('employee', 'payroll.view');

INSERT IGNORE INTO branches (id, name, code, address, created_at) VALUES
  ('b0000000-0000-4000-8000-000000000001', 'Sta. Rosa Prime', 'SR-PRIME',
   'Vista Mall, Santa Rosa – Tagaytay Rd, City of Santa Rosa, Laguna 4026', NOW()),
  ('b0000000-0000-4000-8000-000000000002', 'Cabuyao Branch', 'CAB',
   'Cabuyao, Laguna', NOW()),
  ('b0000000-0000-4000-8000-000000000003', 'Calamba Branch', 'CAL',
   'Calamba, Laguna', NOW());

INSERT IGNORE INTO departments (id, name, manager_id, description, created_at) VALUES
  ('d0000000-0000-4000-8000-000000000001', 'Human Resources', NULL,
   'People operations, hiring, payroll and employee relations.', NOW()),
  ('d0000000-0000-4000-8000-000000000002', 'Information Technology', NULL,
   'Software development, infrastructure and support.', NOW()),
  ('d0000000-0000-4000-8000-000000000003', 'Finance', NULL,
   'Accounting, treasury and financial reporting.', NOW()),
  ('d0000000-0000-4000-8000-000000000004', 'Operations', NULL,
   'Day to day business operations and logistics.', NOW());

INSERT IGNORE INTO positions (id, title, department_id, description, created_at) VALUES
  ('f0000000-0000-4000-8000-000000000001', 'HR Manager',
   'd0000000-0000-4000-8000-000000000001', 'Leads the HR department.', NOW()),
  ('f0000000-0000-4000-8000-000000000002', 'Operations Staff',
   'd0000000-0000-4000-8000-000000000004', 'Handles day-to-day operations.', NOW()),
  ('f0000000-0000-4000-8000-000000000003', 'Inventory Specialist',
   'd0000000-0000-4000-8000-000000000004', 'Manages stock and supplies.', NOW()),
  ('f0000000-0000-4000-8000-000000000004', 'Customer Service Representative',
   'd0000000-0000-4000-8000-000000000004', 'Supports customers and walk-ins.', NOW()),
  ('f0000000-0000-4000-8000-000000000005', 'HR Staff',
   'd0000000-0000-4000-8000-000000000001', 'Supports HR administration.', NOW());

-- Employee records match the seeded user accounts. Contact fields are left
-- blank where no contact detail is available.
INSERT IGNORE INTO employees
  (id, emp_code, first_name, middle_name, last_name, email, phone, gender, dob,
   address, department_id, position_id, branch_id, manager_id, hire_date,
   employment_type, status, basic_salary, created_at, updated_at)
VALUES
  ('e0000000-0000-4000-8000-000000000001', 'EMP-0001', 'Cauilan', 'Mike', 'Lister',
   '', '', '', NULL,
   NULL, 'd0000000-0000-4000-8000-000000000001',
   'f0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001',
   NULL, NULL, 'Full-time', 'Active', 0.00, NOW(), NOW()),
  ('e0000000-0000-4000-8000-000000000002', 'EMP-0002', 'Capillo', '', 'Amado',
   '', '', '', NULL,
   NULL, 'd0000000-0000-4000-8000-000000000004',
   'f0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002',
   'e0000000-0000-4000-8000-000000000001', NULL, 'Full-time', 'Active', 0.00, NOW(), NOW()),
  ('e0000000-0000-4000-8000-000000000003', 'EMP-0003', 'Mariano', '', 'Raven',
   '', '', '', NULL,
   NULL, 'd0000000-0000-4000-8000-000000000004',
   'f0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000002',
   'e0000000-0000-4000-8000-000000000001', NULL, 'Full-time', 'Active', 0.00, NOW(), NOW()),
  ('e0000000-0000-4000-8000-000000000004', 'EMP-0004', 'Welbert', 'B.', 'Verano',
   'welbertverano123.wv@gmail.com', '09916989583', '', NULL,
   'Brgy. Mamatid, Cabuyao, Laguna', 'd0000000-0000-4000-8000-000000000004',
   'f0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001',
   'e0000000-0000-4000-8000-000000000001', NULL, 'Full-time', 'Active', 0.00, NOW(), NOW()),
  ('e0000000-0000-4000-8000-000000000005', 'EMP-0005', 'Aiko', 'C.', 'Minowa',
   'aikominowa@gmail.com', '09164693842', '', NULL,
   'Calamba, Laguna', 'd0000000-0000-4000-8000-000000000001',
   'f0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000003',
   'e0000000-0000-4000-8000-000000000001', NULL, 'Full-time', 'Active', 0.00, NOW(), NOW());

--  Seed accounts with bcrypt password hashes.
INSERT IGNORE INTO users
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
   'e0000000-0000-4000-8000-000000000005', 0, 1, NOW(), NOW());

INSERT IGNORE INTO leave_types (id, name, days_per_year, paid, created_at) VALUES
  ('b0000000-0000-4000-8000-000000000001', 'Vacation Leave', 15, 1, NOW()),
  ('b0000000-0000-4000-8000-000000000002', 'Sick Leave', 10, 1, NOW()),
  ('b0000000-0000-4000-8000-000000000003', 'Emergency Leave', 5, 1, NOW()),
  ('b0000000-0000-4000-8000-000000000004', 'Unpaid Leave', 0, 0, NOW());

INSERT IGNORE INTO attendance
  (id, employee_id, work_date, time_in, time_out, status, note, created_at, updated_at)
VALUES
  (UUID(), 'e0000000-0000-4000-8000-000000000001', CURDATE(),
   CONCAT(CURDATE(), ' 09:02:00'), NULL, 'Present', '', NOW(), NOW()),
  (UUID(), 'e0000000-0000-4000-8000-000000000002', CURDATE(),
   CONCAT(CURDATE(), ' 08:55:00'), NULL, 'Present', '', NOW(), NOW()),
  (UUID(), 'e0000000-0000-4000-8000-000000000003', CURDATE(),
   CONCAT(CURDATE(), ' 09:20:00'), NULL, 'Late', 'Traffic', NOW(), NOW()),
  (UUID(), 'e0000000-0000-4000-8000-000000000004', CURDATE(),
   CONCAT(CURDATE(), ' 08:48:00'), NULL, 'Present', '', NOW(), NOW()),
  (UUID(), 'e0000000-0000-4000-8000-000000000005', CURDATE(),
   CONCAT(CURDATE(), ' 09:01:00'), NULL, 'Present', '', NOW(), NOW());

INSERT IGNORE INTO leave_requests
  (id, employee_id, leave_type_id, start_date, end_date, days, reason, status, created_at)
VALUES
  ('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002',
   'b0000000-0000-4000-8000-000000000001', DATE_ADD(CURDATE(), INTERVAL 7 DAY),
   DATE_ADD(CURDATE(), INTERVAL 8 DAY), 2, 'Family trip', 'Pending', NOW());

INSERT IGNORE INTO payroll_periods (id, name, start_date, end_date, status, created_at) VALUES
  ('90000000-0000-4000-8000-000000000001', 'December 2026 - 1st cut-off',
   '2026-12-01', '2026-12-15', 'Draft', NOW());

INSERT IGNORE INTO settings (skey, svalue) VALUES
  ('company_name', 'Fightyard HRMS'),
  ('company_address', 'Vista Mall, Santa Rosa – Tagaytay Rd, City of Santa Rosa, Laguna 4026'),
  ('company_email', ''),
  ('currency', 'PHP'),
  ('work_start', '09:00'),
  ('work_end', '18:00'),
  ('late_grace_minutes', '15'),
  -- Payroll rates based on the current PH tables (SSS 2024-006, PhilHealth 5%,
  -- Pag-IBIG Circular 460, BIR RR 11-2018 Annex E).
  ('daily_rate', '0'),
  ('ot_rate_per_hour', '0'),
  ('overtime_rate', '1.25'),
  ('philhealth_rate', '0.025'),
  ('philhealth_floor', '10000'),
  ('philhealth_ceiling', '100000'),
  ('pagibig_rate', '0.02'),
  ('pagibig_cap', '200'),
  ('pagibig_low_threshold', '1500'),
  ('sss_rate', '0.05'),
  ('tax_exempt_threshold', '20833');

INSERT IGNORE INTO activity_log (user_id, username, action, detail, ip, created_at)
VALUES (NULL, 'system', 'install', 'Database seeded', '127.0.0.1', NOW());

-- ---------------------------------------------------------------------------
-- Expanded HR features: government IDs / 201 files, holidays, shifts, leave
-- rules, payroll components, loans, recruitment, onboarding, performance,
-- training, assets, notifications and events. Safe to re-run.
-- ---------------------------------------------------------------------------
ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS tin            VARCHAR(40)  NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS sss_no         VARCHAR(40)  NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS philhealth_no  VARCHAR(40)  NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS pagibig_no     VARCHAR(40)  NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS civil_status   VARCHAR(30)  NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS citizenship    VARCHAR(60)  NOT NULL DEFAULT 'Filipino',
  ADD COLUMN IF NOT EXISTS emergency_name VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS emergency_relation VARCHAR(60) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS emergency_phone VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS shift_id       CHAR(36) NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS archived_at    DATETIME NULL DEFAULT NULL;

CREATE TABLE IF NOT EXISTS employee_documents (
  id            CHAR(36) NOT NULL PRIMARY KEY,
  employee_id   CHAR(36) NOT NULL,
  doc_type      VARCHAR(80)  NOT NULL,
  doc_number    VARCHAR(100) NOT NULL DEFAULT '',
  title         VARCHAR(180) NOT NULL,
  issue_date    DATE NULL DEFAULT NULL,
  expiry_date   DATE NULL DEFAULT NULL,
  file_name     VARCHAR(255) NOT NULL DEFAULT '',
  file_mime     VARCHAR(120) NOT NULL DEFAULT '',
  file_data     LONGBLOB NULL,
  notes         TEXT,
  created_at    DATETIME NOT NULL,
  INDEX idx_docs_employee (employee_id),
  INDEX idx_docs_expiry (expiry_date),
  CONSTRAINT fk_docs_employee FOREIGN KEY (employee_id)
    REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS holidays (
  id           CHAR(36) NOT NULL PRIMARY KEY,
  holiday_date DATE NOT NULL,
  name         VARCHAR(180) NOT NULL,
  kind         VARCHAR(40) NOT NULL DEFAULT 'Regular Holiday',
  recurring    TINYINT(1) NOT NULL DEFAULT 0,
  created_at   DATETIME NOT NULL,
  UNIQUE KEY uq_holidays_date (holiday_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS shifts (
  id            CHAR(36) NOT NULL PRIMARY KEY,
  name          VARCHAR(80) NOT NULL,
  time_in       VARCHAR(5) NOT NULL,
  lunch_out     VARCHAR(5) NOT NULL DEFAULT '',
  lunch_in      VARCHAR(5) NOT NULL DEFAULT '',
  time_out      VARCHAR(5) NOT NULL,
  grace_minutes INT NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL,
  UNIQUE KEY uq_shifts_name (name)
) ENGINE=InnoDB;

SET @fk_exists := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND CONSTRAINT_NAME = 'fk_employees_shift'
);
SET @sql := IF(@fk_exists = 0,
  'ALTER TABLE employees ADD CONSTRAINT fk_employees_shift FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

ALTER TABLE leave_types
  ADD COLUMN IF NOT EXISTS carry_over       TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_carry_days   DECIMAL(6,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS expiry_months    INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS exclude_holidays TINYINT(1) NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS leave_adjustments (
  id            CHAR(36) NOT NULL PRIMARY KEY,
  employee_id   CHAR(36) NOT NULL,
  leave_type_id CHAR(36) NOT NULL,
  days          DECIMAL(6,2) NOT NULL,
  reason        VARCHAR(255) NOT NULL DEFAULT '',
  created_by    VARCHAR(120) NOT NULL DEFAULT '',
  created_at    DATETIME NOT NULL,
  INDEX idx_adj_employee (employee_id),
  CONSTRAINT fk_adj_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_adj_type FOREIGN KEY (leave_type_id) REFERENCES leave_types(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS salary_components (
  id             CHAR(36) NOT NULL PRIMARY KEY,
  name           VARCHAR(120) NOT NULL,
  kind           VARCHAR(20) NOT NULL DEFAULT 'earning',
  default_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  is_statutory   TINYINT(1) NOT NULL DEFAULT 0,
  active         TINYINT(1) NOT NULL DEFAULT 1,
  created_at     DATETIME NOT NULL,
  UNIQUE KEY uq_components_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS employee_components (
  id            CHAR(36) NOT NULL PRIMARY KEY,
  employee_id   CHAR(36) NOT NULL,
  component_id  CHAR(36) NOT NULL,
  amount        DECIMAL(12,2) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_emp_component (employee_id, component_id),
  CONSTRAINT fk_ec_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_ec_component FOREIGN KEY (component_id) REFERENCES salary_components(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS employee_loans (
  id             CHAR(36) NOT NULL PRIMARY KEY,
  employee_id    CHAR(36) NOT NULL,
  kind           VARCHAR(20) NOT NULL DEFAULT 'loan',
  reference_no   VARCHAR(60) NOT NULL DEFAULT '',
  principal      DECIMAL(12,2) NOT NULL DEFAULT 0,
  amortization   DECIMAL(12,2) NOT NULL DEFAULT 0,
  remaining      DECIMAL(12,2) NOT NULL DEFAULT 0,
  start_date     DATE NULL DEFAULT NULL,
  status         VARCHAR(20) NOT NULL DEFAULT 'Active',
  notes          TEXT,
  created_at     DATETIME NOT NULL,
  INDEX idx_loans_employee (employee_id),
  CONSTRAINT fk_loans_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS jobs (
  id              CHAR(36) NOT NULL PRIMARY KEY,
  title           VARCHAR(180) NOT NULL,
  department_id   CHAR(36) NULL,
  branch_id       CHAR(36) NULL,
  location        VARCHAR(120) NOT NULL DEFAULT '',
  employment_type VARCHAR(30) NOT NULL DEFAULT 'Full-time',
  salary_min      DECIMAL(12,2) NOT NULL DEFAULT 0,
  salary_max      DECIMAL(12,2) NOT NULL DEFAULT 0,
  description     TEXT,
  status          VARCHAR(20) NOT NULL DEFAULT 'Open',
  published_at    DATE NULL,
  created_at      DATETIME NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS candidates (
  id          CHAR(36) NOT NULL PRIMARY KEY,
  job_id      CHAR(36) NULL,
  first_name  VARCHAR(80) NOT NULL,
  last_name   VARCHAR(80) NOT NULL,
  email       VARCHAR(150) NOT NULL DEFAULT '',
  phone       VARCHAR(40) NOT NULL DEFAULT '',
  source      VARCHAR(60) NOT NULL DEFAULT '',
  stage       VARCHAR(40) NOT NULL DEFAULT 'Applied',
  rating      TINYINT NOT NULL DEFAULT 0,
  notes       TEXT,
  created_at  DATETIME NOT NULL,
  INDEX idx_candidates_job (job_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS onboarding_tasks (
  id           CHAR(36) NOT NULL PRIMARY KEY,
  employee_id  CHAR(36) NOT NULL,
  title        VARCHAR(180) NOT NULL,
  due_date     DATE NULL,
  status       VARCHAR(20) NOT NULL DEFAULT 'Pending',
  completed_at DATETIME NULL,
  created_at   DATETIME NOT NULL,
  INDEX idx_onboard_employee (employee_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS performance_reviews (
  id           CHAR(36) NOT NULL PRIMARY KEY,
  employee_id  CHAR(36) NOT NULL,
  period       VARCHAR(60) NOT NULL,
  reviewer_id  CHAR(36) NULL,
  score        DECIMAL(5,2) NOT NULL DEFAULT 0,
  goals        TEXT,
  strengths    TEXT,
  improvements TEXT,
  status       VARCHAR(20) NOT NULL DEFAULT 'Draft',
  reviewed_at  DATETIME NULL,
  created_at   DATETIME NOT NULL,
  INDEX idx_reviews_employee (employee_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS trainings (
  id          CHAR(36) NOT NULL PRIMARY KEY,
  employee_id CHAR(36) NOT NULL,
  title       VARCHAR(180) NOT NULL,
  provider    VARCHAR(120) NOT NULL DEFAULT '',
  start_date  DATE NULL,
  end_date    DATE NULL,
  hours       DECIMAL(6,2) NOT NULL DEFAULT 0,
  status      VARCHAR(20) NOT NULL DEFAULT 'Planned',
  INDEX idx_train_employee (employee_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS assets (
  id           CHAR(36) NOT NULL PRIMARY KEY,
  asset_code   VARCHAR(60) NOT NULL,
  name         VARCHAR(180) NOT NULL,
  category     VARCHAR(60) NOT NULL DEFAULT '',
  brand        VARCHAR(80) NOT NULL DEFAULT '',
  serial_no    VARCHAR(100) NOT NULL DEFAULT '',
  assigned_to  CHAR(36) NULL,
  branch_id    CHAR(36) NULL,
  status       VARCHAR(20) NOT NULL DEFAULT 'Available',
  acquired_date DATE NULL,
  notes        TEXT,
  created_at   DATETIME NOT NULL,
  UNIQUE KEY uq_assets_code (asset_code)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id         CHAR(36) NOT NULL PRIMARY KEY,
  user_id    CHAR(36) NOT NULL,
  title      VARCHAR(180) NOT NULL,
  body       TEXT,
  link       VARCHAR(120) NOT NULL DEFAULT '',
  read_at    DATETIME NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_notif_user (user_id, read_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS events (
  id          CHAR(36) NOT NULL PRIMARY KEY,
  title       VARCHAR(180) NOT NULL,
  event_date  DATE NOT NULL,
  end_date    DATE NULL,
  kind        VARCHAR(40) NOT NULL DEFAULT 'Company',
  description TEXT,
  branch_id   CHAR(36) NULL,
  created_at  DATETIME NOT NULL
) ENGINE=InnoDB;

INSERT INTO shifts (id, name, time_in, lunch_out, lunch_in, time_out, grace_minutes, created_at)
SELECT UUID(), 'Default 8-5', '08:00', '12:00', '13:00', '17:00', 10, NOW()
WHERE NOT EXISTS (SELECT 1 FROM shifts WHERE name = 'Default 8-5');
