# HRMS - Hardened (PHP + MySQL Edition)

A self-hosted Human Resource Management System modelled on the open-source
[Horilla HRMS](https://github.com/horilla-opensource/horilla) — rebuilt as a
plain **HTML / CSS / JavaScript / PHP / MySQL** application so it runs on a
normal XAMPP laptop with no Python, Docker or Composer.

- Clean Horilla-style orange interface
- Single-page app (vanilla JS, no build step)
- One PHP API file with prepared statements
- MySQL / MariaDB schema with seed data
- Role-based access: Superadmin, HR Manager, Manager, Employee
- Token auth, audit log, CSV exports, printable reports

---

## 1. What is included

| Area | Features |
| --- | --- |
| **Dashboard** | Headcount, present/late/on-leave today, pending leave, latest payroll, 7-day attendance chart, department headcount, recent activity; attendance is HR-encoded, not employee tap-in |
| **Employees** | Directory with search/filters (including branch), full profile, add/edit/delete, inline add of branches/departments/positions from the form, CSV export, reporting line, employment type and status, basic salary |
| **Branches, Departments & Positions** | Org structure with branches, managers, headcount per branch/department, positions per department, inline add from the employee form |
| **Attendance** | HR/admin manual entry of time in, lunch out/in, coffee out/in and time out; **2-week/semi-monthly bulk setup** (creates blank `Pending` rows for every calendar day of the 1st or 2nd cutoff), daily log with date/cutoff range/employee/department/branch/status filters, lunch/coffee/net hours, corrections, statuses (Present, Late, Half Day, Absent, Leave, Holiday, Pending), CSV export. No employee self-service punch |
| **Leave** | Requests with auto day count, approvals/rejections, leave types and yearly allocations, personal balances |
| **Payroll** | Pay periods, payroll run, payslips with SSS / PhilHealth / Pag-IBIG / withholding tax, manual allowances, overtime, other deductions, release and revert, branch filter, professional black-and-white A4-style printable payslip with amount in words, CSV export |
| **Reports** | Headcount by branch and department, workforce mix, attendance summary per employee with branch filter, leave by type/status, payroll period history, print view |
| **User Accounts** | Create/edit/disable accounts, assign roles, link accounts to employee records, and a Superadmin roles & permissions editor |
| **Security** | Failed sign-in tracking, automatic 5-failure lockout, IP blocking and sign-in history (Superadmin) |
| **Data Archive** | CSV export and verified purge of attendance, leave, payroll, activity log and sign-in history by date range (Superadmin) |
| **Activity Log** | Every sign-in and data change, searchable, CSV export |
| **Settings** | Company profile, currency, work hours, late grace, daily rate, OT rate per hour, statutory base limits and rates |

Employee-role users are automatically scoped to their **own** attendance,
leave and payslips. Managers and HR see the whole company. Roles, Security and
Data Archive are Superadmin-only at both the API and UI level.

---

## 2. Folder map

```
HRMS - Hardened/
├── START-HRMS.bat            ← double-click to start everything
├── STOP-HRMS.bat             ← stop the PHP web servers
├── ACCOUNTS-LOCAL.txt        ← demo logins
├── README.md
├── Documentation/            ← setup, API, database, roles, user guide
├── HRMS-System/
│   └── app/
│       ├── index.html        ← login + SPA shell
│       ├── styles.css        ← Horilla-style theme
│       └── js/
│           ├── 00-api-url.js      where the API lives
│           ├── 00-core.js         helpers, API client, modal, toast
│           ├── 10-router-auth.js  login, logout, sidebar, routing
│           ├── 20-dashboard.js
│           ├── 30-employees.js
│           ├── 40-departments.js
│           ├── 50-attendance.js
│           ├── 60-leave.js
│           ├── 65-payroll.js
│           ├── 70-users.js
│           ├── 80-reports.js
│           ├── 85-audit.js
│           ├── 86-security.js
│           ├── 87-archive.js
│           ├── 90-settings.js
│           └── 99-init.js
└── HRMS-Server/
    ├── api.php               ← every API action (single router)
    ├── config.local.php      ← DB credentials + token secret (private)
    ├── config.example.php    ← template
    ├── database.sql          ← schema + seed data
    ├── .htaccess             ← blocks config/tools/sql when served by Apache
    ├── start-hrms.bat
    ├── stop-hrms.bat
    └── tools/
        ├── create-mysql-user.sql
        ├── import-database.bat
        └── sync-accounts.sql
```

---

## 3. Quick start (Windows + XAMPP)

> Requirements: XAMPP with PHP 8.1+ and MySQL/MariaDB. Default XAMPP paths
> (`C:\xampp\php\php.exe`, `C:\xampp\mysql\bin\...`) are used by the scripts.

1. Double-click **`START-HRMS.bat`** in this folder.
   It will:
   - start MySQL if it is not already running,
   - import `HRMS-Server/database.sql` the first time (creates `hrms_main`),
   - start the API at `http://127.0.0.1:8070/api.php`,
   - start the app at `http://127.0.0.1:8060/`,
   - open your browser.
2. Sign in with a seeded account (below).
3. Run **`STOP-HRMS.bat`** when finished.

To rebuild the database at any time, run
`HRMS-Server\tools\import-database.bat` (this replaces `hrms_main` with fresh
seeded data). To refresh accounts and employee records on an existing database,
run `HRMS-Server\tools\sync-accounts.sql` (keeps attendance, leave, payroll and
settings).

### Seeded accounts

| Username | Password | Name | Role | Sees |
| --- | --- | --- | --- | --- |
| `user` | `superadmin` | User | Superadmin | Everything, including accounts and settings |
| `cauilan` | `cauilan` | Cauilan Mike Lister | HR Manager | Employees, org, attendance, leave, payroll, reports, settings |
| `capillo` | `capillo` | Capillo Amado | Employee | Directory, own leave, own payslips (attendance is HR/admin-encoded) |
| `mariano` | `mariano` | Mariano Raven | Employee | Directory, own leave, own payslips (attendance is HR/admin-encoded) |
| `verano` | `verano` | Verano Welbert B. | Employee | Directory, own leave, own payslips (attendance is HR/admin-encoded) |
| `minowa` | `minowa` | Minowa Aiko C. | Employee | Directory, own leave, own payslips (attendance is HR/admin-encoded) |

Contact details (email, phone and address) are stored on the matching
user accounts and shown in **User Accounts**. Use the sidebar **Password** button (or User Accounts) to change passwords before real use
(User Accounts → Edit).

### Run inside XAMPP / Apache instead

The app and API do not have to use PHP's built-in server:

1. Point Apache at the project (or copy/junction the two folders into
   `C:\xampp\htdocs` as `HRMS-System` and `HRMS-Server`).
2. Open `http://localhost/HRMS-System/app/index.html`.
3. The front-end auto-detects the URL as
   `http://localhost/HRMS-Server/api.php`.
4. If you use a different layout, open the app once with an override:
   `index.html?api=http://localhost/my-api/api.php` — it is remembered.

---

## 4. GitHub Pages public URL (UI) + HTTPS tunnel (full working system)

GitHub Pages can host the **UI only** (static). PHP + MySQL cannot run on GitHub Pages.
To make it fully work online, use the same pattern as POS: **GitHub Pages frontend + local PHP API exposed by an HTTPS tunnel**.

### Publish (one-time)
`powershell
cd "C:\Users\welbert\OneDrive\Desktop\HRMS - Hardened"
git branch -M main
git remote add origin https://github.com/<YOUR-USER>/hrms-system.git
git push -u origin main
`
Then in GitHub repo: **Settings -> Pages -> Build and deployment -> Source: GitHub Actions**.
The workflow .github/workflows/deploy-pages.yml deploys HRMS-System/app.

Your public UI URL will be:
https://<YOUR-USER>.github.io/hrms-system/

### Make it fully functional (API)
1. Run locally: START-HRMS.bat (API at http://127.0.0.1:8070/api.php).
2. Expose API with HTTPS tunnel (example Cloudflare):
   `at
   cloudflared tunnel --url http://127.0.0.1:8070
   `
3. Open:
   https://<YOUR-USER>.github.io/hrms-system/?api=https://<YOUR-TUNNEL>/api.php

Notes:
- API CORS/origin allows *.github.io and common HTTPS tunnels (cloudflared/ngrok/loca.lt).
- The ?api= value is saved in localStorage; pass a new ?api= to change it.
- Keep the tunnel PC on. Do **not** commit HRMS-Server/config.local.php or ACCOUNTS-LOCAL.txt.
- For real production, host PHP+MySQL on HTTPS (not a temporary tunnel).
## 4. Database setup details

- Database: `hrms_main`
- App user: `hrms_app` / `5aaf1b15274ec939f767b5a5`
- Credentials live in `HRMS-Server/config.local.php`
- `config.local.php` is blocked by `.htaccess` when served through Apache;
  keep it out of any public repository.

Manual import (phpMyAdmin or command line):

```sql
-- run as MySQL root
SOURCE C:/path/to/HRMS-Server/tools/create-mysql-user.sql;
SOURCE C:/path/to/HRMS-Server/database.sql;
```

or:

```bat
C:\xampp\mysql\bin\mysql.exe -u root < HRMS-Server\tools\create-mysql-user.sql
C:\xampp\mysql\bin\mysql.exe -u root < HRMS-Server\database.sql
```

`start-hrms.bat` automatically applies the repeatable migrations for break
columns, payroll rules and branches. For an existing database, these can also be
run manually with `tools\migrate-attendance-breaks.sql`,
`tools\migrate-payroll-rules.sql` and `tools\migrate-branches.sql`.

---

## 5. Security model

- **Stateless signed tokens** — `base64url(payload).base64url(HMAC-SHA256)`,
  sent as `X-HRMS-Token`. No PHP sessions required.
- Token TTL is 8 hours; `token_epoch` in the `users` table invalidates all
  tokens for an account when its password or status changes.
- Passwords hashed with `password_hash()` (bcrypt), verified with
  `password_verify()`.
- Every query uses **PDO prepared statements**.
- Permission checks run on the server for every action; the UI simply hides
  what the role cannot do. Roles, Security and Data Archive additionally require
  `role = superadmin`.
- Failed sign-ins are counted per `(username, IP)`; five failures within 15
  minutes block that IP for 15 minutes, and every attempt is logged.
- CORS is limited to localhost and explicitly configured extra origins; browser writes with a disallowed `Origin` are rejected.
- Mutating requests are POST-only and throttled (password changes have a stricter limit).
- Hardened response headers/CSP, JSON-only responses, and audit logging with IP.
- Login errors do not reveal whether the username exists.

Production checklist: use HTTPS, change `token_secret`, change the DB
password, remove/rename `database.sql` and `tools/` from the web root, and
keep `config.local.php` private.

---

## 6. Payroll rules (PH tables)

Basic pay is prorated by the number of days in the cut-off (`monthly rate × days ÷ 30`).
When a daily rate is set in Settings, the monthly rate is `daily rate × 30`.

| Item | Rule used |
| --- | --- |
| SSS (employee share) | 5% of Monthly Salary Credit (MSC), rounded to the nearest ₱500, floor ₱5,000 / ceiling ₱35,000 (SSS Circular 2024-006) |
| PhilHealth (employee share) | 2.5% of monthly basic salary, floor ₱10,000 / ceiling ₱100,000 |
| Pag-IBIG (employee share) | 2% of monthly fund salary (1% at ₱1,500 or below), capped at ₱10,000 fund salary / ₱200 share |
| Withholding tax | BIR RR 11-2018 Annex E table; monthly for full-month periods, semi-monthly for 1st/2nd cut-offs |
| Overtime pay | OT hours entered on the payslip × OT rate per hour from Settings |

Statutory deductions are computed from the monthly rate, then split in half for
semi-monthly cut-offs. Daily rate, OT per hour, PhilHealth base limits and
Pag-IBIG values are editable in **Settings**. Verify current agency circulars
before using this for live payroll.

---

## 7. Relationship to Horilla

This is a **PHP re-implementation of Horilla's core HRMS flows**, not a
line-by-line port of Horilla's Django source. The navigation, terminology and
screen structure follow Horilla, while the code uses a compact local pattern
(single `api.php` router, numbered JS modules, one stylesheet).

Core modules covered: employees, departments/positions, attendance, leave,
payroll, reports, users, roles & permissions, security, data archive, audit log,
settings.

Horilla modules that are **not** included yet: recruitment, onboarding,
offboarding, performance management, assets, helpdesk, projects, biometric
device integration, multi-company tenancy, and Horilla's automation rules.
Those can be added later as new `case` blocks in `api.php` plus new JS modules.

---

## 8. Troubleshooting

| Symptom | Fix |
| --- | --- |
| "Cannot reach the server" on login | Make sure `START-HRMS.bat` windows (php.exe) are still open; check `http://127.0.0.1:8070/api.php?action=bootstrap` in a browser. |
| Port 8060/8070 already in use | Run `STOP-HRMS.bat`, then start again. |
| Database error on login | Run `HRMS-Server\tools\import-database.bat`; confirm MySQL is running. |
| Wrong company name/currency | Settings → Company profile → Save settings. |
| Forgot a password | Reset it in User Accounts (another Superadmin), or re-import the database. |
| Blank page after update | Hard-refresh with `Ctrl+F5` (asset versions changed). |

---

## 9. Documentation

- `Documentation/SETUP.md` — install, import, run, deploy
- `Documentation/ARCHITECTURE.md` — folders, request flow, auth
- `Documentation/API.md` — every API action and payload
- `Documentation/DATABASE.md` — tables and relationships
- `Documentation/ROLES.md` — permission matrix
- `Documentation/USER-GUIDE.md` — day-to-day usage per module

