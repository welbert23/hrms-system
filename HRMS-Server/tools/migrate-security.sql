-- Repeatable: add the API rate-limit table used by mutating endpoints.
-- Safe to run every time start-hrms.bat starts.

USE hrms_main;

CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket        VARCHAR(180) NOT NULL PRIMARY KEY,
  hits          INT          NOT NULL DEFAULT 0,
  window_start  BIGINT       NOT NULL,
  blocked_until BIGINT       NULL DEFAULT NULL,
  INDEX idx_rate_window (window_start)
) ENGINE=InnoDB;
