# Setup Guide

## Requirements

| Item | Minimum |
| --- | --- |
| Windows | 10 / 11 (scripts are `.bat`) |
| PHP | 8.1+ with `pdo_mysql` (XAMPP 8.2/8.5 is fine) |
| MySQL / MariaDB | 10.4+ (XAMPP MariaDB 10.11 tested) |
| Browser | Any modern browser (Chrome, Edge, Firefox) |

No Node.js, Composer, Python or Docker is required.

## Option A — one-click local run

1. Put the project folder anywhere (paths with spaces are fine).
2. Double-click `START-HRMS.bat`.
3. Wait for the browser to open `http://127.0.0.1:8060/`.
4. Sign in as `user` / `superadmin`.
5. Double-click `STOP-HRMS.bat` when finished.

`START-HRMS.bat` does four things:

1. Verifies `C:\xampp\php\php.exe` and `C:\xampp\mysql\bin\mysqld.exe` exist.
2. Starts MySQL if port 3306 is closed.
3. Checks `hrms_main.users`; if missing, imports
   `HRMS-Server\tools\create-mysql-user.sql` and `HRMS-Server\database.sql`.
4. Starts two PHP built-in servers and opens the app:
   - app: `http://127.0.0.1:8060/`
   - API: `http://127.0.0.1:8070/api.php`

If your XAMPP lives somewhere else, edit the `PHP`, `MYSQLD` and `MYSQL`
variables at the top of `HRMS-Server\start-hrms.bat`.

> The two minimised `php.exe` windows are the web servers. Closing them stops
> the app; that is the same as running `STOP-HRMS.bat`.

## Option B — manual setup

### 1. Create the database

```bat
cd "C:\path\to\HRMS - Hardened\HRMS-Server"
C:\xampp\mysql\bin\mysql.exe -u root < tools\create-mysql-user.sql
C:\xampp\mysql\bin\mysql.exe -u root < database.sql
```

Or use phpMyAdmin:

1. Import `tools/create-mysql-user.sql`.
2. Import `database.sql` (it creates and selects `hrms_main`).

`database.sql` is safe to re-run only in the sense that it recreates objects
with `CREATE TABLE IF NOT EXISTS` / `INSERT IGNORE`; to get a clean demo
dataset, drop `hrms_main` first. `tools\import-database.bat` does that for you:
it drops `hrms_main`, recreates the MySQL user, then re-imports
`database.sql`.

### 2. Check the configuration

`HRMS-Server/config.local.php`:

```php
'host' => '127.0.0.1',
'port' => 3306,
'db'   => 'hrms_main',
'user' => 'hrms_app',
'pass' => '5aaf1b15274ec939f767b5a5',
'token_secret' => '...',
'token_ttl'    => 28800, // 8 hours
```

`config.local.php` is intentionally separate from `config.example.php` so the
real secret never lands in a template. When deploying, replace the DB password
and `token_secret` with your own long random values.

### 3. Start PHP

Two terminals from the project folder:

```bat
C:\xampp\php\php.exe -S 127.0.0.1:8070 -t "HRMS-Server"
C:\xampp\php\php.exe -S 127.0.0.1:8060 -t "HRMS-System\app"
```

Then open `http://127.0.0.1:8060/`.

## Option C — serve through XAMPP Apache

1. Make the two folders reachable from `C:\xampp\htdocs`. Either copy them,
   or create directory junctions from an elevated command prompt:

   ```bat
   mklink /J "C:\xampp\htdocs\HRMS-System" "C:\Users\<you>\Desktop\HRMS - Hardened\HRMS-System"
   mklink /J "C:\xampp\htdocs\HRMS-Server" "C:\Users\<you>\Desktop\HRMS - Hardened\HRMS-Server"
   ```

2. Start Apache and MySQL in the XAMPP Control Panel.
3. Open `http://localhost/HRMS-System/app/index.html`.
4. The front-end detects the `/HRMS-System/` folder and calls
   `http://localhost/HRMS-Server/api.php`.

Any other layout works too — pass the API URL once in the address bar:

```
http://myserver/hrms/index.html?api=http://myserver/api/api.php
```

The override is saved in `localStorage` (`hrms_api`). To change it later,
open the app with a new `?api=...`, or clear site data.

> `HRMS-Server\.htaccess` blocks direct access to `config.local.php`,
> `tools/`, `*.sql` and log files when Apache serves the folder. PHP's
> built-in server ignores `.htaccess`; on a public server use Apache/Nginx
> with the provided rules or put `HRMS-Server` outside the document root.

## First-run checklist

- [ ] Login works for all six seeded accounts.
- [ ] Settings → Company profile has the right company name and currency.
- [ ] Settings → Work hours and payroll rates match your policy.
- [ ] Employees and departments are correct (or cleared).
- [ ] User Accounts: link each user to an employee record.
- [ ] Change every seeded password.
- [ ] Create your first real pay period.

## Maintenance

| Task | How |
| --- | --- |
| Re-import seed data | `HRMS-Server\tools\import-database.bat` |
| Backup | `mysqldump -u root hrms_main > hrms-YYYYMMDD.sql` |
| Restore | `mysql -u root hrms_main < hrms-YYYYMMDD.sql` |
| Stop web servers | `STOP-HRMS.bat` |
| Stop MySQL | `C:\xampp\mysql\bin\mysqladmin.exe -u root shutdown` |
| Reset a password | Sign in as Superadmin → User Accounts → Edit → New password |
| Clear a stuck login | Browser dev tools → Application → Local Storage → delete `hrms_token_v1` |

## Troubleshooting

**Port already in use (8060 / 8070).** Run `STOP-HRMS.bat`, or change the two
ports in `HRMS-Server\start-hrms.bat` and in
`HRMS-System\app\js\00-api-url.js`.

**"Cannot reach the server."** The API is not running, or `API_BASE` points
elsewhere. Open `http://127.0.0.1:8070/api.php?action=bootstrap` — it must
return JSON. Check the API address shown under the login form.

**CORS error in the console.** The browser blocks a different origin. Use the
built-in launcher, add the origin to `extra_origins` in
`config.local.php`, or serve both folders from the same Apache host.

**Login says invalid username or password.** Seeded accounts are created by
`database.sql`. Re-import, or reset the password through User Accounts.

**Charts/tables empty.** Check the API tab of dev tools; a 401 means the token
expired (sign in again), a 403 means the role lacks that permission.
