# User Guide

A walkthrough of every screen. Menu items appear only for roles that have
permission; the `user` account sees everything.

## Signing in

1. Open `http://127.0.0.1:8060/` (or your deployed URL).
2. Enter a username and password. The seeded accounts are listed on the
   login card; the Superadmin login is `user` / `superadmin`.
3. The session lasts 8 hours; **Log out** is in the bottom-left sidebar.

If you reload the page you stay signed in until the token expires.

## Dashboard

The landing page shows:

- **Employees / Present today / Pending leave / Latest payroll** KPI cards.
- **Attendance — last 7 days**: stacked bars for present, late and absent.
- **Headcount by department**: ranked bar list.
- **Pending leave requests**: approve/reject inline (if you have
  `leave.approve`).
- **Recent activity**: the latest audit entries.
- Attendance is encoded by HR/admin in **Attendance → Add record**. There are no
  employee tap-in buttons; ordinary accounts cannot create or edit attendance.

## Employees

- Search by name, employee code or email; filter by branch, department and
  status.
- Click a row (or **View**) for the full profile: assigned branch, contact
  details, reporting line, hire date, salary (if you can view payroll).
- **Add employee**: personal info + employment info. Leave the employee code
  blank to auto-generate `EMP-000n`.
- In the employee form, choosing **+ Add branch...**, **+ Add department...** or
  **+ Add position...** in the dropdown opens a one-line create box. Type a name
  and press Enter (or **Add**); the record is created and selected without
  leaving the form. The option only appears if you have `departments.manage`.
- **Edit** uses the same form; **Delete** removes the employee and their
  attendance, leave and payslips.
- **Export CSV** downloads the current filtered list.

Employee code and email must be unique. Deleting an employee is permanent.

## Branches, Departments & Positions

Three tabs:

- **Branches** — name, optional code, address and employee count. Deleting is
  blocked while employees are still assigned. Each employee belongs to one
  branch, so branch is the fastest way to group people across departments.
- **Departments** — name, manager, employee count, position count.
  Deleting is blocked while employees are still assigned.
- **Positions** — job title and department. Deleting is blocked while the
  position is assigned.

Branch management uses the existing `departments.view` / `departments.manage`
permissions, so no separate role setup is needed. Forms also offer
**+ Add branch...** or **+ Add department...** inside their dropdowns, so a missing
record can be created on the spot and selected immediately. The box supports
Enter to add and Escape to cancel.

Change a department in an employee's form and the position dropdown narrows to
that department's positions.

## Attendance

- **Filters**: date (default today), employee, department, status.
- **Log columns**: the six encoded times, computed Lunch / Coffee / Net hours,
  status, punch stage and note.
- **Add record / Edit** (HR/admin only): choose employee, date, time in, lunch
  out/in, coffee out/in, time out, status and an optional note. One record per
  employee per day — saving again updates it. Close any open break before time
  out.
- **Delete** removes a record.
- **Export CSV** downloads the current filter, including break and net minutes.

Employees have no punch/tap-in UI and cannot add or edit records; they can only
view their own rows. Approving a leave request automatically writes `Leave` rows
for those dates.

## Leave

### Requests tab
- **File leave**: pick leave type, start/end dates and a reason. Days are
  calculated automatically (adjust for half days).
- Employees file for themselves; HR/managers can file on behalf of anyone.
- **Approve / Reject** buttons appear for approvers on `Pending` rows.
  Deciding sets the approver and timestamp; approval also marks attendance as
  `Leave`.
- **Cancel** deletes the request. Employees can cancel their own pending
  requests; approved leave must be cancelled by HR.
- **Export CSV** downloads the filtered list.

### Leave Types tab
Name, days per year (0 = unlimited/untracked), paid or unpaid. Deleting a type
also deletes its requests.

### Balances
For linked users, the Requests tab shows per-type cards: remaining days,
allocation and a usage bar. Balances are approved days used this calendar year
subtracted from `days_per_year`.

## Payroll

1. **New pay period**: name, start and end date.
2. **Run** on the period: creates/updates one payslip per active employee.
   Basic pay is prorated as `monthly rate × days in period ÷ 30`. If a daily
   rate is set, the monthly rate is `daily rate × 30`. SSS, PhilHealth,
   Pag-IBIG and withholding tax use the current PH tables (see README §6).
3. **Open** a period to see its payslips: basic, allowances, overtime, SSS,
   PhilHealth, Pag-IBIG, tax, other deductions, net pay, and totals. Use the
   **branch filter** above the table to review one branch at a time.
4. **View** a payslip to open a professional, black-and-white A4-style slip with the Fightyard
   company header, employee/payroll details (including branch), cut-off dates,
   statutory deductions, net pay, amount in words, reference number and
   signature block.
   Use **Print payslip** to print or save as PDF.
5. **Edit** a payslip to add allowances, OT hours or other deductions. If an OT
   rate per hour is set in Settings, entering OT hours fills in Overtime pay
   automatically; the amount can still be edited manually. Net pay updates
   live in the dialog.
6. **Release payslips** locks the period (`Released`). **Revert to draft**
   makes it editable again.
7. **Export CSV** downloads the payslip table, including the current branch
   filter.

Re-running payroll keeps manual allowances, overtime and other deductions but
recomputes basic pay and statutory amounts. A released period should not be
edited; revert first. Deleting a period deletes its payslips.

Employees with `payroll.view` but not `payroll.manage` only see their own
payslips, read-only, including the printable view.

## Reports

1. Pick **From** and **To** dates and optionally a **Branch**.
2. **Run report** shows:
   - headcount by branch and by department,
   - workforce mix by status and employment type,
   - attendance totals by status plus a per-employee present/late/absent/leave
     table,
   - leave by type and by status,
   - payroll periods with payslip counts and net totals.
3. **Export CSV** downloads the per-employee attendance table.
4. **Print** uses the browser print dialog (print styles included).

Leave by type counts all requests on record; attendance uses the chosen range.

## User Accounts (Superadmin)

- **Add account**: full name, username (lowercase, 3–40 chars: `a-z 0-9 . _ -`),
  role, optional linked employee, password (min 8 chars), active flag.
- **Edit**: leave the password blank to keep it. Filling it resets the password
  and signs that user out everywhere.
- **Delete**: immediate loss of access. You cannot delete yourself or the last
  active superadmin, deactivate yourself, or change your own role.
- The **Roles & permissions** card lists every role. Click **Add role** to build
  a custom role from the grouped permission checkboxes, or **Edit** an existing
  one. The Superadmin role is protected; built-in roles cannot be deleted; a
  custom role can be deleted once no user is assigned to it.
- `users.manage` is always Superadmin-only and is locked in the role editor.

Always link staff accounts to their employee record so self-service features
work.

## Security (Superadmin)

- **Failed attempts (24h)** lists username/IP pairs, failure counts, the last
  attempt and whether the IP is currently locked. Five failures within 15
  minutes lock an IP for 15 minutes automatically.
- **Blocked IP addresses** shows temporary and permanent blocks. **Block IP**
  accepts an address, an optional reason and a duration (1 hour to permanent).
- **Unblock** (or **Clear**) removes a block and resets that address's failure
  counter.
- **Sign-in history** is a paged log of every success and failure, searchable by
  username, IP or outcome.

Blocked addresses are refused before any API action runs. Do not block your own
address unless intended — the panel shows **You** with the current IP.

## Data Archive (Superadmin)

1. Pick a **From** and **To** date and click **Apply range**.
2. The table shows each dataset (attendance, leave, payroll, activity log,
   sign-in history) with all-time totals, records inside the range, and the
   earliest/latest dates.
3. Tick the datasets you want, then **Export selected CSV** (one file per
   dataset, capped at 50,000 rows each) and/or **Purge selected**.
4. Purging requires typing **PURGE** and is permanent. It runs in a transaction;
   payroll period headers remain after payslips are removed, and re-running
   payroll regenerates them.

Export before purging if the data may be needed later.

## Activity Log

Chronological list of sign-ins (including failures), data changes, payroll
runs and settings updates. Search by user, action or detail; choose 50–500
entries; export CSV.

Use it to answer "who changed this?" and to review failed login attempts.

## Settings

- **Company profile**: name (shown in the sidebar, title bar and login screen),
  email, currency, address.
- **Work hours**: start, end and late grace. These drive the `Late` decision
  when punching in.
- **Payroll rules**: daily rate, OT rate per hour, PhilHealth rate/floor/
  ceiling, Pag-IBIG rate/cap/1% threshold.

SSS contributions and BIR withholding tax are table-driven and are not edited
here. Rates are decimals (`0.025` = 2.5%). Verify official circulars before
real pay runs.

## CSV and printing

Every export is UTF-8 with a BOM so Excel opens it correctly, quoted, and
named after the current context (e.g. `attendance-2026-12-13.csv`). Reports
have a print-friendly layout; use the browser's "Save as PDF" for a PDF copy.

## Common tasks

**Correct an attendance record** — Attendance → find the employee/date → Edit →
enter the six times in chronological order (close lunch/coffee before time out)
→ save. Only HR/admin (`attendance.manage`) can encode or correct records.

**Give someone access** — User Accounts → Add account → choose role → link
employee → set a password → tell the user to change it.

**Run a cut-off** — Payroll → New pay period → Run → review payslips → Release.

**Add a leave category** — Leave → Leave Types → Add leave type.

**Change the company name** — Settings → Company profile → Save settings; the
sidebar and browser title update immediately.
