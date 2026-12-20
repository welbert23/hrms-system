# Roles & Permissions

Roles are stored in `roles` and grants in `role_permissions`. The server checks
a permission string on every action; the UI uses the same strings to decide
which navigation items and buttons to show.

## Permission matrix

| Permission | Superadmin | HR Manager | Manager | Employee |
| --- | :-: | :-: | :-: | :-: |
| `dashboard.view` | ✔ | ✔ | ✔ | ✔ |
| `employees.view` | ✔ | ✔ | ✔ | ✔ |
| `employees.create` | ✔ | ✔ | – | – |
| `employees.edit` | ✔ | ✔ | – | – |
| `employees.delete` | ✔ | ✔ | – | – |
| `departments.view` | ✔ | ✔ | ✔ | ✔ |
| `departments.manage` | ✔ | ✔ | – | – |
| `attendance.view` | ✔ | ✔ | ✔ | ✔ |
| `attendance.manage` | ✔ | ✔ | ✔ | – |
| `leave.view` | ✔ | ✔ | ✔ | ✔ |
| `leave.manage` | ✔ | ✔ | – | – |
| `leave.approve` | ✔ | ✔ | ✔ | – |
| `payroll.view` | ✔ | ✔ | – | ✔ |
| `payroll.manage` | ✔ | ✔ | – | – |
| `reports.view` | ✔ | ✔ | ✔ | – |
| `users.manage` | ✔ | – | – | – |
| `audit.view` | ✔ | ✔ | – | – |
| `settings.manage` | ✔ | ✔ | – | – |

49 grants total: 18 superadmin, 17 HR, 8 manager, 6 employee.

## What each role is for

### Superadmin
Full control of the system, including accounts. Only a Superadmin can create,
edit, disable or delete users. Multiple Superadmins are allowed; the server
refuses to delete the last active one and refuses self-deletion,
self-deactivation and self role changes.

### HR Manager
Runs HR day to day: employee records, departments/positions, attendance
corrections, leave decisions, payroll, reports, settings and the activity log.
Cannot manage user accounts (so HR cannot promote itself).

### Manager
Reads the employee directory and org structure, maintains attendance, approves
or rejects leave, and views reports. No payroll, no settings, no accounts, no
audit log.

### Employee
Self-service: sees the directory and org structure, times in/out, files and
cancels their own leave, and views their own payslips.

## Data scoping

Permissions decide *which pages/actions*, scoping decides *whose rows*:

| Role | Attendance rows | Leave rows | Payslips |
| --- | --- | --- | --- |
| Employee (not linked) | none | none | none |
| Employee (linked) | own only | own only | own only |
| Manager / HR / Superadmin | all | all | all (payroll.view) |

Scoping is applied inside SQL (`WHERE employee_id = ?`), so it cannot be
bypassed by changing a query string.

An employee account without `employee_id` can sign in but cannot file leave or
see payslips. Link it in **User Accounts → Linked employee**. Attendance is
encoded manually by HR/admin (`attendance.manage`); there is no employee punch.

## Changing access

1. Open **User Accounts → Roles & permissions** as a Superadmin and edit a role,
   or click **Add role** to create a custom one. Tick the exact permissions the
   role should have and save.
2. Or move a user to another role in **User Accounts → Edit → Role**.
3. Role changes take effect on the user's next API call; the token embeds the
   role but authorization is re-read from the database each request.

The four seeded roles cover the normal HR hierarchy. Custom roles can be created
in the UI (or inserted into `roles`) and granted any subset of the permission
keys above; the UI adapts automatically because it renders from the same keys.

Role rules:

- The **Superadmin** role is protected — it always keeps full access and cannot
  be edited or deleted.
- Built-in roles (`is_system = 1`) can have their permissions edited but cannot
  be deleted.
- A custom role can be deleted once no user is assigned to it.
- `users.manage` is always Superadmin-only; it is disabled in the role editor so
  a custom role cannot be granted account administration.

## Superadmin-only areas

Three pages are gated by role rather than by permission key, so they stay
exclusive even if a role is given every catalogued permission:

| Page | Purpose | Server guard |
| --- | --- | --- |
| **User Accounts → Roles & permissions** | Create/edit/delete roles and grants | `roles` action requires `role = superadmin` |
| **Security** | Failed sign-ins, lockouts, IP block/unblock | `security*` actions require `role = superadmin` |
| **Data Archive** | Export or purge historical rows by date range | `archive-*` actions require `role = superadmin` |

## Sign-in protection

Failed sign-ins are tracked per `(username, IP)`. Five failures within 15 minutes
block that IP for 15 minutes; the failed-attempt counter and block are lifted by
a successful sign-in or by a Superadmin in **Security → Unblock**. Every attempt
(success or failure) is recorded in `login_attempt_history`, which the **Data
Archive** can export or purge.

## Suggested real-world setup

| Seeded account | Name | HRMS role | Linked employee |
| --- | --- | --- | --- |
| `user` | User | Superadmin | – |
| `cauilan` | Cauilan Mike Lister | HR Manager | EMP-0001 |
| `capillo` | Capillo Amado | Employee | EMP-0002 |
| `mariano` | Mariano Raven | Employee | EMP-0003 |
| `verano` | Verano Welbert B. | Employee | EMP-0004 |
| `minowa` | Minowa Aiko C. | Employee | EMP-0005 |

These links enable self-service leave balances and payslips. You can change
them in **User Accounts → Edit → Linked employee**.
