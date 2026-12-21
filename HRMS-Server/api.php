<?php
/* =====================================================================
   HRMS - Human Resource Management System (PHP edition)
   Single API router for the SPA in HRMS-System/app.

   Every screen of the app talks to this file through ?action=...
   and real SQL is executed against MySQL/MariaDB.  All queries use
   PDO prepared statements; every action checks the caller's token and
   role permission before touching data.
   ===================================================================== */

ini_set('display_errors', '0');
ini_set('log_errors', '1');

function respond(array $data): void
{
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $message, int $code = 400): void
{
    http_response_code($code);
    respond(['ok' => false, 'error' => $message]);
}

$configFile = __DIR__ . '/config.local.php';
if (!is_file($configFile)) {
    fail('Server config missing. Copy config.example.php to config.local.php.', 500);
}
$cfg = require $configFile;

$DB_HOST = $cfg['db_host'] ?? '127.0.0.1';
$DB_NAME = $cfg['db_name'] ?? 'hrms_main';
$DB_USER = $cfg['db_user'] ?? 'root';
$DB_PASS = $cfg['db_pass'] ?? '';
$SECRET  = $cfg['secret']  ?? '';
$allowFileOrigin = !empty($cfg['allow_file_origin']);
$TOKEN_TTL = max(1, min(72, (int)($cfg['token_ttl_hours'] ?? 8))) * 3600;

if ($SECRET === '' || $SECRET === 'CHANGE_ME_TO_A_LONG_RANDOM_STRING') {
    fail('Server secret is not configured. Edit config.local.php.', 500);
}

date_default_timezone_set($cfg['timezone'] ?? 'Asia/Manila');

/* ------------------------------------------------------------------ CORS */
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$originHost = parse_url($origin, PHP_URL_HOST) ?: '';
$isLocalOrigin = in_array($originHost, ['localhost', '127.0.0.1', '::1'], true);
$allowedOrigins = array_merge(
    ['https://welbert23.github.io'],
    is_array($cfg['extra_origins'] ?? null) ? $cfg['extra_origins'] : []
);
if ($allowFileOrigin) $allowedOrigins[] = 'null';
$isGithubPagesOrigin = $origin !== '' && (bool)preg_match('#^https://[a-z0-9-]+\.github\.io$#i', $origin);
$isTunnelOrigin = $origin !== '' && (bool)preg_match('#^https://[a-z0-9.-]+\.(trycloudflare\.com|ngrok-free\.app|ngrok\.io|loca\.lt)$#i', $origin);
$originAllowed = $isLocalOrigin || $isGithubPagesOrigin || $isTunnelOrigin || in_array($origin, $allowedOrigins, true);
if ($origin !== '' && strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) === 'POST' && !$originAllowed) {
    fail('Origin not allowed.', 403);
}
if ($originAllowed) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-HRMS-Token');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
header('Cross-Origin-Resource-Policy: same-site');
if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
    header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($origin === 'null' && !$allowFileOrigin) {
    fail('Action not allowed from local file', 403);
}

/* --------------------------------------------------------------- helpers */
function uuidv4(): string
{
    $d = random_bytes(16);
    $d[6] = chr((ord($d[6]) & 0x0f) | 0x40);
    $d[8] = chr((ord($d[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($d), 4));
}

function body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === '' || $raw === false) return $_POST ?: [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function str_or(array $src, string $key, string $default = ''): string
{
    return isset($src[$key]) ? trim((string)$src[$key]) : $default;
}

function num_or(array $src, string $key, float $default = 0): float
{
    return isset($src[$key]) && is_numeric($src[$key]) ? (float)$src[$key] : $default;
}

function int_or(array $src, string $key, int $default = 0): int
{
    return isset($src[$key]) && is_numeric($src[$key]) ? (int)$src[$key] : $default;
}

function date_or_null(array $src, string $key): ?string
{
    $value = str_or($src, $key);
    if ($value === '') return null;
    $ts = strtotime($value);
    return $ts ? date('Y-m-d', $ts) : null;
}

function dt_or_null(?string $date, string $time): ?string
{
    if (!$date) return null;
    $time = trim($time);
    if ($time === '') return null;
    if (preg_match('/^\d{1,2}:\d{2}(:\d{2})?$/', $time)) {
        $time = strlen($time) === 5 ? $time . ':00' : $time;
        return $date . ' ' . $time;
    }
    $ts = strtotime($time);
    if (!$ts) return null;
    return date('Y-m-d H:i:s', $ts);
}

function hms(?string $datetime): string
{
    if (!$datetime) return '';
    $ts = strtotime($datetime);
    return $ts ? date('H:i', $ts) : '';
}

/* Attendance keeps the HRMS day status (Present/Late/etc.) separate from the
   current punch stage. The stage is derived from the six punch columns so old
   records remain valid without a data migration. */
function attendance_state(array $row): string
{
    if (empty($row['time_in'])) return 'out';
    if (!empty($row['time_out'])) return 'done';
    if (!empty($row['coffee_in'])) return 'back2';
    if (!empty($row['coffee_out'])) return 'coffee';
    if (!empty($row['lunch_in'])) return 'back';
    if (!empty($row['lunch_out'])) return 'lunch';
    return 'in';
}

function attendance_next(string $state): array
{
    return [
        'out'    => ['time_in'],
        'in'     => ['lunch_out', 'time_out'],
        'lunch'  => ['lunch_in'],
        'back'   => ['coffee_out', 'time_out'],
        'coffee' => ['coffee_in'],
        'back2'  => ['time_out'],
        'done'   => [],
    ][$state] ?? ['time_in'];
}

function attendance_state_label(string $state): string
{
    return [
        'out'    => 'Not timed in',
        'in'     => 'On duty',
        'lunch'  => 'Lunch break',
        'back'   => 'Back from lunch',
        'coffee' => 'Coffee break',
        'back2'  => 'Back from coffee',
        'done'   => 'Duty done',
    ][$state] ?? 'Not timed in';
}

function attendance_minutes(?string $from, ?string $to): ?int
{
    if (!$from || !$to) return null;
    $start = strtotime($from);
    $end = strtotime($to);
    if (!$start || !$end) return null;
    return max(0, (int)round(($end - $start) / 60));
}

function attendance_decorate(array $row): array
{
    $fields = ['time_in', 'lunch_out', 'lunch_in', 'coffee_out', 'coffee_in', 'time_out'];
    foreach ($fields as $field) {
        $row[$field . '_hms'] = hms($row[$field] ?? null);
    }
    $row['state'] = attendance_state($row);
    $row['state_label'] = attendance_state_label($row['state']);
    $row['next'] = attendance_next($row['state']);
    $row['lunch_minutes'] = attendance_minutes($row['lunch_out'] ?? null, $row['lunch_in'] ?? null);
    $row['coffee_minutes'] = attendance_minutes($row['coffee_out'] ?? null, $row['coffee_in'] ?? null);
    $row['break_minutes'] = (int)($row['lunch_minutes'] ?? 0) + (int)($row['coffee_minutes'] ?? 0);
    $row['net_minutes'] = null;
    if (!empty($row['time_in']) && !empty($row['time_out'])) {
        $worked = attendance_minutes($row['time_in'], $row['time_out']);
        if ($worked !== null) $row['net_minutes'] = max(0, $worked - $row['break_minutes']);
    }
    return $row;
}

function b64url(string $raw): string
{
    return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
}

function b64url_decode(string $raw): string|false
{
    $raw = strtr($raw, '-_', '+/');
    return base64_decode($raw . str_repeat('=', (4 - strlen($raw) % 4) % 4));
}

function issue_token(string $uid, string $role, int $epoch, string $secret, int $ttl): string
{
    $payload = ['uid' => $uid, 'role' => $role, 'epoch' => $epoch, 'exp' => time() + $ttl];
    $body = b64url(json_encode($payload, JSON_UNESCAPED_SLASHES));
    return $body . '.' . b64url(hash_hmac('sha256', $body, $secret, true));
}

/* ---------------------------------------------------------- DB connection */
try {
    $pdo = new PDO("mysql:host={$DB_HOST};dbname={$DB_NAME};charset=utf8mb4", $DB_USER, $DB_PASS, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
} catch (Throwable $e) {
    error_log('[HRMS] DB connection failed: ' . $e->getMessage());
    fail('Database unavailable. Check config.local.php and import database.sql.', 503);
}

/* --------------------------------------------------------------- settings */
$SETTINGS = [];
try {
    foreach ($pdo->query('SELECT skey, svalue FROM settings') as $row) {
        $SETTINGS[$row['skey']] = $row['svalue'];
    }
} catch (Throwable $e) {
    fail('Database is not initialised. Import database.sql first.', 503);
}

function setting(string $key, string $default = ''): string
{
    global $SETTINGS;
    return array_key_exists($key, $SETTINGS) ? (string)$SETTINGS[$key] : $default;
}

/* ------------------------------------------------- PH payroll tables */
/* SSS Circular 2024-006 (January 2025 onward): 15% of Monthly Salary
   Credit, employee share 5%. MSC is rounded down to the nearest 500,
   with a 5,000 floor and 35,000 ceiling. */
function sss_employee_share(float $monthlyComp): float
{
    $msc = floor(($monthlyComp + 250) / 500) * 500;
    $msc = max(5000, min(35000, $msc));
    return round($msc * 0.05, 2);
}

/* PhilHealth: 5% total, split 50/50. Employee share is 2.5% of monthly
   basic salary, using a 10,000 floor and 100,000 ceiling. */
function philhealth_employee_share(float $monthlyBasic, float $rate = 0.025, float $floor = 10000, float $ceiling = 100000): float
{
    $base = max($floor, min($ceiling, $monthlyBasic));
    return round($base * $rate, 2);
}

/* Pag-IBIG Circular 460: 2% employee share on monthly fund salary,
   capped at 10,000 fund salary (200 maximum). At 1,500 or below, 1%. */
function pagibig_employee_share(float $fundSalary, float $rate = 0.02, float $cap = 200, float $lowThreshold = 1500): float
{
    $base = max(0, min(10000, $fundSalary));
    $appliedRate = ($base > 0 && $base <= $lowThreshold) ? 0.01 : $rate;
    return round(min($base * $appliedRate, $cap), 2);
}

/* BIR Revised Withholding Tax Table (RR 11-2018, Annex E, 2023 onward). */
function withholding_tax(float $taxable, bool $semiMonthly = false): float
{
    if ($taxable <= 0) return 0.0;
    if ($semiMonthly) {
        if ($taxable <= 10417) return 0.0;
        if ($taxable <= 16666) return round(($taxable - 10417) * 0.15, 2);
        if ($taxable <= 33332) return round(937.50 + ($taxable - 16667) * 0.20, 2);
        if ($taxable <= 83332) return round(4270.70 + ($taxable - 33333) * 0.25, 2);
        if ($taxable <= 333332) return round(16770.70 + ($taxable - 83333) * 0.30, 2);
        return round(91770.70 + ($taxable - 333333) * 0.35, 2);
    }
    if ($taxable <= 20833) return 0.0;
    if ($taxable <= 33332) return round(($taxable - 20833) * 0.15, 2);
    if ($taxable <= 66666) return round(1875.00 + ($taxable - 33333) * 0.20, 2);
    if ($taxable <= 166666) return round(8541.80 + ($taxable - 66667) * 0.25, 2);
    if ($taxable <= 666666) return round(33541.80 + ($taxable - 166667) * 0.30, 2);
    return round(183541.80 + ($taxable - 666667) * 0.35, 2);
}

$SETTINGS_PUBLIC_KEYS = [
    'company_name', 'company_address', 'company_email', 'currency',
    'work_start', 'work_end', 'late_grace_minutes', 'overtime_rate',
    'daily_rate', 'ot_rate_per_hour',
    'philhealth_rate', 'philhealth_floor', 'philhealth_ceiling',
    'pagibig_rate', 'pagibig_cap', 'pagibig_low_threshold',
];

$SETTINGS_RULES = [
    'company_name' => ['type' => 'text', 'max' => 120],
    'company_address' => ['type' => 'text', 'max' => 255],
    'company_email' => ['type' => 'email', 'max' => 150],
    'currency' => ['type' => 'enum', 'values' => ['PHP']],
    'work_start' => ['type' => 'time'],
    'work_end' => ['type' => 'time'],
    'late_grace_minutes' => ['type' => 'int', 'min' => 0, 'max' => 240],
    'overtime_rate' => ['type' => 'float', 'min' => 0, 'max' => 10],
    'daily_rate' => ['type' => 'float', 'min' => 0, 'max' => 100000],
    'ot_rate_per_hour' => ['type' => 'float', 'min' => 0, 'max' => 100000],
    'philhealth_rate' => ['type' => 'float', 'min' => 0, 'max' => 1],
    'philhealth_floor' => ['type' => 'float', 'min' => 0, 'max' => 1000000],
    'philhealth_ceiling' => ['type' => 'float', 'min' => 0, 'max' => 10000000],
    'pagibig_rate' => ['type' => 'float', 'min' => 0, 'max' => 1],
    'pagibig_cap' => ['type' => 'float', 'min' => 0, 'max' => 100000],
    'pagibig_low_threshold' => ['type' => 'float', 'min' => 0, 'max' => 1000000],
    'sss_rate' => ['type' => 'float', 'min' => 0, 'max' => 1], // legacy
    'tax_exempt_threshold' => ['type' => 'float', 'min' => 0, 'max' => 10000000], // legacy
];

function public_settings(): array
{
    global $SETTINGS_PUBLIC_KEYS;
    $out = [];
    foreach ($SETTINGS_PUBLIC_KEYS as $key) $out[$key] = setting($key);
    return $out;
}

/* ------------------------------------------------------------------- auth */
$AUTH = null;
$PERMS = [];
$TOKEN_RAW = $_SERVER['HTTP_X_HRMS_TOKEN'] ?? '';

function perms_for_role(string $role): array
{
    global $pdo;
    $stmt = $pdo->prepare('SELECT permission_key FROM role_permissions WHERE role_key = ?');
    $stmt->execute([$role]);
    return array_column($stmt->fetchAll(), 'permission_key');
}

if ($TOKEN_RAW !== '') {
    $parts = explode('.', $TOKEN_RAW);
    if (count($parts) === 2) {
        [$body, $sig] = $parts;
        $expected = b64url(hash_hmac('sha256', $body, $SECRET, true));
        if (hash_equals($expected, $sig)) {
            $decoded = b64url_decode($body);
            $payload = $decoded !== false ? json_decode($decoded, true) : null;
            if (is_array($payload) && ($payload['exp'] ?? 0) >= time()) {
                $stmt = $pdo->prepare('SELECT id, username, name, email, phone, address, role, employee_id, token_epoch, active FROM users WHERE id = ?');
                $stmt->execute([$payload['uid'] ?? '']);
                $user = $stmt->fetch();
                if ($user && (int)$user['active'] === 1 && (int)$user['token_epoch'] === (int)($payload['epoch'] ?? -1)) {
                    $AUTH = $user;
                    $PERMS = perms_for_role($user['role']);
                }
            }
        }
    }
}

function has_perm(string $perm): bool
{
    global $PERMS;
    return in_array($perm, $PERMS, true);
}

function require_auth(?string $perm = null): array
{
    global $AUTH;
    if (!$AUTH) fail('Session expired. Please sign in again.', 401);
    if ($perm !== null && !has_perm($perm)) fail('You do not have permission to do that.', 403);
    return $AUTH;
}

function require_any(array $perms): array
{
    foreach ($perms as $perm) {
        if (has_perm($perm)) return require_auth();
    }
    fail('You do not have permission to do that.', 403);
}

function log_action(string $action, string $detail = ''): void
{
    global $pdo, $AUTH;
    try {
        $stmt = $pdo->prepare('INSERT INTO activity_log (user_id, username, action, detail, ip, created_at) VALUES (?,?,?,?,?,NOW())');
        $stmt->execute([
            $AUTH['id'] ?? null,
            $AUTH['username'] ?? 'system',
            substr($action, 0, 80),
            substr($detail, 0, 500),
            $_SERVER['REMOTE_ADDR'] ?? '',
        ]);
    } catch (Throwable $e) {
        error_log('[HRMS] audit log failed: ' . $e->getMessage());
    }
}

/* Lightweight DB-backed throttle for mutating endpoints. Fails open if the
   rate-limit table is not available so an old database copy still works. */
function rate_limit(string $bucket, int $limit, int $windowSeconds): void
{
    global $pdo, $REQUEST_IP, $AUTH;
    if ($REQUEST_IP === '') return;
    $now = time();
    $identity = $AUTH['id'] ?? ('ip:' . $REQUEST_IP);
    $key = substr($identity . '|' . $bucket, 0, 180);
    try {
        $stmt = $pdo->prepare('SELECT hits, window_start, blocked_until FROM api_rate_limits WHERE bucket = ?');
        $stmt->execute([$key]);
        $row = $stmt->fetch();
        if (!$row) {
            $pdo->prepare('INSERT INTO api_rate_limits (bucket, hits, window_start, blocked_until) VALUES (?,1,?,NULL)')
                ->execute([$key, $now]);
            return;
        }
        $blockedUntil = (int)($row['blocked_until'] ?? 0);
        if ($blockedUntil > $now) fail('Too many requests. Try again later.', 429);
        if ($now - (int)$row['window_start'] >= $windowSeconds) {
            $pdo->prepare('UPDATE api_rate_limits SET hits=1, window_start=?, blocked_until=NULL WHERE bucket=?')
                ->execute([$now, $key]);
            return;
        }
        $hits = (int)$row['hits'] + 1;
        if ($hits > $limit) {
            $pdo->prepare('UPDATE api_rate_limits SET hits=?, blocked_until=? WHERE bucket=?')
                ->execute([$hits, $now + $windowSeconds, $key]);
            fail('Too many requests. Try again later.', 429);
        }
        $pdo->prepare('UPDATE api_rate_limits SET hits=? WHERE bucket=?')->execute([$hits, $key]);
    } catch (Throwable $e) {
        /* Fail open: rate limiting is defense-in-depth, not the auth layer. */
    }
}

function session_payload(): array
{
    global $AUTH, $PERMS, $SETTINGS;
    if (!$AUTH) return ['user' => null, 'permissions' => []];
    $user = $AUTH;
    unset($user['token_epoch'], $user['active']);
    $stmt = null;
    return ['user' => $user, 'permissions' => $PERMS];
}

/* ------------------------------------------------------ superadmin tools */
function require_superadmin(): array
{
    $auth = require_auth();
    if (($auth['role'] ?? '') !== 'superadmin') {
        fail('Only a Superadmin can do that.', 403);
    }
    return $auth;
}

function normalize_ip(string $ip): ?string
{
    $ip = trim($ip);
    if ($ip === '') return null;
    $packed = @inet_pton($ip);
    if ($packed === false) return null;
    if (strlen($packed) === 16 && substr($packed, 0, 12) === str_repeat("\0", 10) . "\xff\xff") {
        $packed = substr($packed, 12);
    }
    $normalized = @inet_ntop($packed);
    return $normalized === false ? null : strtolower($normalized);
}

function client_ip(): string
{
    return normalize_ip((string)($_SERVER['REMOTE_ADDR'] ?? '')) ?? '';
}

function record_login_history(string $username, string $ip, string $outcome): void
{
    global $pdo;
    try {
        $pdo->prepare('INSERT INTO login_attempt_history (username, ip, attempted_at, outcome) VALUES (?,?,NOW(),?)')
            ->execute([substr($username, 0, 100), substr($ip, 0, 64), $outcome === 'success' ? 'success' : 'failed']);
    } catch (Throwable $e) {
        error_log('[HRMS] login history failed: ' . $e->getMessage());
    }
}

function permission_catalog(): array
{
    return [
        'dashboard' => ['label' => 'Dashboard', 'permissions' => [
            ['key' => 'dashboard.view', 'label' => 'View the dashboard'],
        ]],
        'employees' => ['label' => 'Employees', 'permissions' => [
            ['key' => 'employees.view', 'label' => 'View employees'],
            ['key' => 'employees.create', 'label' => 'Add employees'],
            ['key' => 'employees.edit', 'label' => 'Edit employees'],
            ['key' => 'employees.delete', 'label' => 'Delete employees'],
        ]],
        'departments' => ['label' => 'Departments & positions', 'permissions' => [
            ['key' => 'departments.view', 'label' => 'View departments and positions'],
            ['key' => 'departments.manage', 'label' => 'Add / edit / delete departments and positions'],
        ]],
        'attendance' => ['label' => 'Attendance', 'permissions' => [
            ['key' => 'attendance.view', 'label' => 'View attendance'],
            ['key' => 'attendance.manage', 'label' => 'Record / edit attendance'],
        ]],
        'leave' => ['label' => 'Leave', 'permissions' => [
            ['key' => 'leave.view', 'label' => 'View leave requests'],
            ['key' => 'leave.manage', 'label' => 'File and edit leave requests'],
            ['key' => 'leave.approve', 'label' => 'Approve or reject leave'],
        ]],
        'payroll' => ['label' => 'Payroll', 'permissions' => [
            ['key' => 'payroll.view', 'label' => 'View payroll and payslips'],
            ['key' => 'payroll.manage', 'label' => 'Run payroll and edit payslips'],
        ]],
        'reports' => ['label' => 'Reports', 'permissions' => [
            ['key' => 'reports.view', 'label' => 'View reports'],
        ]],
        'users' => ['label' => 'User accounts', 'permissions' => [
            ['key' => 'users.manage', 'label' => 'Create / edit / delete user accounts (Superadmin only)'],
        ]],
        'audit' => ['label' => 'Activity log', 'permissions' => [
            ['key' => 'audit.view', 'label' => 'View the activity log'],
        ]],
        'settings' => ['label' => 'System settings', 'permissions' => [
            ['key' => 'settings.manage', 'label' => 'Change company and payroll settings'],
        ]],
    ];
}

function role_definitions(): array
{
    global $pdo;
    $roles = $pdo->query('SELECT role_key, name, is_system FROM roles ORDER BY is_system DESC, name')->fetchAll();
    foreach ($roles as &$role) {
        $stmt = $pdo->prepare('SELECT permission_key FROM role_permissions WHERE role_key = ? ORDER BY permission_key');
        $stmt->execute([$role['role_key']]);
        $role['permissions'] = array_column($stmt->fetchAll(), 'permission_key');
        $role['is_system'] = (bool)$role['is_system'];
    }
    unset($role);
    return $roles;
}

function archive_datasets(): array
{
    return [
        'attendance' => [
            'label' => 'Attendance records', 'table' => 'attendance', 'date_column' => 'work_date',
            'source' => 'HR-encoded daily time records', 'id_column' => 'id',
        ],
        'leave' => [
            'label' => 'Leave requests', 'table' => 'leave_requests', 'date_column' => 'start_date',
            'source' => 'Filed leave and decisions', 'id_column' => 'id',
        ],
        'payroll' => [
            'label' => 'Payslips', 'table' => 'payslips', 'date_column' => 'created_at',
            'source' => 'Generated payroll lines', 'id_column' => 'id',
        ],
        'activity' => [
            'label' => 'Activity log', 'table' => 'activity_log', 'date_column' => 'created_at',
            'source' => 'Audit trail of every action', 'id_column' => 'id',
        ],
        'security' => [
            'label' => 'Sign-in history', 'table' => 'login_attempt_history', 'date_column' => 'attempted_at',
            'source' => 'Successful and failed sign-in attempts', 'id_column' => 'id',
        ],
    ];
}

$REQUEST_IP = client_ip();
if ($REQUEST_IP !== '') {
    try {
        $stmt = $pdo->prepare('SELECT blocked_until FROM ip_blocks WHERE ip = ? LIMIT 1');
        $stmt->execute([$REQUEST_IP]);
        $block = $stmt->fetch();
        if ($block && ($block['blocked_until'] === null || (int)$block['blocked_until'] > time())) {
            fail('Access from this IP address is blocked.', 403);
        }
        if ($block && $block['blocked_until'] !== null) {
            $pdo->prepare('DELETE FROM ip_blocks WHERE ip = ? AND blocked_until IS NOT NULL AND blocked_until <= ?')
                ->execute([$REQUEST_IP, time()]);
        }
    } catch (Throwable $e) {
        /* Security tables may not exist yet on an old database copy. */
    }
}

$action = strtolower(trim((string)($_GET['action'] ?? 'bootstrap')));
if ($action === '') fail('Missing action.', 400);

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$mutating = [
    'login', 'logout', 'change-password',
    'employee-save', 'employee-delete',
    'branch-save', 'branch-delete',
    'department-save', 'department-delete',
    'position-save', 'position-delete',
    'attendance-bulk', 'attendance-save', 'attendance-delete',
    'leave-type-save', 'leave-type-delete',
    'leave-save', 'leave-delete', 'leave-decide',
    'payroll-period-save', 'payroll-period-delete', 'payroll-run',
    'payslip-save', 'payslip-status', 'payslip-delete',
    'user-save', 'user-delete',
    'security-block-ip', 'security-unblock-ip',
    'archive-purge', 'settings-save',
    'holiday-save', 'holiday-delete', 'holiday-import',
    'shift-save', 'shift-delete',
    'document-save', 'document-delete',
    'leave-adjustment-save', 'leave-adjustment-delete',
    'salary-component-save', 'salary-component-delete',
    'employee-component-save', 'employee-component-delete',
    'loan-save', 'loan-payment', 'loan-delete',
    'job-save', 'job-delete', 'candidate-save', 'candidate-stage', 'candidate-delete',
    'onboarding-save', 'onboarding-toggle',
    'performance-save', 'performance-delete',
    'training-save', 'training-delete',
    'asset-save', 'asset-delete',
    'notification-read', 'notification-save', 'event-save', 'event-delete',
    'import-employees', 'import-attendance',
    'employee-archive', 'employee-restore',
];
if (in_array($action, $mutating, true) && $method !== 'POST') {
    fail('POST method required.', 405);
}
if ($action === 'roles' && !in_array($method, ['GET', 'POST'], true)) {
    fail('Method not allowed.', 405);
}
if ($method === 'POST' && $action !== 'login') {
    if ($action === 'change-password') {
        rate_limit('change-password', 10, 900);
    } elseif (in_array($action, $mutating, true) || $action === 'roles') {
        rate_limit('mutate', 120, 300);
    }
}

/* =====================================================================
   ROUTES
   ===================================================================== */
switch ($action) {

    /* ---------------------------------------------------------- public */
    case 'bootstrap': {
        $session = session_payload();
        respond([
            'ok' => true,
            'session' => $session['user'],
            'permissions' => $session['permissions'],
            'settings' => public_settings(),
            'roles' => array_map(
                fn($r) => ['role_key' => $r['role_key'], 'name' => $r['name']],
                $pdo->query('SELECT role_key, name FROM roles ORDER BY is_system DESC, name')->fetchAll()
            ),
        ]);
    }

    case 'login': {
        $in = body();
        $username = str_or($in, 'username');
        $password = (string)($in['password'] ?? '');
        if ($username === '' || $password === '') fail('Username and password are required.');

        $ip = client_ip();
        $attemptKey = strtolower($username);
        $now = time();
        $attempt = null;
        if ($ip !== '') {
            try {
                $stmt = $pdo->prepare('SELECT fails, first_fail, last_fail FROM login_attempts WHERE username = ? AND ip = ? LIMIT 1');
                $stmt->execute([$attemptKey, $ip]);
                $attempt = $stmt->fetch() ?: null;
                if ($attempt && (int)$attempt['fails'] >= 5 && (int)$attempt['last_fail'] + 900 > $now) {
                    fail('Too many failed attempts. Please try again in a few minutes.', 429);
                }
            } catch (Throwable $e) {
                $attempt = null;
            }
        }

        $stmt = $pdo->prepare('SELECT * FROM users WHERE username = ? LIMIT 1');
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user || (int)$user['active'] !== 1 || !password_verify($password, $user['password'])) {
            log_action('login_failed', 'username=' . $username);
            record_login_history($attemptKey, $ip, 'failed');
            if ($ip !== '') {
                $fails = $attempt ? (int)$attempt['fails'] + 1 : 1;
                try {
                    if ($attempt) {
                        $pdo->prepare('UPDATE login_attempts SET fails = ?, last_fail = ? WHERE username = ? AND ip = ?')
                            ->execute([$fails, $now, $attemptKey, $ip]);
                    } else {
                        $pdo->prepare('INSERT INTO login_attempts (username, ip, fails, first_fail, last_fail) VALUES (?,?,1,?,?)')
                            ->execute([$attemptKey, $ip, $now, $now]);
                    }
                    if ($fails >= 5) {
                        $pdo->prepare(
                            'INSERT INTO ip_blocks (ip, reason, blocked_by, created_at, blocked_until) VALUES (?,?,?,NOW(),?)
                             ON DUPLICATE KEY UPDATE reason = VALUES(reason), blocked_by = VALUES(blocked_by),
                               blocked_until = VALUES(blocked_until)'
                        )->execute([$ip, 'Too many failed sign-in attempts', 'system', $now + 900]);
                        fail('Too many failed attempts. This IP is blocked for 15 minutes.', 429);
                    }
                } catch (Throwable $e) {
                    error_log('[HRMS] login attempt tracking failed: ' . $e->getMessage());
                }
            }
            fail('Invalid username or password.', 401);
        }

        if ($ip !== '') {
            try {
                $pdo->prepare('DELETE FROM login_attempts WHERE username = ? AND ip = ?')->execute([$attemptKey, $ip]);
            } catch (Throwable $e) { /* ignore */ }
        }
        record_login_history($attemptKey, $ip, 'success');

        $token = issue_token($user['id'], $user['role'], (int)$user['token_epoch'], $SECRET, $TOKEN_TTL);
        $AUTH = $user;
        $PERMS = perms_for_role($user['role']);
        log_action('login', 'Signed in');

        respond([
            'ok' => true,
            'token' => $token,
            'session' => [
                'id' => $user['id'],
                'username' => $user['username'],
                'name' => $user['name'],
                'role' => $user['role'],
                'employee_id' => $user['employee_id'],
            ],
            'permissions' => $PERMS,
            'settings' => public_settings(),
        ]);
    }

    case 'logout': {
        if ($AUTH) {
            $pdo->prepare('UPDATE users SET token_epoch = token_epoch + 1, updated_at = NOW() WHERE id = ?')
                ->execute([$AUTH['id']]);
            log_action('logout', 'Signed out');
        }
        respond(['ok' => true]);
    }

    case 'change-password': {
        $auth = require_auth();
        $in = body();
        $current = (string)($in['current_password'] ?? '');
        $next = (string)($in['new_password'] ?? '');
        $confirm = (string)($in['confirm_password'] ?? '');
        if ($current === '' || $next === '' || $confirm === '') fail('Current password, new password and confirmation are required.');
        if (strlen($next) < 8) fail('New password must be at least 8 characters.');
        if ($next !== $confirm) fail('New password and confirmation do not match.');
        if ($current === $next) fail('New password must be different from the current password.');

        $stmt = $pdo->prepare('SELECT password, token_epoch FROM users WHERE id = ?');
        $stmt->execute([$auth['id']]);
        $row = $stmt->fetch();
        if (!$row || !password_verify($current, $row['password'])) fail('Current password is incorrect.', 403);

        $newEpoch = ((int)$row['token_epoch']) + 1;
        $pdo->prepare('UPDATE users SET password = ?, token_epoch = ?, updated_at = NOW() WHERE id = ?')
            ->execute([password_hash($next, PASSWORD_DEFAULT), $newEpoch, $auth['id']]);
        log_action('user.password_change', 'Changed own password');

        $token = issue_token($auth['id'], $auth['role'], $newEpoch, $SECRET, $TOKEN_TTL);
        $AUTH = array_merge($AUTH, ['token_epoch' => $newEpoch]);
        respond(['ok' => true, 'token' => $token, 'session' => session_payload()['user']]);
    }

    case 'me': {
        require_auth();
        respond(['ok' => true, 'session' => session_payload()['user'], 'permissions' => $PERMS, 'settings' => public_settings()]);
    }

    /* ------------------------------------------------------- lookups */
    case 'lookups': {
        require_auth();
        $departments = $pdo->query('SELECT id, name FROM departments ORDER BY name')->fetchAll();
        $positions = $pdo->query('SELECT id, title, department_id FROM positions ORDER BY title')->fetchAll();
        $branches = $pdo->query('SELECT id, name, code, address FROM branches ORDER BY name')->fetchAll();
        $employees = $pdo->query("SELECT id, emp_code, first_name, last_name, department_id, position_id, branch_id, shift_id, status FROM employees WHERE archived_at IS NULL ORDER BY last_name, first_name")->fetchAll();
        foreach ($employees as &$e) $e['name'] = trim($e['first_name'] . ' ' . $e['last_name']);
        unset($e);
        $leaveTypes = $pdo->query('SELECT id, name, days_per_year, paid, carry_over, max_carry_days, expiry_months, exclude_holidays FROM leave_types ORDER BY name')->fetchAll();
        $shifts = $pdo->query('SELECT id, name, time_in, time_out FROM shifts ORDER BY time_in, name')->fetchAll();
        $roles = $pdo->query('SELECT role_key, name FROM roles ORDER BY is_system DESC, name')->fetchAll();
        respond([
            'ok' => true,
            'departments' => $departments,
            'positions' => $positions,
            'branches' => $branches,
            'employees' => $employees,
            'leave_types' => $leaveTypes,
            'shifts' => $shifts,
            'roles' => $roles,
            'settings' => public_settings(),
        ]);
    }

    /* ----------------------------------------------------- dashboard */
    case 'dashboard': {
        $auth = require_auth('dashboard.view');
        $today = date('Y-m-d');

        $stats = [
            'employees'      => (int)$pdo->query('SELECT COUNT(*) FROM employees')->fetchColumn(),
            'active'         => (int)$pdo->query("SELECT COUNT(*) FROM employees WHERE status = 'Active'")->fetchColumn(),
            'departments'    => (int)$pdo->query('SELECT COUNT(*) FROM departments')->fetchColumn(),
            'present_today'  => 0,
            'late_today'     => 0,
            'on_leave_today' => 0,
            'pending_leave'  => (int)$pdo->query("SELECT COUNT(*) FROM leave_requests WHERE status = 'Pending'")->fetchColumn(),
        ];

        $stmt = $pdo->prepare('SELECT status, COUNT(*) AS c FROM attendance WHERE work_date = ? GROUP BY status');
        $stmt->execute([$today]);
        foreach ($stmt->fetchAll() as $row) {
            if ($row['status'] === 'Present') $stats['present_today'] = (int)$row['c'];
            if ($row['status'] === 'Late') $stats['late_today'] = (int)$row['c'];
            if (in_array($row['status'], ['Leave', 'On Leave'], true)) $stats['on_leave_today'] += (int)$row['c'];
        }

        $headcount = $pdo->query(
            "SELECT d.name, COUNT(e.id) AS total
             FROM departments d LEFT JOIN employees e ON e.department_id = d.id
             GROUP BY d.id, d.name ORDER BY total DESC, d.name"
        )->fetchAll();
        foreach ($headcount as &$row) $row['total'] = (int)$row['total'];
        unset($row);

        $trend = [];
        for ($i = 6; $i >= 0; $i--) {
            $day = date('Y-m-d', strtotime("-{$i} days"));
            $stmt = $pdo->prepare(
                "SELECT
                   SUM(status = 'Present') AS present,
                   SUM(status = 'Late') AS late,
                   SUM(status IN ('Absent')) AS absent
                 FROM attendance WHERE work_date = ?"
            );
            $stmt->execute([$day]);
            $row = $stmt->fetch() ?: [];
            $trend[] = [
                'date'    => $day,
                'label'   => date('D', strtotime($day)),
                'present' => (int)($row['present'] ?? 0),
                'late'    => (int)($row['late'] ?? 0),
                'absent'  => (int)($row['absent'] ?? 0),
            ];
        }

        $pending = $pdo->query(
            "SELECT l.id, l.start_date, l.end_date, l.days, l.status, l.created_at,
                    t.name AS leave_type,
                    CONCAT(e.first_name, ' ', e.last_name) AS employee,
                    e.emp_code
             FROM leave_requests l
             JOIN employees e ON e.id = l.employee_id
             JOIN leave_types t ON t.id = l.leave_type_id
             WHERE l.status = 'Pending'
             ORDER BY l.created_at DESC LIMIT 6"
        )->fetchAll();

        $recent = $pdo->query(
            'SELECT username, action, detail, created_at FROM activity_log ORDER BY id DESC LIMIT 8'
        )->fetchAll();

        $payroll = $pdo->query(
            "SELECT p.name, p.status,
                    COALESCE(SUM(s.net_pay), 0) AS net_total,
                    COUNT(s.id) AS payslips
             FROM payroll_periods p
             LEFT JOIN payslips s ON s.period_id = p.id
             WHERE p.id = (SELECT id FROM payroll_periods ORDER BY start_date DESC, created_at DESC LIMIT 1)
             GROUP BY p.id"
        )->fetch();

        respond([
            'ok' => true,
            'stats' => $stats,
            'headcount' => $headcount,
            'attendance_trend' => $trend,
            'pending_leave' => $pending,
            'recent_activity' => $recent,
            'payroll' => $payroll ?: null,
            'today' => $today,
            'self' => ['employee_id' => $auth['employee_id']],
        ]);
    }

    /* ----------------------------------------------------- employees */
    case 'employees': {
        require_auth('employees.view');
        $q = trim((string)($_GET['q'] ?? ''));
        $dept = trim((string)($_GET['department_id'] ?? ''));
        $branch = trim((string)($_GET['branch_id'] ?? ''));
        $status = trim((string)($_GET['status'] ?? ''));

        $sql = "SELECT e.*, d.name AS department, p.title AS position, b.name AS branch,
                       s.name AS shift, CONCAT(m.first_name, ' ', m.last_name) AS manager
                FROM employees e
                LEFT JOIN departments d ON d.id = e.department_id
                LEFT JOIN positions p ON p.id = e.position_id
                LEFT JOIN branches b ON b.id = e.branch_id
                LEFT JOIN shifts s ON s.id = e.shift_id
                LEFT JOIN employees m ON m.id = e.manager_id
                WHERE " . ($status === 'Archived' ? 'e.archived_at IS NOT NULL' : 'e.archived_at IS NULL');
        $args = [];
        if ($status === 'Archived') $status = '';
        if ($q !== '') {
            $sql .= ' AND (e.first_name LIKE ? OR e.last_name LIKE ? OR e.emp_code LIKE ? OR e.email LIKE ?)';
            $like = '%' . $q . '%';
            array_push($args, $like, $like, $like, $like);
        }
        if ($dept !== '') { $sql .= ' AND e.department_id = ?'; $args[] = $dept; }
        if ($branch !== '') { $sql .= ' AND e.branch_id = ?'; $args[] = $branch; }
        if ($status !== '') { $sql .= ' AND e.status = ?'; $args[] = $status; }
        $sql .= ' ORDER BY e.last_name, e.first_name LIMIT 500';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($args);
        $rows = $stmt->fetchAll();
        foreach ($rows as &$row) $row['basic_salary'] = (float)$row['basic_salary'];
        unset($row);
        respond(['ok' => true, 'rows' => $rows]);
    }

    case 'employee-get': {
        require_auth('employees.view');
        $id = (string)($_GET['id'] ?? '');
        $stmt = $pdo->prepare(
            "SELECT e.*, d.name AS department, p.title AS position, b.name AS branch,
                    s.name AS shift, m.emp_code AS manager_code, CONCAT(m.first_name, ' ', m.last_name) AS manager
             FROM employees e
             LEFT JOIN departments d ON d.id = e.department_id
             LEFT JOIN positions p ON p.id = e.position_id
             LEFT JOIN branches b ON b.id = e.branch_id
             LEFT JOIN shifts s ON s.id = e.shift_id
             LEFT JOIN employees m ON m.id = e.manager_id
             WHERE e.id = ?"
        );
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) fail('Employee not found.', 404);
        $row['basic_salary'] = (float)$row['basic_salary'];
        respond(['ok' => true, 'row' => $row]);
    }

    case 'employee-save': {
        $isUpdate = str_or(body(), 'id') !== '';
        require_auth($isUpdate ? 'employees.edit' : 'employees.create');
        $in = body();
        $id = str_or($in, 'id') ?: uuidv4();

        $first = str_or($in, 'first_name');
        $last  = str_or($in, 'last_name');
        $email = str_or($in, 'email');
        if ($first === '' || $last === '') fail('First name and last name are required.');
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Enter a valid email address, or leave it blank.');

        $code = str_or($in, 'emp_code');
        if ($code === '') {
            $max = (int)$pdo->query("SELECT COALESCE(MAX(CAST(SUBSTRING(emp_code, 5) AS UNSIGNED)), 0) FROM employees WHERE emp_code LIKE 'EMP-%'")->fetchColumn();
            $code = 'EMP-' . str_pad((string)($max + 1), 4, '0', STR_PAD_LEFT);
        }

        $dup = $pdo->prepare("SELECT id FROM employees WHERE (emp_code = ? OR (email <> '' AND email = ?)) AND id <> ?");
        $dup->execute([$code, $email, $id]);
        if ($dup->fetch()) fail('Employee code or email is already used by another employee.');

        $dept   = str_or($in, 'department_id') ?: null;
        $pos    = str_or($in, 'position_id') ?: null;
        $branch = str_or($in, 'branch_id') ?: null;
        $mgr    = str_or($in, 'manager_id') ?: null;
        if ($mgr === $id) $mgr = null;

        $args = [
            $code,
            $first,
            str_or($in, 'middle_name'),
            $last,
            $email,
            str_or($in, 'phone'),
            str_or($in, 'gender'),
            date_or_null($in, 'dob'),
            str_or($in, 'address'),
            $dept,
            $pos,
            $branch,
            $mgr,
            date_or_null($in, 'hire_date'),
            str_or($in, 'employment_type', 'Full-time') ?: 'Full-time',
            str_or($in, 'status', 'Active') ?: 'Active',
            num_or($in, 'basic_salary'),
            str_or($in, 'tin'),
            str_or($in, 'sss_no'),
            str_or($in, 'philhealth_no'),
            str_or($in, 'pagibig_no'),
            str_or($in, 'civil_status'),
            str_or($in, 'citizenship', 'Filipino') ?: 'Filipino',
            str_or($in, 'emergency_name'),
            str_or($in, 'emergency_relation'),
            str_or($in, 'emergency_phone'),
            str_or($in, 'shift_id') ?: null,
        ];

        if ($isUpdate) {
            $stmt = $pdo->prepare(
                'UPDATE employees SET emp_code=?, first_name=?, middle_name=?, last_name=?, email=?,
                        phone=?, gender=?, dob=?, address=?, department_id=?, position_id=?, branch_id=?,
                        manager_id=?, hire_date=?, employment_type=?, status=?, basic_salary=?,
                        tin=?, sss_no=?, philhealth_no=?, pagibig_no=?, civil_status=?, citizenship=?,
                        emergency_name=?, emergency_relation=?, emergency_phone=?, shift_id=?,
                        updated_at=NOW()
                 WHERE id=?'
            );
            $args[] = $id;
            $stmt->execute($args);
            log_action('employee.update', $code . ' — ' . $first . ' ' . $last);
        } else {
            $stmt = $pdo->prepare(
                'INSERT INTO employees
                   (id, emp_code, first_name, middle_name, last_name, email, phone, gender, dob, address,
                    department_id, position_id, branch_id, manager_id, hire_date, employment_type,
                    status, basic_salary, tin, sss_no, philhealth_no, pagibig_no, civil_status,
                    citizenship, emergency_name, emergency_relation, emergency_phone, shift_id,
                    created_at, updated_at)
                 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())'
            );
            array_unshift($args, $id);
            $stmt->execute($args);
            log_action('employee.create', $code . ' — ' . $first . ' ' . $last);
        }

        respond(['ok' => true, 'id' => $id]);
    }

    case 'employee-delete': {
        require_auth('employees.delete');
        $in = body();
        $id = str_or($in, 'id');
        $stmt = $pdo->prepare('SELECT emp_code, first_name, last_name FROM employees WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) fail('Employee not found.', 404);
        $pdo->prepare('DELETE FROM employees WHERE id = ?')->execute([$id]);
        log_action('employee.delete', $row['emp_code'] . ' — ' . $row['first_name'] . ' ' . $row['last_name']);
        respond(['ok' => true]);
    }

    /* ------------------------------------------------------- branches */
    case 'branches': {
        require_auth('departments.view');
        $rows = $pdo->query(
            "SELECT b.id, b.name, b.code, b.address, b.created_at,
                    (SELECT COUNT(*) FROM employees e WHERE e.branch_id = b.id) AS employees
             FROM branches b
             ORDER BY b.name"
        )->fetchAll();
        foreach ($rows as &$row) $row['employees'] = (int)$row['employees'];
        unset($row);
        respond(['ok' => true, 'rows' => $rows]);
    }

    case 'branch-save': {
        require_auth('departments.manage');
        $in = body();
        $id = str_or($in, 'id') ?: uuidv4();
        $name = str_or($in, 'name');
        $code = str_or($in, 'code');
        if ($code === '') $code = null;
        if ($name === '') fail('Branch name is required.');

        $dup = $pdo->prepare('SELECT id FROM branches WHERE name = ? AND id <> ?');
        $dup->execute([$name, $id]);
        if ($dup->fetch()) fail('A branch with that name already exists.');
        if ($code !== null) {
            $dup = $pdo->prepare('SELECT id FROM branches WHERE code = ? AND id <> ?');
            $dup->execute([$code, $id]);
            if ($dup->fetch()) fail('That branch code is already used.');
        }

        if (str_or($in, 'id') !== '') {
            $pdo->prepare('UPDATE branches SET name=?, code=?, address=? WHERE id=?')
                ->execute([$name, $code, str_or($in, 'address'), $id]);
            log_action('branch.update', $name);
        } else {
            $pdo->prepare('INSERT INTO branches (id, name, code, address, created_at) VALUES (?,?,?,?,NOW())')
                ->execute([$id, $name, $code, str_or($in, 'address')]);
            log_action('branch.create', $name);
        }
        respond(['ok' => true, 'id' => $id]);
    }

    case 'branch-delete': {
        require_auth('departments.manage');
        $in = body();
        $id = str_or($in, 'id');
        $stmt = $pdo->prepare('SELECT name FROM branches WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) fail('Branch not found.', 404);
        $count = $pdo->prepare('SELECT COUNT(*) FROM employees WHERE branch_id = ?');
        $count->execute([$id]);
        if ((int)$count->fetchColumn() > 0) fail('Move the employees out of this branch before deleting it.');
        $pdo->prepare('DELETE FROM branches WHERE id = ?')->execute([$id]);
        log_action('branch.delete', $row['name']);
        respond(['ok' => true]);
    }

    /* --------------------------------------------------- departments */
    case 'departments': {
        require_auth('departments.view');
        $rows = $pdo->query(
            "SELECT d.id, d.name, d.description, d.manager_id, d.created_at,
                    CONCAT(m.first_name, ' ', m.last_name) AS manager,
                    (SELECT COUNT(*) FROM employees e WHERE e.department_id = d.id) AS employees,
                    (SELECT COUNT(*) FROM positions p WHERE p.department_id = d.id) AS positions
             FROM departments d LEFT JOIN employees m ON m.id = d.manager_id
             ORDER BY d.name"
        )->fetchAll();
        foreach ($rows as &$row) {
            $row['employees'] = (int)$row['employees'];
            $row['positions'] = (int)$row['positions'];
        }
        unset($row);
        respond(['ok' => true, 'rows' => $rows]);
    }

    case 'department-save': {
        require_auth('departments.manage');
        $in = body();
        $id = str_or($in, 'id') ?: uuidv4();
        $name = str_or($in, 'name');
        if ($name === '') fail('Department name is required.');
        $dup = $pdo->prepare('SELECT id FROM departments WHERE name = ? AND id <> ?');
        $dup->execute([$name, $id]);
        if ($dup->fetch()) fail('A department with that name already exists.');

        $mgr = str_or($in, 'manager_id') ?: null;
        if (str_or($in, 'id') !== '') {
            $pdo->prepare('UPDATE departments SET name=?, manager_id=?, description=? WHERE id=?')
                ->execute([$name, $mgr, str_or($in, 'description'), $id]);
            log_action('department.update', $name);
        } else {
            $pdo->prepare('INSERT INTO departments (id, name, manager_id, description, created_at) VALUES (?,?,?,?,NOW())')
                ->execute([$id, $name, $mgr, str_or($in, 'description')]);
            log_action('department.create', $name);
        }
        respond(['ok' => true, 'id' => $id]);
    }

    case 'department-delete': {
        require_auth('departments.manage');
        $in = body();
        $id = str_or($in, 'id');
        $stmt = $pdo->prepare('SELECT name FROM departments WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) fail('Department not found.', 404);
        $count = $pdo->prepare('SELECT COUNT(*) FROM employees WHERE department_id = ?');
        $count->execute([$id]);
        if ((int)$count->fetchColumn() > 0) fail('Move the employees out of this department before deleting it.');
        $pdo->prepare('DELETE FROM departments WHERE id = ?')->execute([$id]);
        log_action('department.delete', $row['name']);
        respond(['ok' => true]);
    }

    /* ----------------------------------------------------- positions */
    case 'positions': {
        require_auth('departments.view');
        $rows = $pdo->query(
            "SELECT p.id, p.title, p.description, p.department_id, d.name AS department,
                    (SELECT COUNT(*) FROM employees e WHERE e.position_id = p.id) AS employees
             FROM positions p LEFT JOIN departments d ON d.id = p.department_id
             ORDER BY p.title"
        )->fetchAll();
        foreach ($rows as &$row) $row['employees'] = (int)$row['employees'];
        unset($row);
        respond(['ok' => true, 'rows' => $rows]);
    }

    case 'position-save': {
        require_auth('departments.manage');
        $in = body();
        $id = str_or($in, 'id') ?: uuidv4();
        $title = str_or($in, 'title');
        if ($title === '') fail('Position title is required.');
        $dept = str_or($in, 'department_id') ?: null;
        if (str_or($in, 'id') !== '') {
            $pdo->prepare('UPDATE positions SET title=?, department_id=?, description=? WHERE id=?')
                ->execute([$title, $dept, str_or($in, 'description'), $id]);
            log_action('position.update', $title);
        } else {
            $pdo->prepare('INSERT INTO positions (id, title, department_id, description, created_at) VALUES (?,?,?,?,NOW())')
                ->execute([$id, $title, $dept, str_or($in, 'description')]);
            log_action('position.create', $title);
        }
        respond(['ok' => true, 'id' => $id]);
    }

    case 'position-delete': {
        require_auth('departments.manage');
        $in = body();
        $id = str_or($in, 'id');
        $count = $pdo->prepare('SELECT COUNT(*) FROM employees WHERE position_id = ?');
        $count->execute([$id]);
        if ((int)$count->fetchColumn() > 0) fail('This position is still assigned to employees.');
        $stmt = $pdo->prepare('SELECT title FROM positions WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) fail('Position not found.', 404);
        $pdo->prepare('DELETE FROM positions WHERE id = ?')->execute([$id]);
        log_action('position.delete', $row['title']);
        respond(['ok' => true]);
    }

    /* ---------------------------------------------------- attendance */
    case 'attendance': {
        $auth = require_auth('attendance.view');
        $scopeSelf = $auth['employee_id'] && !has_perm('attendance.manage');
        $date  = trim((string)($_GET['date'] ?? date('Y-m-d')));
        $from  = trim((string)($_GET['from'] ?? ''));
        $to    = trim((string)($_GET['to'] ?? ''));
        $emp   = trim((string)($_GET['employee_id'] ?? ''));
        $dept  = trim((string)($_GET['department_id'] ?? ''));
        $branch = trim((string)($_GET['branch_id'] ?? ''));
        $status = trim((string)($_GET['status'] ?? ''));

        $sql = "SELECT a.*, CONCAT(e.first_name, ' ', e.last_name) AS employee, e.emp_code,
                       d.name AS department, p.title AS position
                FROM attendance a
                JOIN employees e ON e.id = a.employee_id
                LEFT JOIN departments d ON d.id = e.department_id
                LEFT JOIN positions p ON p.id = e.position_id
                WHERE 1=1";
        $args = [];
        if ($from !== '' && $to !== '') {
            $sql .= ' AND a.work_date BETWEEN ? AND ?';
            array_push($args, $from, $to);
        } else {
            $sql .= ' AND a.work_date = ?';
            $args[] = $date;
        }
        if ($scopeSelf) { $sql .= ' AND a.employee_id = ?'; $args[] = $auth['employee_id']; }
        elseif ($emp !== '') { $sql .= ' AND a.employee_id = ?'; $args[] = $emp; }
        if ($dept !== '') { $sql .= ' AND e.department_id = ?'; $args[] = $dept; }
        if ($branch !== '') { $sql .= ' AND e.branch_id = ?'; $args[] = $branch; }
        if ($status !== '') { $sql .= ' AND a.status = ?'; $args[] = $status; }
        $sql .= ' ORDER BY a.work_date DESC, e.last_name LIMIT 800';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($args);
        $rows = $stmt->fetchAll();
        foreach ($rows as &$row) $row = attendance_decorate($row);
        unset($row);

        respond([
            'ok' => true,
            'rows' => $rows,
            'today' => date('Y-m-d'),
            'scope' => $scopeSelf ? 'self' : 'all',
        ]);
    }

    /* Create blank "Pending" rows for a whole cutoff (semi-monthly, usually
       15-16 calendar days). Existing rows are never overwritten. */
    case 'attendance-bulk': {
        require_auth('attendance.manage');
        $in = body();
        $employeeId = str_or($in, 'employee_id');
        $from = date_or_null($in, 'from');
        $to   = date_or_null($in, 'to');
        if ($employeeId === '' || !$from || !$to) fail('Employee, from date and to date are required.');
        if ($from > $to) fail('From date must be on or before to date.');
        $days = (int)(new DateTimeImmutable($from))->diff(new DateTimeImmutable($to))->days + 1;
        if ($days > 31) fail('Cutoff range cannot exceed 31 days.');

        $stmt = $pdo->prepare('SELECT id FROM employees WHERE id = ?');
        $stmt->execute([$employeeId]);
        if (!$stmt->fetch()) fail('Employee not found.', 404);

        $note = str_or($in, 'note') ?: 'Cutoff setup - pending encoding';
        $insert = $pdo->prepare(
            'INSERT IGNORE INTO attendance
                (id, employee_id, work_date, status, note, created_at, updated_at)
             VALUES (?,?,?,?,?,NOW(),NOW())'
        );
        $created = 0;
        $cursor = $from;
        while ($cursor <= $to) {
            $insert->execute([uuidv4(), $employeeId, $cursor, 'Pending', $note]);
            $created += $insert->rowCount();
            $cursor = date('Y-m-d', strtotime($cursor . ' +1 day'));
        }
        log_action('attendance.bulk_create', $employeeId . ': ' . $from . ' - ' . $to . ' (' . $created . ' new)');
        respond([
            'ok' => true,
            'created' => $created,
            'skipped' => $days - $created,
            'days' => $days,
            'from' => $from,
            'to' => $to,
        ]);
    }

    case 'attendance-save': {
        require_auth('attendance.manage');
        $in = body();
        $employeeId = str_or($in, 'employee_id');
        $workDate   = date_or_null($in, 'work_date');
        if ($employeeId === '' || !$workDate) fail('Employee and date are required.');

        $stmt = $pdo->prepare('SELECT id FROM employees WHERE id = ?');
        $stmt->execute([$employeeId]);
        if (!$stmt->fetch()) fail('Employee not found.', 404);

        $allowedStatuses = ['Present', 'Late', 'Half Day', 'Absent', 'Leave', 'Holiday', 'Pending'];
        $requestedStatus = str_or($in, 'status', 'Present') ?: 'Present';
        // Editing a blank cutoff row with a time-in marks it Present automatically.
        if ($requestedStatus === 'Pending' && str_or($in, 'time_in') !== '') $requestedStatus = 'Present';
        if (!in_array($requestedStatus, $allowedStatuses, true)) fail('Invalid attendance status.');
        // Pending = blank row created for a cutoff, waiting for HR to encode times.
        $noTimes = in_array($requestedStatus, ['Absent', 'Pending'], true);
        $status = $requestedStatus;
        $timeFields = ['time_in', 'lunch_out', 'lunch_in', 'coffee_out', 'coffee_in', 'time_out'];
        $times = [];
        foreach ($timeFields as $field) {
            $times[$field] = $noTimes ? null : dt_or_null($workDate, str_or($in, $field));
        }
        if (!$noTimes) {
            if (!$times['time_in']) fail('Time in is required unless the status is Absent or Pending.');
            if ($times['lunch_out'] && !$times['time_in']) fail('Lunch out requires time in.');
            if ($times['lunch_in'] && !$times['lunch_out']) fail('Lunch in requires lunch out.');
            if ($times['coffee_out'] && !$times['lunch_in']) fail('Coffee out requires lunch in.');
            if ($times['coffee_in'] && !$times['coffee_out']) fail('Coffee in requires coffee out.');
            if ($times['time_out'] && $times['lunch_out'] && !$times['lunch_in']) fail('Close the lunch break before time out.');
            if ($times['time_out'] && $times['coffee_out'] && !$times['coffee_in']) fail('Close the coffee break before time out.');
            $previous = null;
            foreach ($times as $time) {
                if ($time === null) continue;
                if ($previous !== null && $time < $previous) fail('Attendance times must be in chronological order.');
                $previous = $time;
            }
        }

        $stmt = $pdo->prepare(
            'INSERT INTO attendance
                (id, employee_id, work_date, time_in, lunch_out, lunch_in, coffee_out, coffee_in,
                 time_out, status, note, created_at, updated_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())
             ON DUPLICATE KEY UPDATE
                time_in=VALUES(time_in), lunch_out=VALUES(lunch_out), lunch_in=VALUES(lunch_in),
                coffee_out=VALUES(coffee_out), coffee_in=VALUES(coffee_in), time_out=VALUES(time_out),
                status=VALUES(status), note=VALUES(note), updated_at=NOW()'
        );
        $stmt->execute(array_merge(
            [uuidv4(), $employeeId, $workDate],
            array_values($times),
            [$status, str_or($in, 'note')]
        ));
        log_action('attendance.save', $workDate . ' — ' . $status);
        respond(['ok' => true]);
    }

    case 'attendance-delete': {
        require_auth('attendance.manage');
        $in = body();
        $pdo->prepare('DELETE FROM attendance WHERE id = ?')->execute([str_or($in, 'id')]);
        log_action('attendance.delete', str_or($in, 'id'));
        respond(['ok' => true]);
    }

    /* --------------------------------------------------------- leave */
    case 'leave-types': {
        require_auth('leave.view');
        $rows = $pdo->query(
            "SELECT t.*, (SELECT COUNT(*) FROM leave_requests r WHERE r.leave_type_id = t.id) AS requests
             FROM leave_types t ORDER BY t.name"
        )->fetchAll();
        foreach ($rows as &$row) {
            $row['requests'] = (int)$row['requests'];
            $row['paid'] = (bool)$row['paid'];
        }
        unset($row);
        respond(['ok' => true, 'rows' => $rows]);
    }

    case 'leave-type-save': {
        require_auth('leave.manage');
        $in = body();
        $id = str_or($in, 'id') ?: uuidv4();
        $name = str_or($in, 'name');
        if ($name === '') fail('Leave type name is required.');
        $paid = !empty($in['paid']) ? 1 : 0;
        $carry = !empty($in['carry_over']) ? 1 : 0;
        $excludeHolidays = array_key_exists('exclude_holidays', $in) ? (!empty($in['exclude_holidays']) ? 1 : 0) : 1;
        $rules = [$name, int_or($in, 'days_per_year'), $paid, $carry,
                  num_or($in, 'max_carry_days'), int_or($in, 'expiry_months'), $excludeHolidays];
        if (str_or($in, 'id') !== '') {
            $pdo->prepare('UPDATE leave_types SET name=?, days_per_year=?, paid=?, carry_over=?,
                           max_carry_days=?, expiry_months=?, exclude_holidays=? WHERE id=?')
                ->execute([...$rules, $id]);
            log_action('leave_type.update', $name);
        } else {
            $pdo->prepare('INSERT INTO leave_types (id, name, days_per_year, paid, carry_over,
                           max_carry_days, expiry_months, exclude_holidays, created_at)
                           VALUES (?,?,?,?,?,?,?,?,NOW())')
                ->execute([$id, ...$rules]);
            log_action('leave_type.create', $name);
        }
        respond(['ok' => true, 'id' => $id]);
    }

    case 'leave-type-delete': {
        require_auth('leave.manage');
        $in = body();
        $id = str_or($in, 'id');
        $count = $pdo->prepare('SELECT COUNT(*) FROM leave_requests WHERE leave_type_id = ?');
        $count->execute([$id]);
        if ((int)$count->fetchColumn() > 0) fail('This leave type has requests and cannot be deleted.');
        $stmt = $pdo->prepare('SELECT name FROM leave_types WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) fail('Leave type not found.', 404);
        $pdo->prepare('DELETE FROM leave_types WHERE id = ?')->execute([$id]);
        log_action('leave_type.delete', $row['name']);
        respond(['ok' => true]);
    }

    case 'leave-balances': {
        $auth = require_auth('leave.view');
        $scopeSelf = $auth['employee_id'] && !has_perm('leave.approve') && !has_perm('leave.manage');
        $year = (int)($_GET['year'] ?? date('Y'));
        $year = max(2000, min(2100, $year));
        $sql = "SELECT e.id AS employee_id, e.emp_code, CONCAT(e.first_name,' ',e.last_name) AS employee,
                       t.id AS leave_type_id, t.name AS leave_type, t.days_per_year, t.paid, t.carry_over,
                       t.max_carry_days, t.expiry_months, t.exclude_holidays,
                       COALESCE(SUM(CASE WHEN r.status='Approved' AND YEAR(r.start_date)=? THEN r.days ELSE 0 END),0) AS used_days,
                       COALESCE(SUM(CASE WHEN r.status='Pending'  AND YEAR(r.start_date)=? THEN r.days ELSE 0 END),0) AS pending_days,
                       COALESCE((SELECT SUM(a.days) FROM leave_adjustments a WHERE a.employee_id=e.id AND a.leave_type_id=t.id),0) AS adjusted_days
                FROM employees e
                JOIN leave_types t ON 1=1
                LEFT JOIN leave_requests r ON r.employee_id=e.id AND r.leave_type_id=t.id
                WHERE e.archived_at IS NULL";
        $args = [$year, $year];
        if ($scopeSelf) { $sql .= ' AND e.id = ?'; $args[] = $auth['employee_id']; }
        $sql .= ' GROUP BY e.id, t.id ORDER BY e.last_name, e.first_name, t.name';
        $stmt = $pdo->prepare($sql); $stmt->execute($args);
        $rows = $stmt->fetchAll();
        foreach ($rows as &$r) {
            $allow = (float)$r['days_per_year'] + (float)$r['adjusted_days'];
            $r['used_days'] = (float)$r['used_days'];
            $r['pending_days'] = (float)$r['pending_days'];
            $r['adjusted_days'] = (float)$r['adjusted_days'];
            $r['remaining_days'] = max(0, $allow - $r['used_days'] - $r['pending_days']);
        }
        unset($r);
        respond(['ok'=>true,'year'=>$year,'rows'=>$rows]);
    }

    case 'leave-requests': {
        $auth = require_auth('leave.view');
        $auth = require_auth('leave.view');
        $scopeSelf = $auth['employee_id'] && !has_perm('leave.approve') && !has_perm('leave.manage');
        $status = trim((string)($_GET['status'] ?? ''));
        $emp = trim((string)($_GET['employee_id'] ?? ''));

        $sql = "SELECT l.*, t.name AS leave_type, t.paid,
                       CONCAT(e.first_name, ' ', e.last_name) AS employee, e.emp_code,
                       d.name AS department,
                       CONCAT(u.name) AS decided_by_name
                FROM leave_requests l
                JOIN employees e ON e.id = l.employee_id
                JOIN leave_types t ON t.id = l.leave_type_id
                LEFT JOIN departments d ON d.id = e.department_id
                LEFT JOIN users u ON u.id = l.decided_by
                WHERE 1=1";
        $args = [];
        if ($scopeSelf) { $sql .= ' AND l.employee_id = ?'; $args[] = $auth['employee_id']; }
        elseif ($emp !== '') { $sql .= ' AND l.employee_id = ?'; $args[] = $emp; }
        if ($status !== '') { $sql .= ' AND l.status = ?'; $args[] = $status; }
        $sql .= ' ORDER BY l.created_at DESC LIMIT 500';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($args);
        $rows = $stmt->fetchAll();
        foreach ($rows as &$row) { $row['days'] = (float)$row['days']; $row['paid'] = (bool)$row['paid']; }
        unset($row);

        $balance = [];
        if ($auth['employee_id']) {
            $stmt = $pdo->prepare(
                "SELECT t.id, t.name, t.days_per_year, COALESCE(SUM(CASE WHEN r.status = 'Approved' THEN r.days ELSE 0 END), 0) AS used
                 FROM leave_types t
                 LEFT JOIN leave_requests r ON r.leave_type_id = t.id AND r.employee_id = ?
                 GROUP BY t.id, t.name, t.days_per_year
                 ORDER BY t.name"
            );
            $stmt->execute([$auth['employee_id']]);
            foreach ($stmt->fetchAll() as $row) {
                $balance[] = [
                    'id' => $row['id'],
                    'name' => $row['name'],
                    'allocated' => (int)$row['days_per_year'],
                    'used' => (float)$row['used'],
                    'remaining' => max(0, (float)$row['days_per_year'] - (float)$row['used']),
                ];
            }
        }

        respond(['ok' => true, 'rows' => $rows, 'balance' => $balance, 'scope' => $scopeSelf ? 'self' : 'all']);
    }

    case 'leave-save': {
        $auth = require_auth('leave.view');
        $in = body();
        $id = str_or($in, 'id');
        $isUpdate = $id !== '';

        $employeeId = str_or($in, 'employee_id') ?: $auth['employee_id'];
        if (!$employeeId) fail('Employee is required.');
        if ($employeeId !== $auth['employee_id'] && !has_perm('leave.manage')) {
            fail('You can only file leave for yourself.');
        }

        $type = str_or($in, 'leave_type_id');
        $start = date_or_null($in, 'start_date');
        $end   = date_or_null($in, 'end_date');
        if ($type === '' || !$start || !$end) fail('Leave type and date range are required.');
        if ($end < $start) fail('End date cannot be before the start date.');

        $days = num_or($in, 'days');
        if ($days <= 0) {
            $days = (float)((strtotime($end) - strtotime($start)) / 86400 + 1);
            $lt = $pdo->prepare('SELECT exclude_holidays FROM leave_types WHERE id = ?');
            $lt->execute([$type]);
            $excludeHolidays = (int)($lt->fetchColumn() ?: 0) === 1;
            if ($excludeHolidays) {
                $hs = $pdo->prepare('SELECT COUNT(*) FROM holidays WHERE holiday_date BETWEEN ? AND ?');
                $hs->execute([$start, $end]);
                $days = max(0.5, $days - (int)$hs->fetchColumn());
            }
        }

        if ($isUpdate) {
            if (!has_perm('leave.manage')) fail('You cannot edit a submitted leave request.');
            $pdo->prepare('UPDATE leave_requests SET employee_id=?, leave_type_id=?, start_date=?, end_date=?, days=?, reason=? WHERE id=?')
                ->execute([$employeeId, $type, $start, $end, $days, str_or($in, 'reason'), $id]);
            log_action('leave.update', $employeeId . ' — ' . $start);
        } else {
            $pdo->prepare('INSERT INTO leave_requests (id, employee_id, leave_type_id, start_date, end_date, days, reason, status, created_at) VALUES (?,?,?,?,?,?,?,?,NOW())')
                ->execute([uuidv4(), $employeeId, $type, $start, $end, $days, str_or($in, 'reason'), 'Pending']);
            log_action('leave.create', $start . ' to ' . $end . ' (' . $days . ' day/s)');
        }
        respond(['ok' => true]);
    }

    case 'leave-delete': {
        require_auth('leave.view');
        $in = body();
        $id = str_or($in, 'id');
        $stmt = $pdo->prepare('SELECT employee_id, status FROM leave_requests WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) fail('Leave request not found.', 404);
        if ($row['employee_id'] !== $AUTH['employee_id'] && !has_perm('leave.manage')) {
            fail('You can only cancel your own leave request.');
        }
        if ($row['status'] === 'Approved' && !has_perm('leave.manage')) {
            fail('Approved leave must be cancelled by HR.');
        }
        $pdo->prepare('DELETE FROM leave_requests WHERE id = ?')->execute([$id]);
        log_action('leave.delete', $id);
        respond(['ok' => true]);
    }

    case 'leave-decide': {
        require_auth('leave.approve');
        $in = body();
        $id = str_or($in, 'id');
        $decision = str_or($in, 'decision');
        if (!in_array($decision, ['Approved', 'Rejected', 'Pending'], true)) fail('Invalid decision.');
        $stmt = $pdo->prepare('SELECT start_date, end_date, employee_id FROM leave_requests WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) fail('Leave request not found.', 404);

        $decidedBy = $decision === 'Pending' ? null : $AUTH['id'];
        $pdo->prepare('UPDATE leave_requests SET status=?, decided_by=?, decided_at=NOW() WHERE id=?')
            ->execute([$decision, $decidedBy, $id]);

        if ($decision === 'Approved') {
            $day = $row['start_date'];
            while ($day <= $row['end_date']) {
                $pdo->prepare(
                    'INSERT INTO attendance (id, employee_id, work_date, status, note, created_at, updated_at)
                     VALUES (?,?,?,?,?,NOW(),NOW())
                     ON DUPLICATE KEY UPDATE status=VALUES(status), note=VALUES(note), updated_at=NOW()'
                )->execute([uuidv4(), $row['employee_id'], $day, 'Leave', 'Approved leave']);
                $day = date('Y-m-d', strtotime($day . ' +1 day'));
            }
        }
        log_action('leave.decide', $decision . ' — ' . $id);
        respond(['ok' => true]);
    }

    /* ------------------------------------------------------- payroll */
    case 'payroll-periods': {
        require_auth('payroll.view');
        $rows = $pdo->query(
            "SELECT p.*, COUNT(s.id) AS payslips, COALESCE(SUM(s.net_pay),0) AS net_total
             FROM payroll_periods p LEFT JOIN payslips s ON s.period_id = p.id
             GROUP BY p.id ORDER BY p.start_date DESC, p.created_at DESC"
        )->fetchAll();
        foreach ($rows as &$row) {
            $row['payslips'] = (int)$row['payslips'];
            $row['net_total'] = (float)$row['net_total'];
        }
        unset($row);
        respond(['ok' => true, 'rows' => $rows]);
    }

    case 'payroll-period-save': {
        require_auth('payroll.manage');
        $in = body();
        $id = str_or($in, 'id') ?: uuidv4();
        $name = str_or($in, 'name');
        $start = date_or_null($in, 'start_date');
        $end = date_or_null($in, 'end_date');
        if ($name === '' || !$start || !$end) fail('Period name and dates are required.');
        if ($end < $start) fail('End date cannot be before the start date.');
        if (str_or($in, 'id') !== '') {
            $pdo->prepare('UPDATE payroll_periods SET name=?, start_date=?, end_date=? WHERE id=?')
                ->execute([$name, $start, $end, $id]);
            log_action('payroll_period.update', $name);
        } else {
            $pdo->prepare('INSERT INTO payroll_periods (id, name, start_date, end_date, status, created_at) VALUES (?,?,?,?,?,NOW())')
                ->execute([$id, $name, $start, $end, str_or($in, 'status', 'Draft') ?: 'Draft']);
            log_action('payroll_period.create', $name);
        }
        respond(['ok' => true, 'id' => $id]);
    }

    case 'payroll-period-delete': {
        require_auth('payroll.manage');
        $in = body();
        $id = str_or($in, 'id');
        $pdo->prepare('DELETE FROM payroll_periods WHERE id = ?')->execute([$id]);
        log_action('payroll_period.delete', $id);
        respond(['ok' => true]);
    }

    case 'payroll-run': {
        require_auth('payroll.manage');
        $in = body();
        $periodId = str_or($in, 'period_id');
        $stmt = $pdo->prepare('SELECT * FROM payroll_periods WHERE id = ?');
        $stmt->execute([$periodId]);
        $period = $stmt->fetch();
        if (!$period) fail('Payroll period not found.', 404);
        if ($period['status'] === 'Released') fail('This payroll period has already been released.');

        $end = new DateTimeImmutable($period['end_date']);
        $start = new DateTimeImmutable($period['start_date']);
        $periodDays = (int)$start->diff($end)->days + 1;
        $factor = max(0.05, min(1.5, $periodDays / 30));
        $semiMonthly = $periodDays <= 16; // 1st/2nd cut-off uses the semi-monthly BIR table

        $rates = [
            'philhealth' => (float)setting('philhealth_rate', '0.025'),
            'philhealth_floor' => (float)setting('philhealth_floor', '10000'),
            'philhealth_ceiling' => (float)setting('philhealth_ceiling', '100000'),
            'pagibig' => (float)setting('pagibig_rate', '0.02'),
            'pagibig_cap' => (float)setting('pagibig_cap', '200'),
            'pagibig_low_threshold' => (float)setting('pagibig_low_threshold', '1500'),
        ];
        $dailyRateSetting = (float)setting('daily_rate', '0');
        $otRatePerHour = (float)setting('ot_rate_per_hour', '0');

        $employees = $pdo->query("SELECT id, basic_salary FROM employees WHERE status = 'Active'")->fetchAll();
        $pdo->beginTransaction();
        try {
            foreach ($employees as $emp) {
                // Contributions are monthly obligations. Derive a monthly rate first,
                // then split the statutory deductions across the two cut-offs.
                $monthlyRate = $dailyRateSetting > 0
                    ? $dailyRateSetting * 30
                    : (float)$emp['basic_salary'];

                // Attendance-based pay: scheduled Mon-Fri workdays in period (excluding holidays).
                // If attendance exists for the period, deduct explicit Absent/Half Day records and
                // auto-compute OT from net worked minutes beyond 8 hours/day.
                $holStmt = $pdo->prepare("SELECT holiday_date FROM holidays WHERE holiday_date BETWEEN ? AND ?");
                $holStmt->execute([$period['start_date'], $period['end_date']]);
                $holidaySet = [];
                foreach ($holStmt->fetchAll(PDO::FETCH_COLUMN) as $hd) $holidaySet[(string)$hd] = true;
                $scheduledDays = 0;
                $dCur = new DateTimeImmutable($period['start_date']);
                $dEndP = new DateTimeImmutable($period['end_date']);
                while ($dCur <= $dEndP) {
                    $dow = (int)$dCur->format('N'); // 6 Sat 7 Sun
                    $ymd = $dCur->format('Y-m-d');
                    if ($dow < 6 && empty($holidaySet[$ymd])) $scheduledDays++;
                    $dCur = $dCur->modify('+1 day');
                }
                $attStmt = $pdo->prepare("SELECT work_date, status, time_in, lunch_out, lunch_in, coffee_out, coffee_in, time_out
                                          FROM attendance WHERE employee_id = ? AND work_date BETWEEN ? AND ?");
                $attStmt->execute([$emp['id'], $period['start_date'], $period['end_date']]);
                $attRows = $attStmt->fetchAll();
                $absentDays = 0.0; $autoOtMinutes = 0; $hasAttendance = count($attRows) > 0;
                foreach ($attRows as $ar) {
                    $st = (string)($ar['status'] ?? '');
                    $wd = (string)($ar['work_date'] ?? '');
                    $dow = $wd ? (int)(new DateTimeImmutable($wd))->format('N') : 0;
                    $isWorkday = $wd !== '' && $dow < 6 && empty($holidaySet[$wd]);
                    if ($isWorkday && $st === 'Absent') $absentDays += 1.0;
                    if ($isWorkday && $st === 'Half Day') $absentDays += 0.5;
                    if (in_array($st, ['Present','Late','Half Day'], true) && !empty($ar['time_in']) && !empty($ar['time_out'])) {
                        $workedMin = attendance_minutes($ar['time_in'], $ar['time_out']);
                        $breakMin = (int)(attendance_minutes($ar['lunch_out'] ?? null, $ar['lunch_in'] ?? null) ?? 0)
                                  + (int)(attendance_minutes($ar['coffee_out'] ?? null, $ar['coffee_in'] ?? null) ?? 0);
                        if ($workedMin !== null) {
                            $netMin = max(0, $workedMin - $breakMin);
                            $autoOtMinutes += max(0, $netMin - 480); // over 8 hrs
                        }
                    }
                }
                $dailyRate = $dailyRateSetting > 0 ? $dailyRateSetting : ($monthlyRate / 26);
                if ($hasAttendance && $scheduledDays > 0) {
                    $payableDays = max(0, $scheduledDays - $absentDays);
                    $basic = round($dailyRate * $payableDays, 2);
                } else {
                    $basic = round($monthlyRate * $factor, 2);
                }

                $stmt = $pdo->prepare('SELECT allowances, overtime_pay, ot_hours, other_deductions FROM payslips WHERE period_id = ? AND employee_id = ?');
                $stmt->execute([$periodId, $emp['id']]);
                $existing = $stmt->fetch() ?: ['allowances' => 0, 'overtime_pay' => 0, 'ot_hours' => 0, 'other_deductions' => 0];

                $allowances = round((float)$existing['allowances'], 2);
                $otHours = round((float)$existing['ot_hours'], 2);
                // Auto-fill OT hours from attendance when attendance exists and OT not manually set.
                if ($hasAttendance && $otHours <= 0 && $autoOtMinutes > 0) {
                    $otHours = round($autoOtMinutes / 60, 2);
                }
                $overtime = ($otHours > 0 && $otRatePerHour > 0)
                    ? round($otHours * $otRatePerHour, 2)
                    : round((float)$existing['overtime_pay'], 2);
                $other = round((float)$existing['other_deductions'], 2);
                // Auto components/loans (recomputed each run; manual allowances/other remain editable).
                $compStmt = $pdo->prepare("SELECT c.kind, ec.amount FROM employee_components ec JOIN salary_components c ON c.id = ec.component_id WHERE ec.employee_id = ? AND c.active = 1");
                $compStmt->execute([$emp['id']]);
                $componentEarnings = 0.0; $componentDeductions = 0.0;
                foreach ($compStmt->fetchAll() as $cRow) {
                    if (($cRow['kind'] ?? '') === 'deduction') $componentDeductions += (float)$cRow['amount'];
                    else $componentEarnings += (float)$cRow['amount'];
                }
                $loanStmt = $pdo->prepare("SELECT COALESCE(SUM(LEAST(amortization, remaining)),0) FROM employee_loans WHERE employee_id = ? AND status = 'Active' AND remaining > 0 AND amortization > 0");
                $loanStmt->execute([$emp['id']]);
                $loanDeductions = round((float)$loanStmt->fetchColumn(), 2);
                $componentEarnings = round($componentEarnings, 2);
                $componentDeductions = round($componentDeductions, 2);

                $monthlyAllowances = ($allowances + $componentEarnings) * ($semiMonthly ? 2 : 1);
                $monthlyComp = $monthlyRate + $monthlyAllowances;
                $split = $semiMonthly ? 0.5 : 1.0;

                $sss = round(sss_employee_share($monthlyComp) * $split, 2);
                $philhealth = round(philhealth_employee_share(
                    $monthlyRate,
                    $rates['philhealth'],
                    $rates['philhealth_floor'],
                    $rates['philhealth_ceiling']
                ) * $split, 2);
                $pagibig = round(pagibig_employee_share(
                    $monthlyComp,
                    $rates['pagibig'],
                    $rates['pagibig_cap'],
                    $rates['pagibig_low_threshold']
                ) * $split, 2);

                $taxable = max(0, $basic + $allowances + $componentEarnings + $overtime - $sss - $philhealth - $pagibig);
                $tax = withholding_tax($taxable, $semiMonthly);
                $net = round($basic + $allowances + $componentEarnings + $overtime - $sss - $philhealth - $pagibig - $tax - $other - $componentDeductions - $loanDeductions, 2);

                $stmt = $pdo->prepare(
                    'INSERT INTO payslips (id, period_id, employee_id, basic_pay, allowances, ot_hours, overtime_pay,
                                           sss, philhealth, pagibig, tax, other_deductions, net_pay, status, component_earnings, loan_deductions, created_at, updated_at)
                     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())
                     ON DUPLICATE KEY UPDATE basic_pay=VALUES(basic_pay), allowances=VALUES(allowances),
                                             ot_hours=VALUES(ot_hours), overtime_pay=VALUES(overtime_pay),
                                             sss=VALUES(sss), philhealth=VALUES(philhealth), pagibig=VALUES(pagibig),
                                             tax=VALUES(tax), other_deductions=VALUES(other_deductions),
                                             component_earnings=VALUES(component_earnings), loan_deductions=VALUES(loan_deductions),
                                             net_pay=VALUES(net_pay), updated_at=NOW()'
                );
                $stmt->execute([uuidv4(), $periodId, $emp['id'], $basic, $allowances, $otHours, $overtime,
                                $sss, $philhealth, $pagibig, $tax, $other, $net, 'Draft', $componentEarnings, $loanDeductions + $componentDeductions]);
            }
            $pdo->prepare("UPDATE payroll_periods SET status = 'Processed' WHERE id = ? AND status = 'Draft'")->execute([$periodId]);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            error_log('[HRMS] payroll run failed: ' . $e->getMessage());
            fail('Payroll run failed. Please check the values and try again.', 500);
        }

        log_action('payroll.run', $period['name']);
        respond(['ok' => true]);
    }

    case 'payslips': {
        $auth = require_auth('payroll.view');
        $scopeSelf = $auth['employee_id'] && !has_perm('payroll.manage');
        $periodId = trim((string)($_GET['period_id'] ?? ''));
        $branch = trim((string)($_GET['branch_id'] ?? ''));
        if ($periodId === '') fail('Period is required.');

        $sql = "SELECT s.*,
                       CONCAT_WS(' ', e.first_name, NULLIF(e.middle_name, ''), e.last_name) AS employee,
                       e.emp_code, e.email, e.phone, e.address, e.gender, e.dob,
                       e.hire_date, e.employment_type, e.status AS employee_status,
                       e.basic_salary AS monthly_rate,
                       d.name AS department, p.title AS position, b.name AS branch
                FROM payslips s
                JOIN employees e ON e.id = s.employee_id
                LEFT JOIN departments d ON d.id = e.department_id
                LEFT JOIN positions p ON p.id = e.position_id
                LEFT JOIN branches b ON b.id = e.branch_id
                WHERE s.period_id = ?";
        $args = [$periodId];
        if ($branch !== '') { $sql .= ' AND e.branch_id = ?'; $args[] = $branch; }
        if ($scopeSelf) { $sql .= ' AND s.employee_id = ?'; $args[] = $auth['employee_id']; }
        $sql .= ' ORDER BY e.last_name, e.first_name';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($args);
        $rows = $stmt->fetchAll();
        foreach ($rows as &$row) {
            foreach (['basic_pay', 'allowances', 'ot_hours', 'overtime_pay', 'sss', 'philhealth', 'pagibig', 'tax', 'other_deductions', 'net_pay', 'monthly_rate'] as $k) {
                $row[$k] = (float)$row[$k];
            }
        }
        unset($row);

        $stmt = $pdo->prepare('SELECT * FROM payroll_periods WHERE id = ?');
        $stmt->execute([$periodId]);
        $period = $stmt->fetch() ?: null;

        respond(['ok' => true, 'rows' => $rows, 'period' => $period, 'scope' => $scopeSelf ? 'self' : 'all']);
    }

    case 'payslip-save': {
        require_auth('payroll.manage');
        $in = body();
        $id = str_or($in, 'id');
        $stmt = $pdo->prepare('SELECT * FROM payslips WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) fail('Payslip not found.', 404);
        if ($row['status'] === 'Released') fail('Released payslips cannot be edited.');

        $basic = (float)$row['basic_pay'];
        $allowances = round(num_or($in, 'allowances'), 2);
        $otRatePerHour = (float)setting('ot_rate_per_hour', '0');
        $otHours = round(num_or($in, 'ot_hours', (float)$row['ot_hours']), 2);
        $overtime = ($otHours > 0 && $otRatePerHour > 0)
            ? round($otHours * $otRatePerHour, 2)
            : round(num_or($in, 'overtime_pay'), 2);
        $sss = round(num_or($in, 'sss', (float)$row['sss']), 2);
        $philhealth = round(num_or($in, 'philhealth', (float)$row['philhealth']), 2);
        $pagibig = round(num_or($in, 'pagibig', (float)$row['pagibig']), 2);
        $other = round(num_or($in, 'other_deductions'), 2);
        $tax = round(num_or($in, 'tax', (float)$row['tax']), 2);
        $loanDeductions = round((float)($row['loan_deductions'] ?? 0), 2);
        $net = round($basic + $allowances + round((float)($row['component_earnings'] ?? 0), 2) + $overtime - $sss - $philhealth - $pagibig - $tax - $other - $loanDeductions, 2);

        $pdo->prepare(
            'UPDATE payslips SET allowances=?, ot_hours=?, overtime_pay=?, sss=?, philhealth=?, pagibig=?,
                                 tax=?, other_deductions=?, net_pay=?, updated_at=NOW() WHERE id=?'
        )->execute([$allowances, $otHours, $overtime, $sss, $philhealth, $pagibig, $tax, $other, $net, $id]);
        log_action('payslip.update', $id . ' net=' . $net);
        respond(['ok' => true]);
    }

    case 'payslip-status': {
        require_auth('payroll.manage');
        $in = body();
        $periodId = str_or($in, 'period_id');
        $status = str_or($in, 'status');
        if (!in_array($status, ['Draft', 'Released'], true)) fail('Invalid status.');
        if ($periodId === '') fail('Period is required.');
        $pdo->prepare('UPDATE payslips SET status=?, updated_at=NOW() WHERE period_id=?')->execute([$status, $periodId]);
        $pdo->prepare('UPDATE payroll_periods SET status=? WHERE id=?')
            ->execute([$status === 'Released' ? 'Released' : 'Processed', $periodId]);
        log_action('payslip.status', $status . ' — ' . $periodId);
        respond(['ok' => true]);
    }

    case 'payslip-delete': {
        require_auth('payroll.manage');
        $in = body();
        $pdo->prepare('DELETE FROM payslips WHERE id = ?')->execute([str_or($in, 'id')]);
        log_action('payslip.delete', str_or($in, 'id'));
        respond(['ok' => true]);
    }

    /* --------------------------------------------------------- users */
    case 'users': {
        require_auth('users.manage');
        $rows = $pdo->query(
            "SELECT u.id, u.username, u.name, u.email, u.phone, u.address,
                    u.role, u.employee_id, u.active, u.created_at,
                    r.name AS role_name, CONCAT(e.first_name, ' ', e.last_name) AS employee, e.emp_code
             FROM users u
             LEFT JOIN roles r ON r.role_key = u.role
             LEFT JOIN employees e ON e.id = u.employee_id
             ORDER BY u.name"
        )->fetchAll();
        foreach ($rows as &$row) $row['active'] = (bool)$row['active'];
        unset($row);
        respond(['ok' => true, 'rows' => $rows]);
    }

    case 'user-save': {
        $auth = require_auth('users.manage');
        $in = body();
        $isUpdate = str_or($in, 'id') !== '';
        $id = str_or($in, 'id') ?: uuidv4();
        $username = strtolower(str_or($in, 'username'));
        $name = str_or($in, 'name');
        $email = str_or($in, 'email');
        $phone = str_or($in, 'phone');
        $address = str_or($in, 'address');
        $role = str_or($in, 'role');
        $password = (string)($in['password'] ?? '');
        $employeeId = str_or($in, 'employee_id') ?: null;
        $active = !empty($in['active']) ? 1 : 0;

        if ($username === '' || $name === '' || $role === '') fail('Username, name and role are required.');
        if (!preg_match('/^[a-z0-9._-]{3,40}$/', $username)) fail('Username must be 3-40 characters (a-z, 0-9, . _ -).');
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Enter a valid email address.');
        if (strlen($email) > 150) fail('Email address must be 150 characters or fewer.');

        $stmt = $pdo->prepare('SELECT role_key FROM roles WHERE role_key = ?');
        $stmt->execute([$role]);
        if (!$stmt->fetch()) fail('Unknown role.');

        $dup = $pdo->prepare('SELECT id FROM users WHERE username = ? AND id <> ?');
        $dup->execute([$username, $id]);
        if ($dup->fetch()) fail('That username is already taken.');
        if ($email !== '') {
            $dup = $pdo->prepare('SELECT id FROM users WHERE email = ? AND id <> ?');
            $dup->execute([$email, $id]);
            if ($dup->fetch()) fail('That email address is already used by another account.');
        }

        if ($isUpdate) {
            if ($id === $auth['id'] && !$active) fail('You cannot deactivate your own account.');
            if ($id === $auth['id'] && $role !== $auth['role']) fail('You cannot change your own role.');
            if ($password !== '') {
                if (strlen($password) < 8) fail('Password must be at least 8 characters.');
                $pdo->prepare('UPDATE users SET username=?, name=?, email=?, phone=?, address=?, role=?, employee_id=?, active=?, password=?, token_epoch=token_epoch+1, updated_at=NOW() WHERE id=?')
                    ->execute([$username, $name, $email, $phone, $address, $role, $employeeId, $active, password_hash($password, PASSWORD_DEFAULT), $id]);
            } else {
                $pdo->prepare('UPDATE users SET username=?, name=?, email=?, phone=?, address=?, role=?, employee_id=?, active=?, updated_at=NOW() WHERE id=?')
                    ->execute([$username, $name, $email, $phone, $address, $role, $employeeId, $active, $id]);
            }
            log_action('user.update', $username . ' (' . $role . ')');
        } else {
            if (strlen($password) < 8) fail('Password must be at least 8 characters.');
            $pdo->prepare('INSERT INTO users (id, username, password, name, email, phone, address, role, employee_id, token_epoch, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,0,?,NOW(),NOW())')
                ->execute([$id, $username, password_hash($password, PASSWORD_DEFAULT), $name, $email, $phone, $address, $role, $employeeId, $active]);
            log_action('user.create', $username . ' (' . $role . ')');
        }
        respond(['ok' => true, 'id' => $id]);
    }

    case 'user-delete': {
        $auth = require_auth('users.manage');
        $in = body();
        $id = str_or($in, 'id');
        if ($id === $auth['id']) fail('You cannot delete your own account.');
        $stmt = $pdo->prepare('SELECT username, role FROM users WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) fail('User not found.', 404);
        if ($row['role'] === 'superadmin') {
            $count = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'superadmin' AND active = 1")->fetchColumn();
            if ($count <= 1) fail('You cannot delete the last active superadmin.');
        }
        $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
        log_action('user.delete', $row['username']);
        respond(['ok' => true]);
    }

    /* --------------------------------------------------------- roles */
    case 'roles': {
        require_superadmin();
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
            respond(['ok' => true, 'roles' => role_definitions(), 'catalog' => permission_catalog()]);
        }
        $in = body();
        $operation = str_or($in, 'operation') ?: 'save';
        $roleKey = strtolower(str_or($in, 'role_key'));

        if ($operation === 'delete') {
            if ($roleKey === '' || $roleKey === 'superadmin') fail('The Superadmin role cannot be deleted.');
            $stmt = $pdo->prepare('SELECT name, is_system FROM roles WHERE role_key = ?');
            $stmt->execute([$roleKey]);
            $role = $stmt->fetch();
            if (!$role) fail('Role not found.', 404);
            if ((int)$role['is_system'] === 1) fail('Built-in roles cannot be deleted. You can edit their permissions instead.');
            $count = $pdo->prepare('SELECT COUNT(*) FROM users WHERE role = ?');
            $count->execute([$roleKey]);
            if ((int)$count->fetchColumn() > 0) fail('Reassign the users with this role before deleting it.');
            $pdo->prepare('DELETE FROM roles WHERE role_key = ?')->execute([$roleKey]);
            log_action('role.delete', $roleKey);
            respond(['ok' => true]);
        }

        $name = str_or($in, 'name');
        if ($name === '') fail('Role name is required.');
        if (strlen($name) > 60) fail('Role name must be 60 characters or fewer.');
        if ($roleKey === 'superadmin') fail('The Superadmin role is protected.');
        if ($roleKey === '') {
            $roleKey = trim(preg_replace('/[^a-z0-9]+/', '_', strtolower($name)), '_');
        }
        if (!preg_match('/^[a-z0-9_]{2,40}$/', $roleKey)) {
            fail('Role key must be 2-40 characters using a-z, 0-9 or underscores.');
        }

        $dup = $pdo->prepare('SELECT role_key FROM roles WHERE name = ? AND role_key <> ?');
        $dup->execute([$name, $roleKey]);
        if ($dup->fetch()) fail('Another role already uses that name.');

        $catalogKeys = [];
        foreach (permission_catalog() as $group) {
            foreach ($group['permissions'] as $permission) $catalogKeys[$permission['key']] = true;
        }
        $requested = is_array($in['permissions'] ?? null) ? $in['permissions'] : [];
        $permissions = [];
        foreach ($requested as $key) {
            $key = (string)$key;
            if (isset($catalogKeys[$key]) && $key !== 'users.manage' && !in_array($key, $permissions, true)) {
                $permissions[] = $key;
            }
        }
        sort($permissions);

        $stmt = $pdo->prepare('SELECT is_system FROM roles WHERE role_key = ?');
        $stmt->execute([$roleKey]);
        $existing = $stmt->fetch();
        if ($existing) {
            $pdo->prepare('UPDATE roles SET name = ?, updated_at = NOW() WHERE role_key = ?')->execute([$name, $roleKey]);
            log_action('role.update', $roleKey . ' (' . $name . ')');
        } else {
            $pdo->prepare('INSERT INTO roles (role_key, name, is_system, created_at, updated_at) VALUES (?,?,0,NOW(),NOW())')
                ->execute([$roleKey, $name]);
            log_action('role.create', $roleKey . ' (' . $name . ')');
        }
        $pdo->prepare('DELETE FROM role_permissions WHERE role_key = ?')->execute([$roleKey]);
        $insert = $pdo->prepare('INSERT INTO role_permissions (role_key, permission_key) VALUES (?,?)');
        foreach ($permissions as $key) $insert->execute([$roleKey, $key]);

        respond([
            'ok' => true,
            'role' => ['role_key' => $roleKey, 'name' => $name, 'permissions' => $permissions],
        ]);
    }

    /* ------------------------------------------------------ security */
    case 'security': {
        require_superadmin();
        $now = time();
        $q = trim((string)($_GET['q'] ?? ''));
        $limit = max(10, min(200, (int)($_GET['limit'] ?? 100)));
        $page = max(1, (int)($_GET['page'] ?? 1));
        $offset = ($page - 1) * $limit;

        $attempts = [];
        try {
            $sql = 'SELECT username, ip, fails, first_fail, last_fail FROM login_attempts WHERE last_fail >= ?';
            $args = [$now - 86400];
            if ($q !== '') {
                $sql .= ' AND (username LIKE ? OR ip LIKE ?)';
                $args[] = '%' . $q . '%';
                $args[] = '%' . $q . '%';
            }
            $sql .= ' ORDER BY last_fail DESC LIMIT 200';
            $stmt = $pdo->prepare($sql);
            $stmt->execute($args);
            $attempts = $stmt->fetchAll();
            foreach ($attempts as &$row) {
                $row['locked'] = (int)$row['fails'] >= 5 && (int)$row['last_fail'] + 900 > $now;
            }
            unset($row);
        } catch (Throwable $e) { /* old database */ }

        $history = [];
        $historyTotal = 0;
        try {
            $where = 'WHERE 1=1';
            $args = [];
            if ($q !== '') {
                $where .= ' AND (username LIKE ? OR ip LIKE ? OR outcome LIKE ?)';
                $like = '%' . $q . '%';
                array_push($args, $like, $like, $like);
            }
            $count = $pdo->prepare('SELECT COUNT(*) FROM login_attempt_history ' . $where);
            $count->execute($args);
            $historyTotal = (int)$count->fetchColumn();
            $stmt = $pdo->prepare(
                'SELECT id, username, ip, attempted_at, outcome FROM login_attempt_history ' . $where .
                ' ORDER BY id DESC LIMIT ' . $limit . ' OFFSET ' . $offset
            );
            $stmt->execute($args);
            $history = $stmt->fetchAll();
        } catch (Throwable $e) { /* old database */ }

        $blocks = [];
        try {
            $blocks = $pdo->query(
                'SELECT ip, reason, blocked_by, created_at, blocked_until FROM ip_blocks ORDER BY created_at DESC, ip'
            )->fetchAll();
            foreach ($blocks as &$row) {
                $row['permanent'] = $row['blocked_until'] === null;
                $row['active'] = $row['permanent'] || (int)$row['blocked_until'] > $now;
            }
            unset($row);
        } catch (Throwable $e) { /* old database */ }

        respond([
            'ok' => true,
            'now' => $now,
            'attempts' => $attempts,
            'history' => $history,
            'history_total' => $historyTotal,
            'page' => $page,
            'pages' => max(1, (int)ceil($historyTotal / $limit)),
            'blocks' => $blocks,
            'current_ip' => $REQUEST_IP,
        ]);
    }

    case 'security-block-ip': {
        require_superadmin();
        $in = body();
        $ip = normalize_ip(str_or($in, 'ip'));
        if ($ip === null) fail('Enter a valid IP address.');
        $reason = str_or($in, 'reason') ?: 'Blocked by Superadmin';
        $permanent = !empty($in['permanent']);
        $minutes = max(1, min(43200, (int)($in['minutes'] ?? 60)));
        $until = $permanent ? null : time() + $minutes * 60;
        $pdo->prepare(
            'INSERT INTO ip_blocks (ip, reason, blocked_by, created_at, blocked_until) VALUES (?,?,?,NOW(),?)
             ON DUPLICATE KEY UPDATE reason = VALUES(reason), blocked_by = VALUES(blocked_by),
               created_at = NOW(), blocked_until = VALUES(blocked_until)'
        )->execute([$ip, substr($reason, 0, 255), $AUTH['username'] ?? 'superadmin', $until]);
        log_action('security.block_ip', $ip . ($permanent ? ' (permanent)' : ' (' . $minutes . ' min)'));
        respond(['ok' => true, 'ip' => $ip, 'permanent' => $permanent]);
    }

    case 'security-unblock-ip': {
        require_superadmin();
        $in = body();
        $ip = normalize_ip(str_or($in, 'ip'));
        if ($ip === null) fail('Enter a valid IP address.');
        $pdo->prepare('DELETE FROM ip_blocks WHERE ip = ?')->execute([$ip]);
        try {
            $pdo->prepare('DELETE FROM login_attempts WHERE ip = ?')->execute([$ip]);
        } catch (Throwable $e) { /* old database */ }
        log_action('security.unblock_ip', $ip);
        respond(['ok' => true]);
    }

    /* ------------------------------------------------------- archive */
    case 'archive-summary': {
        require_superadmin();
        $from = date_or_null($_GET, 'from');
        $to = date_or_null($_GET, 'to');
        $toPlus = $to ? date('Y-m-d', strtotime($to . ' +1 day')) : null;
        $out = [];
        foreach (archive_datasets() as $key => $d) {
            $table = $d['table'];
            $column = $d['date_column'];
            try {
                $total = (int)$pdo->query('SELECT COUNT(*) FROM `' . $table . '`')->fetchColumn();
                $range = $pdo->query(
                    'SELECT MIN(`' . $column . '`) AS first_date, MAX(`' . $column . '`) AS last_date FROM `' . $table . '`'
                )->fetch();
                $inRange = null;
                if ($from && $toPlus) {
                    $stmt = $pdo->prepare(
                        'SELECT COUNT(*) FROM `' . $table . '` WHERE `' . $column . '` >= ? AND `' . $column . '` < ?'
                    );
                    $stmt->execute([$from, $toPlus]);
                    $inRange = (int)$stmt->fetchColumn();
                }
            } catch (Throwable $e) {
                $total = 0;
                $range = ['first_date' => null, 'last_date' => null];
                $inRange = null;
            }
            $out[] = [
                'key' => $key,
                'label' => $d['label'],
                'source' => $d['source'],
                'total' => $total,
                'first_date' => $range['first_date'] ?? null,
                'last_date' => $range['last_date'] ?? null,
                'in_range' => $inRange,
            ];
        }
        respond(['ok' => true, 'datasets' => $out, 'from' => $from, 'to' => $to]);
    }

    case 'archive-rows': {
        require_superadmin();
        $key = str_or($_GET, 'dataset');
        $datasets = archive_datasets();
        if (!isset($datasets[$key])) fail('Unknown archive dataset.');
        $from = date_or_null($_GET, 'from');
        $to = date_or_null($_GET, 'to') ?: date('Y-m-d');
        if (!$from) fail('Choose a start date.');
        if ($to < $from) fail('End date cannot be before start date.');
        $d = $datasets[$key];
        $toPlus = date('Y-m-d', strtotime($to . ' +1 day'));
        $stmt = $pdo->prepare(
            'SELECT * FROM `' . $d['table'] . '` WHERE `' . $d['date_column'] . '` >= ? AND `' .
            $d['date_column'] . '` < ? ORDER BY `' . $d['date_column'] . '` ASC, `' .
            $d['id_column'] . '` ASC LIMIT 50000'
        );
        $stmt->execute([$from, $toPlus]);
        $rows = $stmt->fetchAll();
        $columns = $rows ? array_keys($rows[0]) : [];
        respond(['ok' => true, 'dataset' => $key, 'columns' => $columns, 'rows' => $rows, 'from' => $from, 'to' => $to]);
    }

    case 'archive-purge': {
        require_superadmin();
        $in = body();
        if (str_or($in, 'confirm') !== 'PURGE') fail('Type PURGE to confirm this deletion.');
        $from = date_or_null($in, 'from');
        $to = date_or_null($in, 'to');
        if (!$from || !$to) fail('Choose a start and end date.');
        if ($to < $from) fail('End date cannot be before start date.');
        $datasets = archive_datasets();
        $keys = is_array($in['datasets'] ?? null) ? $in['datasets'] : [];
        $keys = array_values(array_filter(array_map('strval', $keys), fn($k) => isset($datasets[$k])));
        if (!$keys) fail('Select at least one dataset to purge.');

        $toPlus = date('Y-m-d', strtotime($to . ' +1 day'));
        $counts = [];
        $pdo->beginTransaction();
        try {
            foreach ($keys as $key) {
                $d = $datasets[$key];
                $count = $pdo->prepare(
                    'SELECT COUNT(*) FROM `' . $d['table'] . '` WHERE `' . $d['date_column'] . '` >= ? AND `' . $d['date_column'] . '` < ?'
                );
                $count->execute([$from, $toPlus]);
                $counts[$key] = (int)$count->fetchColumn();
                $pdo->prepare(
                    'DELETE FROM `' . $d['table'] . '` WHERE `' . $d['date_column'] . '` >= ? AND `' . $d['date_column'] . '` < ?'
                )->execute([$from, $toPlus]);
            }
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            fail('Purge failed: ' . $e->getMessage(), 500);
        }
        $summary = [];
        foreach ($counts as $key => $count) $summary[] = $datasets[$key]['label'] . '=' . $count;
        log_action('archive.purge', implode(', ', $summary) . ' | ' . $from . ' to ' . $to);
        respond(['ok' => true, 'counts' => $counts, 'from' => $from, 'to' => $to]);
    }

    /* --------------------------------------------------------- audit */
    case 'audit': {
        require_auth('audit.view');
        $q = trim((string)($_GET['q'] ?? ''));
        $limit = max(10, min(500, (int)($_GET['limit'] ?? 200)));
        $sql = 'SELECT id, username, action, detail, ip, created_at FROM activity_log WHERE 1=1';
        $args = [];
        if ($q !== '') {
            $sql .= ' AND (username LIKE ? OR action LIKE ? OR detail LIKE ?)';
            $like = '%' . $q . '%';
            array_push($args, $like, $like, $like);
        }
        $sql .= ' ORDER BY id DESC LIMIT ' . $limit;
        $stmt = $pdo->prepare($sql);
        $stmt->execute($args);
        respond(['ok' => true, 'rows' => $stmt->fetchAll()]);
    }

    /* ------------------------------------------------------- reports */
    case 'reports': {
        require_auth('reports.view');
        $from = date_or_null($_GET, 'from') ?: date('Y-m-01');
        $to = date_or_null($_GET, 'to') ?: date('Y-m-t');
        $branch = trim((string)($_GET['branch_id'] ?? ''));
        $empWhere = $branch !== '' ? ' WHERE e.branch_id = ?' : '';
        $empArgs = $branch !== '' ? [$branch] : [];

        $headcountStmt = $pdo->prepare(
            "SELECT COALESCE(d.name, 'Unassigned') AS label, COUNT(e.id) AS total
             FROM employees e LEFT JOIN departments d ON d.id = e.department_id
             $empWhere GROUP BY d.id, d.name ORDER BY total DESC"
        );
        $headcountStmt->execute($empArgs);
        $headcount = $headcountStmt->fetchAll();
        foreach ($headcount as &$r) $r['total'] = (int)$r['total'];
        unset($r);

        $byBranchStmt = $pdo->prepare(
            "SELECT COALESCE(b.name, 'Unassigned') AS label, COUNT(e.id) AS total
             FROM employees e LEFT JOIN branches b ON b.id = e.branch_id
             $empWhere GROUP BY b.id, b.name ORDER BY total DESC"
        );
        $byBranchStmt->execute($empArgs);
        $byBranch = $byBranchStmt->fetchAll();
        foreach ($byBranch as &$r) $r['total'] = (int)$r['total'];
        unset($r);

        $statusStmt = $pdo->prepare(
            "SELECT e.status AS label, COUNT(*) AS total FROM employees e
             $empWhere GROUP BY e.status ORDER BY total DESC"
        );
        $statusStmt->execute($empArgs);
        $statuses = $statusStmt->fetchAll();
        foreach ($statuses as &$r) $r['total'] = (int)$r['total'];
        unset($r);

        $typeStmt = $pdo->prepare(
            "SELECT e.employment_type AS label, COUNT(*) AS total FROM employees e
             $empWhere GROUP BY e.employment_type ORDER BY total DESC"
        );
        $typeStmt->execute($empArgs);
        $types = $typeStmt->fetchAll();
        foreach ($types as &$r) $r['total'] = (int)$r['total'];
        unset($r);

        $attSql = "SELECT a.status, COUNT(*) AS total FROM attendance a
                   JOIN employees e ON e.id = a.employee_id
                   WHERE a.work_date BETWEEN ? AND ?";
        $attArgs = [$from, $to];
        if ($branch !== '') { $attSql .= ' AND e.branch_id = ?'; $attArgs[] = $branch; }
        $attSql .= ' GROUP BY a.status ORDER BY total DESC';
        $stmt = $pdo->prepare($attSql);
        $stmt->execute($attArgs);
        $attendance = $stmt->fetchAll();
        foreach ($attendance as &$r) $r['total'] = (int)$r['total'];
        unset($r);

        $attEmpSql = "SELECT CONCAT(e.first_name, ' ', e.last_name) AS employee, e.emp_code,
                             SUM(a.status IN ('Present','Late','Half Day')) AS present,
                             SUM(a.status = 'Late') AS late,
                             SUM(a.status = 'Absent') AS absent,
                             SUM(a.status = 'Leave') AS on_leave
                      FROM attendance a JOIN employees e ON e.id = a.employee_id
                      WHERE a.work_date BETWEEN ? AND ?";
        $attEmpArgs = [$from, $to];
        if ($branch !== '') { $attEmpSql .= ' AND e.branch_id = ?'; $attEmpArgs[] = $branch; }
        $attEmpSql .= ' GROUP BY e.id, e.first_name, e.last_name, e.emp_code
                        ORDER BY present DESC, e.last_name LIMIT 100';
        $stmt = $pdo->prepare($attEmpSql);
        $stmt->execute($attEmpArgs);
        $attendanceByEmployee = $stmt->fetchAll();
        foreach ($attendanceByEmployee as &$r) {
            foreach (['present', 'late', 'absent', 'on_leave'] as $k) $r[$k] = (int)$r[$k];
        }
        unset($r);

        $leaveByType = $pdo->query(
            "SELECT t.name AS label, COUNT(r.id) AS total
             FROM leave_types t LEFT JOIN leave_requests r ON r.leave_type_id = t.id
             GROUP BY t.id, t.name ORDER BY total DESC"
        )->fetchAll();
        foreach ($leaveByType as &$r) $r['total'] = (int)$r['total'];
        unset($r);

        $leaveByStatus = $pdo->query(
            "SELECT status AS label, COUNT(*) AS total FROM leave_requests GROUP BY status ORDER BY total DESC"
        )->fetchAll();
        foreach ($leaveByStatus as &$r) $r['total'] = (int)$r['total'];
        unset($r);

        $payroll = $pdo->query(
            "SELECT p.id, p.name, p.start_date, p.end_date, p.status,
                    COUNT(s.id) AS payslips, COALESCE(SUM(s.net_pay),0) AS net_total
             FROM payroll_periods p LEFT JOIN payslips s ON s.period_id = p.id
             GROUP BY p.id ORDER BY p.start_date DESC LIMIT 12"
        )->fetchAll();
        foreach ($payroll as &$r) {
            $r['payslips'] = (int)$r['payslips'];
            $r['net_total'] = (float)$r['net_total'];
        }
        unset($r);

        respond([
            'ok' => true,
            'from' => $from,
            'to' => $to,
            'branch_id' => $branch,
            'headcount' => $headcount,
            'by_branch' => $byBranch,
            'statuses' => $statuses,
            'types' => $types,
            'attendance' => $attendance,
            'attendance_by_employee' => $attendanceByEmployee,
            'leave_by_type' => $leaveByType,
            'leave_by_status' => $leaveByStatus,
            'payroll' => $payroll,
        ]);
    }

    /* ------------------------------------------------------ settings */
    case 'settings-save': {
        require_auth('settings.manage');
        $in = body();
        $stmt = $pdo->prepare('INSERT INTO settings (skey, svalue) VALUES (?,?) ON DUPLICATE KEY UPDATE svalue=VALUES(svalue)');
        foreach ($SETTINGS_RULES as $key => $rule) {
            if (!array_key_exists($key, $in)) continue;
            $value = trim((string)$in[$key]);
            if (($rule['type'] ?? '') === 'text') {
                $max = (int)($rule['max'] ?? 255);
                if (strlen($value) > $max) fail(ucwords(str_replace('_', ' ', $key)) . " is too long.");
            } elseif (($rule['type'] ?? '') === 'email') {
                if ($value !== '' && !filter_var($value, FILTER_VALIDATE_EMAIL)) fail('Enter a valid company email address.');
            } elseif (($rule['type'] ?? '') === 'enum') {
                if (!in_array($value, $rule['values'] ?? [], true)) fail('Invalid value for ' . str_replace('_', ' ', $key) . '.');
            } elseif (($rule['type'] ?? '') === 'time') {
                if ($value === '' || !preg_match('/^\d{2}:\d{2}(:\d{2})?$/', $value)) fail('Invalid time for ' . str_replace('_', ' ', $key) . '.');
                $value = substr($value, 0, 5);
            } elseif (($rule['type'] ?? '') === 'int') {
                if ($value === '' || !is_numeric($value)) fail('Invalid number for ' . str_replace('_', ' ', $key) . '.');
                $n = (int)$value;
                if ($n < ($rule['min'] ?? PHP_INT_MIN) || $n > ($rule['max'] ?? PHP_INT_MAX)) fail('Out of range: ' . str_replace('_', ' ', $key) . '.');
                $value = (string)$n;
            } elseif (($rule['type'] ?? '') === 'float') {
                if ($value === '' || !is_numeric($value)) fail('Invalid number for ' . str_replace('_', ' ', $key) . '.');
                $n = (float)$value;
                if ($n < ($rule['min'] ?? -INF) || $n > ($rule['max'] ?? INF)) fail('Out of range: ' . str_replace('_', ' ', $key) . '.');
                $value = rtrim(rtrim(number_format($n, 6, '.', ''), '0'), '.');
                if ($value === '') $value = '0';
            }
            $stmt->execute([$key, $value]);
            $SETTINGS[$key] = $value; // keep in-memory settings fresh for this response
        }
        log_action('settings.save', 'System settings updated');
        respond(['ok' => true, 'settings' => public_settings()]);
    }

    /* ------------------------------------------- expanded feature routes */
    default:
        require __DIR__ . '/api-features.php';
}


