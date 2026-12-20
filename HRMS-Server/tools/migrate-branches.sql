-- =====================================================================
--  Add branch support to an existing HRMS database.
--  Run from the HRMS-Server folder:
--      C:\xampp\mysql\bin\mysql.exe -u root < tools\migrate-branches.sql
--
--  Safe to re-run. Employees, attendance, leave, payroll and audit history
--  are preserved. Fresh installs already include these objects in
--  database.sql; this script only updates older databases.
-- =====================================================================

USE hrms_main;

-- 1. Branch master table.
CREATE TABLE IF NOT EXISTS branches (
  id          CHAR(36)     NOT NULL PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  code        VARCHAR(30)  NULL DEFAULT NULL,
  address     TEXT         NULL,
  created_at  DATETIME     NOT NULL,
  UNIQUE KEY uq_branches_name (name),
  UNIQUE KEY uq_branches_code (code)
) ENGINE=InnoDB;

-- 2. Employee assignment column.
SET @col_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'branch_id') = 0,
  'ALTER TABLE employees ADD COLUMN branch_id CHAR(36) NULL DEFAULT NULL AFTER position_id', 'SELECT 1');
PREPARE col_stmt FROM @col_sql; EXECUTE col_stmt; DEALLOCATE PREPARE col_stmt;

-- 3. Index for branch filters.
SET @idx_sql = IF((SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees'
    AND INDEX_NAME = 'idx_employees_branch') = 0,
  'ALTER TABLE employees ADD INDEX idx_employees_branch (branch_id)', 'SELECT 1');
PREPARE idx_stmt FROM @idx_sql; EXECUTE idx_stmt; DEALLOCATE PREPARE idx_stmt;

-- 4. Foreign key. Skipped when an older schema already has this constraint.
SET @fk_sql = IF((SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employees'
    AND CONSTRAINT_NAME = 'fk_employees_branch') = 0,
  'ALTER TABLE employees ADD CONSTRAINT fk_employees_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE fk_stmt FROM @fk_sql; EXECUTE fk_stmt; DEALLOCATE PREPARE fk_stmt;

-- 5. Demo branches. INSERT IGNORE keeps any branches the superadmin renamed.
INSERT IGNORE INTO branches (id, name, code, address, created_at) VALUES
  ('b0000000-0000-4000-8000-000000000001', 'Sta. Rosa Prime', 'SR-PRIME',
   'Vista Mall, Santa Rosa – Tagaytay Rd, City of Santa Rosa, Laguna 4026', NOW()),
  ('b0000000-0000-4000-8000-000000000002', 'Cabuyao Branch', 'CAB',
   'Cabuyao, Laguna', NOW()),
  ('b0000000-0000-4000-8000-000000000003', 'Calamba Branch', 'CAL',
   'Calamba, Laguna', NOW());

-- 6. Seed assignments only where no branch has been chosen yet. Re-running the
--    migration will not overwrite a superadmin's later reassignment.
UPDATE employees SET branch_id = 'b0000000-0000-4000-8000-000000000001'
WHERE id = 'e0000000-0000-4000-8000-000000000001' AND branch_id IS NULL;
UPDATE employees SET branch_id = 'b0000000-0000-4000-8000-000000000002'
WHERE id IN ('e0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000003')
  AND branch_id IS NULL;
UPDATE employees SET branch_id = 'b0000000-0000-4000-8000-000000000001'
WHERE id = 'e0000000-0000-4000-8000-000000000004' AND branch_id IS NULL;
UPDATE employees SET branch_id = 'b0000000-0000-4000-8000-000000000003'
WHERE id = 'e0000000-0000-4000-8000-000000000005' AND branch_id IS NULL;

-- 7. Summary for the operator.
SELECT b.name, b.code,
       (SELECT COUNT(*) FROM employees e WHERE e.branch_id = b.id) AS employees
FROM branches b ORDER BY b.name;
