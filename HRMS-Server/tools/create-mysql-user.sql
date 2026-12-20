-- =====================================================================
--  Optional: create a dedicated MySQL account for HRMS.
--  Run this ONCE as a MySQL administrator (root) BEFORE importing
--  database.sql, or import it from phpMyAdmin while logged in as root.
--
--  If your XAMPP MySQL root has no password you can also simply edit
--  HRMS-Server/config.local.php and set db_user = 'root', db_pass = ''.
-- =====================================================================
CREATE USER IF NOT EXISTS 'hrms_app'@'localhost' IDENTIFIED BY '5aaf1b15274ec939f767b5a5';
CREATE USER IF NOT EXISTS 'hrms_app'@'127.0.0.1' IDENTIFIED BY '5aaf1b15274ec939f767b5a5';
GRANT ALL PRIVILEGES ON hrms_main.* TO 'hrms_app'@'localhost';
GRANT ALL PRIVILEGES ON hrms_main.* TO 'hrms_app'@'127.0.0.1';
FLUSH PRIVILEGES;
