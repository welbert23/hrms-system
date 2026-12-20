-- =====================================================================
-- HRMS feature expansion (repeatable)
-- Adds: government IDs / 201 files, holidays, shifts, leave rules,
-- payroll components, loans/advances, and supporting modules.
-- Safe to run multiple times. Uses MySQL 5.7+/MariaDB compatible syntax.
-- =====================================================================
USE hrms_main;

-- ---------------------------------------------------------- employees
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

-- ---------------------------------------------------------- documents / 201 files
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

-- ---------------------------------------------------------- holidays
CREATE TABLE IF NOT EXISTS holidays (
  id           CHAR(36) NOT NULL PRIMARY KEY,
  holiday_date DATE NOT NULL,
  name         VARCHAR(180) NOT NULL,
  kind         VARCHAR(40) NOT NULL DEFAULT 'Regular Holiday',
  recurring    TINYINT(1) NOT NULL DEFAULT 0,
  created_at   DATETIME NOT NULL,
  UNIQUE KEY uq_holidays_date (holiday_date)
) ENGINE=InnoDB;

-- ---------------------------------------------------------- shifts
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

-- ---------------------------------------------------------- leave rules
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

-- ---------------------------------------------------------- payroll components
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

-- ---------------------------------------------------------- extra modules
CREATE TABLE IF NOT EXISTS jobs (
  id             CHAR(36) NOT NULL PRIMARY KEY,
  title          VARCHAR(180) NOT NULL,
  department_id  CHAR(36) NULL,
  branch_id      CHAR(36) NULL,
  location       VARCHAR(120) NOT NULL DEFAULT '',
  employment_type VARCHAR(30) NOT NULL DEFAULT 'Full-time',
  salary_min     DECIMAL(12,2) NOT NULL DEFAULT 0,
  salary_max     DECIMAL(12,2) NOT NULL DEFAULT 0,
  description    TEXT,
  status         VARCHAR(20) NOT NULL DEFAULT 'Open',
  published_at   DATE NULL,
  created_at     DATETIME NOT NULL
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

-- ---------------------------------------------------------- default shift
INSERT INTO shifts (id, name, time_in, lunch_out, lunch_in, time_out, grace_minutes, created_at)
SELECT UUID(), 'Default 8-5', '08:00', '12:00', '13:00', '17:00', 10, NOW()
WHERE NOT EXISTS (SELECT 1 FROM shifts WHERE name = 'Default 8-5');

SELECT 'HRMS feature migration complete' AS status;


ALTER TABLE payslips
  ADD COLUMN IF NOT EXISTS component_earnings DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loan_deductions DECIMAL(12,2) NOT NULL DEFAULT 0;
