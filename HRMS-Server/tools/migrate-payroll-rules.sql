-- =====================================================================
--  Update an existing HRMS database with the corrected PH payroll rules.
--  Run from the HRMS-Server folder:
--      C:\xampp\mysql\bin\mysql.exe -u root < tools\migrate-payroll-rules.sql
--
--  Safe to re-run. Payslips, employees, attendance and audit history are
--  preserved. Fresh installs already include these changes in database.sql.
-- =====================================================================

USE hrms_main;

-- 1. Overtime hours are stored per payslip so OT pay = hours x OT rate/hour.
SET @col_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payslips' AND COLUMN_NAME = 'ot_hours') = 0,
  'ALTER TABLE payslips ADD COLUMN ot_hours DECIMAL(8,2) NOT NULL DEFAULT 0 AFTER allowances', 'SELECT 1');
PREPARE col_stmt FROM @col_sql; EXECUTE col_stmt; DEALLOCATE PREPARE col_stmt;

-- 2. New settings (inserted only when missing; saved superadmin values are kept).
INSERT IGNORE INTO settings (skey, svalue) VALUES
  ('daily_rate', '0'),
  ('ot_rate_per_hour', '0'),
  ('philhealth_floor', '10000'),
  ('philhealth_ceiling', '100000'),
  ('pagibig_low_threshold', '1500');

-- 3. Correct the outdated Pag-IBIG cap (5,000 salary cap was replaced in 2024)
--    and the old 4.5% SSS reference value (2025 onward is 5% employee share).
UPDATE settings SET svalue = '200' WHERE skey = 'pagibig_cap' AND svalue = '100';
UPDATE settings SET svalue = '0.05' WHERE skey = 'sss_rate' AND svalue = '0.045';

-- 4. Summary for the operator.
SELECT skey, svalue FROM settings
WHERE skey IN ('daily_rate', 'ot_rate_per_hour', 'philhealth_rate',
               'philhealth_floor', 'philhealth_ceiling', 'pagibig_rate',
               'pagibig_cap', 'pagibig_low_threshold')
ORDER BY skey;
