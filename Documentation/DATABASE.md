# Database

Database: **hrms_main** · charset `utf8mb4` · collation `utf8mb4_unicode_ci`
· engine InnoDB.

Primary keys are `CHAR(36)` UUID strings, so records can be merged or imported
without ID collisions. Every child table has a foreign key with an explicit
delete rule.

## Relationships

```
roles ──< role_permissions
roles ──< users >── employees
branches ──< employees
departments ──< positions
departments ──< employees >── positions
employees ──< employees (manager_id, self reference)
employees ──< attendance
employees ──< leave_requests >── leave_types
employees ──< payslips >── payroll_periods
users ──< activity_log (nullable, SET NULL)
settings (key/value)
login_attempts (username + ip, transient counters)
login_attempt_history (append-only sign-in log)
ip_blocks (blocked addresses)
```

## Tables

### roles
| Column | Type | Notes |
| --- | --- | --- |
| `role_key` | VARCHAR(40) PK | `superadmin`, `hr_manager`, `manager`, `employee` |
| `name` | VARCHAR(60) UNIQUE | Display name |
| `is_system` | TINYINT(1) | Seeded roles = 1 |
| `created_at`, `updated_at` | DATETIME | |

### role_permissions
| Column | Type | Notes |
| --- | --- | --- |
| `role_key` | VARCHAR(40) PK/FK | → `roles.role_key`, cascade delete |
| `permission_key` | VARCHAR(80) PK | e.g. `employees.create` |

Composite primary key `(role_key, permission_key)`.

### users
| Column | Type | Notes |
| --- | --- | --- |
| `id` | CHAR(36) PK | |
| `username` | VARCHAR(100) UNIQUE | Login name |
| `password` | VARCHAR(255) | bcrypt hash (`password_hash`) |
| `name` | VARCHAR(150) | Display name |
| `email` | VARCHAR(150) | Contact email, blank if none |
| `phone` | VARCHAR(60) | Contact number, blank if none |
| `address` | VARCHAR(255) | Address, blank if none |
| `role` | VARCHAR(40) | Matches `roles.role_key` |
| `employee_id` | CHAR(36) NULL | Links to the person's employee record |
| `token_epoch` | INT | Bumped to invalidate tokens |
| `active` | TINYINT(1) | 0 = cannot sign in |
| `created_at`, `updated_at` | DATETIME | |

### branches
| Column | Type | Notes |
| --- | --- | --- |
| `id` | CHAR(36) PK | |
| `name` | VARCHAR(120) UNIQUE | Location name, e.g. `Sta. Rosa Prime` |
| `code` | VARCHAR(30) NULL UNIQUE | Optional short code |
| `address` | TEXT NULL | |
| `created_at` | DATETIME | |

### departments
| Column | Type | Notes |
| --- | --- | --- |
| `id` | CHAR(36) PK | |
| `name` | VARCHAR(120) UNIQUE | |
| `manager_id` | CHAR(36) NULL | Employee who leads the team |
| `description` | TEXT NULL | |
| `created_at` | DATETIME | |

### positions
| Column | Type | Notes |
| --- | --- | --- |
| `id` | CHAR(36) PK | |
| `title` | VARCHAR(120) | |
| `department_id` | CHAR(36) NULL | FK → `departments.id`, `ON DELETE SET NULL` |
| `description` | TEXT NULL | |
| `created_at` | DATETIME | |

### employees
| Column | Type | Notes |
| --- | --- | --- |
| `id` | CHAR(36) PK | |
| `emp_code` | VARCHAR(30) UNIQUE | Auto `EMP-0001` if blank |
| `first_name`, `middle_name`, `last_name` | VARCHAR(80) | `middle_name` may be blank |
| `email` | VARCHAR(150) | Optional; blank and duplicate values allowed |
| `phone`, `gender` | VARCHAR | |
| `dob` | DATE NULL | |
| `address` | TEXT NULL | |
| `department_id` | CHAR(36) NULL | FK, `SET NULL` |
| `position_id` | CHAR(36) NULL | FK, `SET NULL` |
| `branch_id` | CHAR(36) NULL | FK → `branches.id`, `SET NULL` |
| `manager_id` | CHAR(36) NULL | Self FK, `SET NULL` |
| `hire_date` | DATE NULL | |
| `employment_type` | VARCHAR(30) | Full-time, Part-time, Contract, Intern |
| `status` | VARCHAR(30) | Active, On Leave, Resigned, Terminated |
| `basic_salary` | DECIMAL(12,2) | Monthly |
| `photo` | VARCHAR(255) | Reserved for future uploads |
| `created_at`, `updated_at` | DATETIME | |

### attendance
| Column | Type | Notes |
| --- | --- | --- |
| `id` | CHAR(36) PK | |
| `employee_id` | CHAR(36) | FK → employees, **cascade delete** |
| `work_date` | DATE | |
| `time_in`, `lunch_out`, `lunch_in`, `coffee_out`, `coffee_in`, `time_out` | DATETIME NULL | Full timestamp; UI shows `HH:MM`; punch order is time in → lunch out/in → coffee out/in → time out |
| `status` | VARCHAR(20) | Present, Late, Half Day, Absent, Leave, Holiday (day classification, separate from punch stage) |
| `note` | VARCHAR(255) | |
| `created_at`, `updated_at` | DATETIME | |

Unique key `(employee_id, work_date)` — one row per person per day; the save
action upserts. The current punch stage is derived from the six timestamps, so
existing records do not need a status migration. Lunch and coffee durations are
`lunch_in − lunch_out` and `coffee_in − coffee_out`; net hours are
`time_out − time_in − breaks`.

For an older database, run `HRMS-Server\tools\migrate-attendance-breaks.sql`
(or start the app with `START-HRMS.bat`, which applies it automatically).

### leave_types
| Column | Type | Notes |
| --- | --- | --- |
| `id` | CHAR(36) PK | |
| `name` | VARCHAR(100) UNIQUE | Vacation, Sick, etc. |
| `days_per_year` | INT | 0 = unlimited / not tracked |
| `paid` | TINYINT(1) | |
| `created_at` | DATETIME | |

### leave_requests
| Column | Type | Notes |
| --- | --- | --- |
| `id` | CHAR(36) PK | |
| `employee_id` | CHAR(36) | FK, cascade delete |
| `leave_type_id` | CHAR(36) | FK, cascade delete |
| `start_date`, `end_date` | DATE | |
| `days` | DECIMAL(5,1) | Supports half days |
| `reason` | TEXT NULL | |
| `status` | VARCHAR(20) | Pending, Approved, Rejected |
| `decided_by` | CHAR(36) NULL | User id of the approver (`users.id`) |
| `decided_at` | DATETIME NULL | |
| `created_at` | DATETIME | |

### payroll_periods
| Column | Type | Notes |
| --- | --- | --- |
| `id` | CHAR(36) PK | |
| `name` | VARCHAR(120) UNIQUE | e.g. "December 2026 - 1st cut-off" |
| `start_date`, `end_date` | DATE | Cut-off dates |
| `status` | VARCHAR(20) | Draft, Processed, Released |
| `created_at` | DATETIME | |

### payslips
| Column | Type | Notes |
| --- | --- | --- |
| `id` | CHAR(36) PK | |
| `period_id` | CHAR(36) | FK → payroll_periods, cascade delete |
| `employee_id` | CHAR(36) | FK → employees, cascade delete |
| `basic_pay` | DECIMAL(12,2) | Prorated |
| `allowances` | DECIMAL(12,2) | Manual earnings |
| `ot_hours`, `overtime_pay` | DECIMAL(8,2), DECIMAL(12,2) | OT hours × OT rate/hour, or manual OT pay |
| `sss`, `philhealth`, `pagibig`, `tax` | DECIMAL(12,2) | Statutory deductions |
| `other_deductions` | DECIMAL(12,2) | Loans, etc. |
| `net_pay` | DECIMAL(12,2) | Stored for reporting |
| `status` | VARCHAR(20) | Draft, Released |
| `created_at`, `updated_at` | DATETIME | |

Unique key `(period_id, employee_id)` — one payslip per employee per period.

### settings
Key/value store. Known keys:

| Key | Default |
| --- | --- |
| `company_name` | Fightyard HRMS |
| `company_address` | Vista Mall, Santa Rosa – Tagaytay Rd, City of Santa Rosa, Laguna 4026 |
| `company_email` | blank |
| `currency` | PHP |
| `work_start` | 09:00 |
| `work_end` | 18:00 |
| `late_grace_minutes` | 15 |
| `daily_rate` | 0 |
| `ot_rate_per_hour` | 0 |
| `overtime_rate` | 1.25 (legacy reference) |
| `philhealth_rate` | 0.025 |
| `philhealth_floor` | 10000 |
| `philhealth_ceiling` | 100000 |
| `pagibig_rate` | 0.02 |
| `pagibig_cap` | 200 |
| `pagibig_low_threshold` | 1500 |
| `sss_rate`, `tax_exempt_threshold` | legacy keys (no longer used in calculations) |

### activity_log
| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGINT PK AUTO_INCREMENT | |
| `user_id` | CHAR(36) NULL | FK → users, `SET NULL` |
| `username` | VARCHAR(100) | Copy for history after deletion |
| `action` | VARCHAR(80) | e.g. `employee.create`, `login` |
| `detail` | TEXT NULL | Short description |
| `ip` | VARCHAR(64) | Client IP |
| `created_at` | DATETIME | |

### login_attempts
Transient per-username/IP failure counters used for the 15-minute lockout.

| Column | Type | Notes |
| --- | --- | --- |
| `username` | VARCHAR(100) PK | Lowercased attempted username |
| `ip` | VARCHAR(64) PK | Normalised client IP |
| `fails` | INT | Failures in the current window |
| `first_fail`, `last_fail` | BIGINT | Unix timestamps (UTC seconds) |

Composite primary key `(username, ip)`. A successful sign-in deletes the row;
five failures with `last_fail` under 15 minutes old produce a temporary block.

### login_attempt_history
Append-only log of every sign-in attempt, used by **Security** and exportable
from **Data Archive**.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | BIGINT PK AUTO_INCREMENT | |
| `username` | VARCHAR(100) | Attempted username |
| `ip` | VARCHAR(64) | Normalised client IP |
| `attempted_at` | DATETIME | |
| `outcome` | VARCHAR(12) | `success` or `failed` |

Indexed on time, `(username, time)` and `(ip, time)`.

### ip_blocks
Blocked addresses. Enforced near the top of `api.php` before any action runs.

| Column | Type | Notes |
| --- | --- | --- |
| `ip` | VARCHAR(64) PK | Normalised address |
| `reason` | VARCHAR(255) | Why it was blocked |
| `blocked_by` | VARCHAR(100) | Username or `system` |
| `created_at` | DATETIME | |
| `blocked_until` | BIGINT NULL | Unix timestamp; `NULL` = permanent |

Expired rows are ignored and cleaned up lazily on the next request from that IP.

## Seed data

- 4 roles and 49 permission grants.
- 6 seeded users with contact details; the old demo accounts were removed
  (see `ACCOUNTS-LOCAL.txt`).
- 3 branches (Sta. Rosa Prime, Cabuyao Branch, Calamba Branch).
- 4 departments (Human Resources, Information Technology, Finance, Operations).
- 5 positions and 5 employees linked to the seeded accounts and assigned to
  demo branches.
- 4 leave types, including Vacation (15 days) and Sick (10 days).
- Attendance for today, one pending leave request, one draft payroll period.
- Horilla-style company settings and an initial `install` log entry.

## Backup & restore

```bat
C:\xampp\mysql\bin\mysqldump.exe -u root hrms_main > hrms-backup.sql
C:\xampp\mysql\bin\mysql.exe -u root hrms_main < hrms-backup.sql
```

For a full reset (destroys all data):

```sql
DROP DATABASE hrms_main;
SOURCE database.sql;
```

To refresh accounts and employee records on an existing database without touching
attendance, leave, payroll or settings:

```bat
C:\xampp\mysql\bin\mysql.exe -u root -e "source tools/sync-accounts.sql"
```

## Adding tables

```sql
CREATE TABLE IF NOT EXISTS example (
  id          CHAR(36)     NOT NULL PRIMARY KEY,
  employee_id CHAR(36)     NOT NULL,
  work_date   DATE         NOT NULL,
  created_at  DATETIME     NOT NULL,
  updated_at  DATETIME     NOT NULL,
  INDEX idx_example_employee (employee_id),
  CONSTRAINT fk_example_employee FOREIGN KEY (employee_id)
    REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB;
```

Branch support was added to older databases through the repeatable
`tools/migrate-branches.sql` script. It creates the `branches` table, adds
`employees.branch_id` with its index and foreign key, and assigns the seeded
employees only where no branch has been chosen yet.

Keep nullable foreign keys `SET NULL`, ownership foreign keys `CASCADE`, and
use `utf8mb4` for anything that may contain names or emoji.
