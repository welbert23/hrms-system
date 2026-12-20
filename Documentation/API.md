# API Reference

Single endpoint:

```
GET|POST  /api.php?action=<action>
```

- **GET** for reads (parameters in the query string).
- **POST** for writes, with a JSON body (`Content-Type: application/json`).
- Protected actions need the header `X-HRMS-Token: <token>` returned by `login`.
- Mutating actions require `POST` (HTTP 405 otherwise); `roles` accepts `GET` (read) and `POST` (save/delete).
- Browser `POST` requests with an `Origin` header are rejected unless the origin is allowlisted.
- Mutating endpoints are throttled (120 requests / 5 minutes per user or IP); password changes use a stricter 10 / 15 minutes bucket. Login has its own lockout.

## Response format

Success:

```json
{ "ok": true, "rows": [ ... ] }
```

Failure (HTTP 400/401/403/404/500):

```json
{ "ok": false, "error": "Human readable message." }
```

The front-end throws `error` as an `Error` and shows it in a toast.
A `401` also clears the stored token and returns to the login screen.

## Public actions

| Action | Method | Body / Query | Returns |
| --- | --- | --- | --- |
| `bootstrap` | GET | - | `session` (or `null`), `permissions`, `settings`, `roles` |
| `login` | POST | `{ username, password }` | `token`, `session`, `permissions`, `settings` |
| `logout` | POST | `{}` | `ok` (invalidates current token by bumping token epoch; logs event if a token was supplied) |
| `change-password` | POST | `current_password`, `new_password`, `confirm_password` | `ok`, fresh `token`, `session` (other sessions/tokens invalidated) |

`session` = `{ id, username, name, role, employee_id }`.

`login` tracks failures per `(username, IP)`. Five failures within 15 minutes
return `429` and block that IP for 15 minutes. Every attempt (success or failure)
is written to `login_attempt_history`. A successful sign-in clears the counter
for that username/IP pair.

## Session & lookups

| Action | Method | Permission | Body / Query | Returns |
| --- | --- | --- | --- | --- |
| `me` | GET | any authenticated | — | `session`, `permissions`, `settings` |
| `lookups` | GET | any authenticated | — | `departments`, `positions`, `branches`, `employees`, `leave_types`, `roles` |
| `dashboard` | GET | `dashboard.view` | — | `stats`, `headcount`, `attendance_trend`, `pending_leave`, `recent_activity`, `payroll`, `today` |

`dashboard.stats` = `{ employees, active, departments, present_today, late_today, on_leave_today, pending_leave }`.

## Employees

| Action | Method | Permission | Body / Query | Returns |
| --- | --- | --- | --- | --- |
| `employees` | GET | `employees.view` | `q`, `department_id`, `branch_id`, `status` | `rows` (with joined `branch`, `department`, `position`, `manager`) |
| `employee-get` | GET | `employees.view` | `id` | `row` |
| `employee-save` | POST | `employees.create` / `employees.edit` | see below | `id` |
| `employee-delete` | POST | `employees.delete` | `{ id }` | `ok` |

`employee-save` body: `id` (omit to create), `emp_code` (blank = auto
`EMP-000n`), `first_name`, `middle_name`, `last_name`, `email`, `phone`,
`gender`, `dob`, `address`, `department_id`, `position_id`, `branch_id`,
`manager_id`, `hire_date`, `employment_type`, `status`, `basic_salary`.

Rules: first and last names are required; email is optional and may be blank or
shared, but must be valid when supplied. Employee code must be unique. Deleting
an employee cascades to attendance, leave and payslips.

## Branches, departments & positions

| Action | Method | Permission | Body / Query | Returns |
| --- | --- | --- | --- | --- |
| `branches` | GET | `departments.view` | — | `rows` (with `employees` count) |
| `branch-save` | POST | `departments.manage` | `id?`, `name`, `code`, `address` | `id` |
| `branch-delete` | POST | `departments.manage` | `{ id }` | `ok` |
| `departments` | GET | `departments.view` | — | `rows` (with `manager`, `employees`, `positions` counts) |
| `department-save` | POST | `departments.manage` | `id?`, `name`, `manager_id`, `description` | `id` |
| `department-delete` | POST | `departments.manage` | `{ id }` | `ok` |
| `positions` | GET | `departments.view` | — | `rows` (with `department`, `employees` count) |
| `position-save` | POST | `departments.manage` | `id?`, `title`, `department_id`, `description` | `id` |
| `position-delete` | POST | `departments.manage` | `{ id }` | `ok` |

A branch or department cannot be deleted while employees reference it; a
position cannot be deleted while assigned to employees. Branch name and code
are unique; code is optional.

## Attendance

| Action | Method | Permission | Body / Query | Returns |
| --- | --- | --- | --- | --- |
| `attendance` | GET | `attendance.view` | `date` **or** `from`+`to`; `employee_id`, `department_id`, `branch_id`, `status` | `rows`, `today`, `scope` (`self`/`all`) |
| `attendance-bulk` | POST | `attendance.manage` | `employee_id`, `from`, `to`, `note` | `ok`, `created`, `skipped`, `days` |
| `attendance-save` | POST | `attendance.manage` | `employee_id`, `work_date`, `time_in`, `lunch_out`, `lunch_in`, `coffee_out`, `coffee_in`, `time_out`, `status`, `note` | `ok` |
| `attendance-delete` | POST | `attendance.manage` | `{ id }` | `ok` |

`attendance-bulk` creates blank `Pending` rows for **every calendar day** in
`from`–`to` (max 31 days), which matches a semi-monthly cutoff. Existing rows
are kept (`INSERT IGNORE`), so re-running it is safe. The UI offers 1st
(1–15) and 2nd (16–end of month) cutoffs and then shows the range for editing.

`attendance-save` upserts on `(employee_id, work_date)`. Times are `HH:MM`;
`Absent` and `Pending` clear all six time fields. Times must be chronological and
open breaks must be closed before time out. Encoding a time-in on a `Pending`
row automatically sets the status to `Present`. HR/admin encodes the times
manually (no employee self-service clock-in). Rows include `state`,
`state_label`, `next`, `lunch_minutes`, `coffee_minutes`, `break_minutes` and
`net_minutes`.

Employees without `attendance.manage` only ever see their own rows (`scope:
"self"`), even if they pass `employee_id`.

## Leave

| Action | Method | Permission | Body / Query | Returns |
| --- | --- | --- | --- | --- |
| `leave-types` | GET | `leave.view` | — | `rows` (with `requests` count, boolean `paid`) |
| `leave-type-save` | POST | `leave.manage` | `id?`, `name`, `days_per_year`, `paid` | `id` |
| `leave-type-delete` | POST | `leave.manage` | `{ id }` | `ok` |
| `leave-requests` | GET | `leave.view` | `status`, `employee_id` | `rows`, `balance`, `scope` |
| `leave-save` | POST | `leave.view` | `employee_id?`, `leave_type_id`, `start_date`, `end_date`, `days`, `reason` | `ok` |
| `leave-decide` | POST | `leave.approve` | `{ id, decision: "Approved" \| "Rejected" }` | `ok` |
| `leave-delete` | POST | `leave.view` (own) / `leave.manage` | `{ id }` | `ok` |

Employees file leave for themselves; HR/managers may choose any employee.
New requests are always `Pending`. `balance` is only returned for users linked
to an employee and is computed from `days_per_year` minus approved days used
in the current year.

## Payroll

| Action | Method | Permission | Body / Query | Returns |
| --- | --- | --- | --- | --- |
| `payroll-periods` | GET | `payroll.view` | — | `rows` (with `payslips`, `net_total`) |
| `payroll-period-save` | POST | `payroll.manage` | `id?`, `name`, `start_date`, `end_date` | `id` |
| `payroll-period-delete` | POST | `payroll.manage` | `{ id }` | `ok` |
| `payroll-run` | POST | `payroll.manage` | `{ period_id }` | `ok`, `payslips` |
| `payslips` | GET | `payroll.view` | `period_id`, `branch_id?` | `rows` (with branch, employee/position details), `period`, `scope` |
| `payslip-save` | POST | `payroll.manage` | `id`, `allowances`, `ot_hours`, `overtime_pay`, `sss`, `philhealth`, `pagibig`, `tax`, `other_deductions` | `ok` |
| `payslip-status` | POST | `payroll.manage` | `{ period_id, status: "Released" \| "Draft" }` | `ok` |
| `payslip-delete` | POST | `payroll.manage` | `{ id }` | `ok` |

`payroll-run` creates or updates one payslip per active employee:

```
monthly_rate = daily_rate × 30 (when set) or employees.basic_salary
basic_pay    = monthly_rate × days_in_period ÷ 30
sss          = 5% of MSC (floor 5,000 / ceiling 35,000), halved for cut-offs
philhealth   = 2.5% of monthly basic (floor 10,000 / ceiling 100,000), halved for cut-offs
pagibig      = 2% of monthly fund salary (1% at ≤ 1,500, cap 200), halved for cut-offs
overtime_pay = ot_hours × ot_rate_per_hour (when OT hours are recorded)
tax          = BIR monthly / semi-monthly table on taxable pay
net_pay      = basic_pay + allowances + overtime_pay − all deductions
```

Manual `allowances`, OT hours, `overtime_pay` and `other_deductions` survive a
recalculation. A released period is read-only in the UI until reverted.
`payroll-run` covers every active employee; branches are for grouping, filtering
and reporting, not separate payroll ledgers.

Employees without `payroll.manage` receive only their own payslips.

## Users

| Action | Method | Permission | Body / Query | Returns |
| --- | --- | --- | --- | --- |
| `users` | GET | `users.manage` | — | `rows` (with `email`, `phone`, `address`, linked `employee`, `emp_code`, `role_name`) |
| `user-save` | POST | `users.manage` | `id?`, `name`, `username`, `email?`, `phone?`, `address?`, `role`, `employee_id`, `password?`, `active` | `id` |
| `user-delete` | POST | `users.manage` | `{ id }` | `ok` |

- `password` is required on create, optional on edit (minimum 8 characters).
- `email` must be a valid address if supplied and cannot be shared by two
  accounts. `phone` and `address` are free text supplied in the seed data where
  available.
- Changing a password bumps `token_epoch`, which signs that account out
  everywhere. Deactivating an account blocks it immediately because every
  request re-checks `active`.
- The server refuses to delete your own account, to deactivate yourself, to
  change your own role, and to delete the last active superadmin.

## Roles (Superadmin)

| Action | Method | Body / Query | Returns |
| --- | --- | --- | --- |
| `roles` | GET | — | `roles` (each with `permissions`), `catalog` (grouped permission keys/labels) |
| `roles` | POST | `{ operation: "save", role_key?, name, permissions: [] }` | `role` |
| `roles` | POST | `{ operation: "delete", role_key }` | `ok` |

- `role_key` is generated from `name` on create if omitted (`a-z`, `0-9`, `_`).
- Unknown permission keys are ignored; `users.manage` can never be granted.
- The `superadmin` role cannot be saved or deleted. Built-in roles cannot be
  deleted; a custom role with assigned users must be reassigned first.
- Only a Superadmin may call `roles`, regardless of permissions.

## Security (Superadmin)

| Action | Method | Body / Query | Returns |
| --- | --- | --- | --- |
| `security` | GET | `q`, `page`, `limit` | `attempts` (24h), `history`, `history_total`, `page`, `pages`, `blocks`, `current_ip`, `now` |
| `security-block-ip` | POST | `{ ip, reason?, permanent?, minutes? }` | `ok`, `ip`, `permanent` |
| `security-unblock-ip` | POST | `{ ip }` | `ok` |

`attempts` rows add `locked` (true when ≥5 failures and the last failure is under
15 minutes old). `blocks` rows add `permanent` and `active`. Blocking an existing
IP updates its reason/expiry. Unblocking also clears failed-attempt counters for
that address.

## Data Archive (Superadmin)

| Action | Method | Body / Query | Returns |
| --- | --- | --- | --- |
| `archive-summary` | GET | `from?`, `to?` | `datasets[]` (`key`, `label`, `source`, `total`, `first_date`, `last_date`, `in_range`), `from`, `to` |
| `archive-rows` | GET | `dataset`, `from`, `to` | `dataset`, `columns`, `rows` (max 50,000) |
| `archive-purge` | POST | `{ datasets: [], from, to, confirm: "PURGE" }` | `counts` per dataset, `from`, `to` |

Datasets: `attendance`, `leave`, `payroll`, `activity`, `security`. Purge runs in
a transaction and requires the literal confirmation `PURGE`. Date ranges are
inclusive of `to`.

## Audit, reports, settings

| Action | Method | Permission | Body / Query | Returns |
| --- | --- | --- | --- | --- |
| `audit` | GET | `audit.view` | `q`, `limit` (default 200) | `rows` |
| `reports` | GET | `reports.view` | `from`, `to`, `branch_id?` | `from`, `to`, `branch_id`, `headcount`, `by_branch`, `statuses`, `types`, `attendance`, `attendance_by_employee`, `leave_by_type`, `leave_by_status`, `payroll` |
| `settings-save` | POST | `settings.manage` | any allowed key | `settings` |

Allowed setting keys: `company_name`, `company_address`, `company_email`,
`currency`, `work_start`, `work_end`, `late_grace_minutes`, `overtime_rate`,
`daily_rate`, `ot_rate_per_hour`, `philhealth_rate`, `philhealth_floor`,
`philhealth_ceiling`, `pagibig_rate`, `pagibig_cap`, `pagibig_low_threshold`.
Legacy `sss_rate` and `tax_exempt_threshold` are accepted but unused.

## Error codes

| Status | Meaning |
| --- | --- |
| 400 | Validation error (missing/invalid fields, duplicates, business rule) |
| 401 | No/invalid/expired token, wrong credentials |
| 403 | Valid token but the role lacks the permission (or a Superadmin-only area) |
| 404 | Record or action not found |
| 429 | Too many failed sign-ins; temporary IP lockout |
| 500 | Unexpected server/database error |

## Quick examples

```bash
curl -s -X POST "http://127.0.0.1:8070/api.php?action=login" \
  -H "Content-Type: application/json" \
  -d '{"username":"user","password":"superadmin"}'
```

```bash
curl -s "http://127.0.0.1:8070/api.php?action=employees&status=Active" \
  -H "X-HRMS-Token: <token>"
```

```bash
curl -s -X POST "http://127.0.0.1:8070/api.php?action=attendance-save" \
  -H "Content-Type: application/json" \
  -H "X-HRMS-Token: <token>" \
  -d '{"employee_id":"<employee-id>","work_date":"2026-12-19","time_in":"08:00","time_out":"17:00","status":"Present"}'
```



