-- =====================================================================
--  Add lunch and coffee break punches to an existing HRMS database.
--  Run from the HRMS-Server folder:
--      C:\xampp\mysql\bin\mysql.exe -u root < tools\migrate-attendance-breaks.sql
--
--  Safe to re-run. Existing attendance, leave, payroll and audit history
--  are preserved. Fresh installs already include these columns in
--  database.sql; this script only updates older databases.
-- =====================================================================

USE hrms_main;

SET @col_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'lunch_out') = 0,
  'ALTER TABLE attendance ADD COLUMN lunch_out DATETIME NULL DEFAULT NULL AFTER time_in', 'SELECT 1');
PREPARE col_stmt FROM @col_sql; EXECUTE col_stmt; DEALLOCATE PREPARE col_stmt;

SET @col_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'lunch_in') = 0,
  'ALTER TABLE attendance ADD COLUMN lunch_in DATETIME NULL DEFAULT NULL AFTER lunch_out', 'SELECT 1');
PREPARE col_stmt FROM @col_sql; EXECUTE col_stmt; DEALLOCATE PREPARE col_stmt;

SET @col_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'coffee_out') = 0,
  'ALTER TABLE attendance ADD COLUMN coffee_out DATETIME NULL DEFAULT NULL AFTER lunch_in', 'SELECT 1');
PREPARE col_stmt FROM @col_sql; EXECUTE col_stmt; DEALLOCATE PREPARE col_stmt;

SET @col_sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendance' AND COLUMN_NAME = 'coffee_in') = 0,
  'ALTER TABLE attendance ADD COLUMN coffee_in DATETIME NULL DEFAULT NULL AFTER coffee_out', 'SELECT 1');
PREPARE col_stmt FROM @col_sql; EXECUTE col_stmt; DEALLOCATE PREPARE col_stmt;
