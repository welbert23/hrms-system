# Architecture

## Shape of the system

```
Browser (HRMS-System/app)
   index.html + styles.css + numbered JS modules
            │  fetch JSON  (X-HRMS-Token)
            ▼
PHP API (HRMS-Server/api.php)  ── one action router
            │  PDO prepared statements
            ▼
MySQL / MariaDB  (hrms_main)
```

There is no framework and no build step. `index.html` loads one stylesheet and
16 plain scripts in numeric order. Each script defines globals (functions,
`const`s) that the next script can use.

## Front-end modules

| File | Responsibility |
| --- | --- |
| `00-api-url.js` | Resolves `API_BASE` (query override → localStorage → XAMPP layout → port 8060 → sibling folder). |
| `00-core.js` | State, `api()`, `hasPermission()`, `isSuperadmin()`, formatting, avatar, toast, modal, form helpers, inline-add dropdowns, lookups, CSV export. |
| `10-router-auth.js` | `NAV`, titles, `navAllowed()`, `renderNav()`, `go()`, login/logout, boot/session restore. |
| `20-dashboard.js` | KPIs, attendance bars, headcount ranking, pending leave, activity. |
| `30-employees.js` | Directory, filters, profile modal, add/edit/delete, inline department/position add, CSV. |
| `40-departments.js` | Departments tab, positions tab, CRUD, inline department add. |
| `50-attendance.js` | HR/admin attendance log, filters, manual Add/Edit with lunch/coffee/net hours, CSV. |
| `60-leave.js` | Requests, approvals, leave types, balances, CSV. |
| `65-payroll.js` | Periods, run, payslip editor with live net pay, professional A4 payslip view with amount in words, release/revert, CSV. |
| `70-users.js` | Accounts, roles & permissions editor, employee linking, activation. |
| `80-reports.js` | Range picker, headcount/mix/attendance/leave/payroll report, print, CSV. |
| `85-audit.js` | Searchable activity log, limits, CSV. |
| `86-security.js` | Failed sign-ins, lockouts, IP block/unblock, sign-in history. |
| `87-archive.js` | Dataset summary, CSV export and verified purge by date range. |
| `90-settings.js` | Company profile, work hours, statutory rates. |
| `99-init.js` | Clock, sidebar, keyboard, hash routing, boot. |

Load order matters. Helpers (`esc`, `api`, `openModal`, ...) must exist before
any module calls them, which is why `00-core.js` is second.

### Rendering model

Each page has a `render<Page>()` function assigned in `go()`:

```js
const renderers = {
  dashboard: renderDashboard,
  employees: renderEmployees,
  // ...
};
```

`go(key)` sets the page title/crumb, highlights the sidebar, clears
`#content`, then calls the renderer. Renderers build HTML strings, inject them,
and attach listeners afterwards. Data is always fetched from the API — the
front-end keeps only lookups and the current session in memory.

### State

```js
state = {
  session: { id, username, name, role, employee_id },
  permissions: ['employees.view', ...],
  settings: { company_name, currency, work_rate, ... },
  lookups: { departments, positions, employees, leave_types, roles },
};
```

`loadLookups(true)` refreshes cached dropdown data after any org change.

## Backend

`HRMS-Server/api.php` is a single file with these sections:

1. **Config + helpers** — `respond()`, `fail()`, `body()`, type coercion,
   UUIDs, token signing, audit logging.
2. **CORS + headers** — JSON content type, `nosniff`, `DENY` framing,
   `Vary: Origin`, origin allow-list.
3. **Session check** — `require_auth($permission)` verifies the HMAC token,
   loads the user, checks `active` and `token_epoch`, checks permission.
   `require_superadmin()` adds a role check for the roles, security and archive
   areas that stay exclusive even if every permission is granted.
   A lightweight IP guard runs first and rejects requests from blocked
   addresses with `403`, skipping expired blocks.
4. **Router** — `switch ($action)` with one `case` per action.

Actions return `{ "ok": true, ... }`; failures return
`{ "ok": false, "error": "message" }` with a 4xx/5xx status.

### Authentication

1. `POST ?action=login` with `{ username, password }`.
2. Server verifies the bcrypt hash, issues:

   ```
   token = base64url(payload) + "." + base64url(HMAC-SHA256(payload, secret))
   payload = { uid, role, epoch, exp }
   ```

3. Every protected request sends `X-HRMS-Token: <token>`.
4. Server recomputes the HMAC, checks `exp`, re-reads the user, and compares
   `users.token_epoch` with the payload `epoch`.
5. Changing a password bumps the epoch, invalidating every existing token for
   that user. Deactivating or deleting an account is caught by the per-request
   user lookup, so access stops immediately as well.

There is no server-side session store, so any number of PHP workers can serve
requests.

Failed sign-ins are tracked per `(username, IP)` in `login_attempts`; five
failures inside 15 minutes block the IP for 15 minutes. Every attempt is appended
to `login_attempt_history` for the Security page and archive.

### Authorisation

Permissions are data, not code. `roles` + `role_permissions` define what each
role can do; `require_auth('employees.create')` enforces it. The front-end
mirrors the same keys through `hasPermission()` to hide buttons and nav items,
but the server is always the source of truth.

Employee-scoped data is filtered in SQL, not in the browser:

```php
if ($auth['role'] === 'employee' && $auth['employee_id']) {
    $sql .= ' AND a.employee_id = ?';
}
```

### Audit log

`log_action($action, $detail)` writes `user_id`, `username`, `action`,
`detail`, `ip`, `created_at` to `activity_log`. Covered events include login,
failed login, logout, every create/update/delete, payroll run, payslip status
and setting changes.

## Design system

`styles.css` defines the Horilla-inspired theme:

- orange brand (`--brand: #f97316`), warm page background, white cards
- sidebar with grouped navigation, avatar and sign-out
- KPI cards, badges, tabs, toolbars, tables, modals, toasts
- responsive breakpoint collapses the sidebar into an overlay
- shared classes used by all modules: `.card`, `.card-head`, `.table`,
  `.btn`, `.btn.ghost`, `.badge`, `.input`, `.select`, `.form-grid`, `.kv`,
  `.timeline`, `.bars`, `.progress`

## Adding a module

1. **Schema** — add tables to `database.sql` (use `CHAR(36)` UUID primary
   keys, `created_at`, `updated_at`, foreign keys with explicit ON DELETE).
2. **API** — add a `case 'my-thing':` block in `api.php`, call
   `require_auth('mything.view')`, use prepared statements, call
   `log_action()` on writes.
3. **Permission** — insert the key for the appropriate roles.
4. **UI** — create `70-my-thing.js`, add `renderMyThing()`, register it in the
   `NAV` array and `renderers` map, then add the script tag to `index.html`.
5. **Docs** — update `API.md`, `DATABASE.md` and `ROLES.md`.

## Conventions

- Table and column names: `snake_case`, plural tables.
- IDs: UUID v4 strings, so records can be created offline/imported without
  collisions.
- Dates: `DATE` for calendar days, `DATETIME` for punches and timestamps.
- Money: `DECIMAL(12,2)`, converted to float in list responses.
- Status values are human-readable (`Pending`, `Approved`, `Draft`, ...) and
  styled through `STATUS_MAP` in `00-core.js`.
- Errors are short sentences shown in a toast; never raw SQL.
