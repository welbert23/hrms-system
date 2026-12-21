<?php
/* =====================================================================
   HRMS feature expansion routes. Included from api.php's default branch.
   Inherits $pdo, $action, $AUTH and all API helper functions.
   ===================================================================== */

$in = body();
$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$branch = trim((string)($_GET['branch_id'] ?? ''));
$uid = $AUTH['id'] ?? null;

/* ------------------------------------------------------------- holidays */
if ($action === 'holidays') {
    require_auth('attendance.view');
    $year = (int)($_GET['year'] ?? date('Y'));
    $stmt = $pdo->prepare('SELECT * FROM holidays WHERE YEAR(holiday_date) = ? ORDER BY holiday_date');
    $stmt->execute([$year]);
    respond(['ok' => true, 'rows' => $stmt->fetchAll()]);
}

if ($action === 'holiday-save') {
    require_auth('departments.manage');
    $id = str_or($in, 'id') ?: uuidv4();
    $date = date_or_null($in, 'holiday_date');
    $name = str_or($in, 'name');
    if (!$date || $name === '') fail('Holiday date and name are required.');
    $dup = $pdo->prepare('SELECT id FROM holidays WHERE holiday_date = ? AND id <> ?');
    $dup->execute([$date, $id]);
    if ($dup->fetch()) fail('A holiday already exists on that date.');
    $pdo->prepare('INSERT INTO holidays (id,holiday_date,name,kind,recurring,created_at) VALUES (?,?,?,?,?,NOW())
                   ON DUPLICATE KEY UPDATE name=VALUES(name), kind=VALUES(kind), recurring=VALUES(recurring)')
        ->execute([$id, $date, $name, str_or($in, 'kind', 'Regular Holiday') ?: 'Regular Holiday', !empty($in['recurring']) ? 1 : 0]);
    log_action('holiday.save', $date . ' — ' . $name);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'holiday-delete') {
    require_auth('departments.manage');
    $id = str_or($in, 'id');
    $pdo->prepare('DELETE FROM holidays WHERE id = ?')->execute([$id]);
    log_action('holiday.delete', $id);
    respond(['ok' => true]);
}

if ($action === 'holiday-import') {
    require_auth('departments.manage');
    $rows = is_array($in['rows'] ?? null) ? $in['rows'] : [];
    if (count($rows) > 400) fail('Too many holidays in one import (max 400).');
    $stmt = $pdo->prepare('INSERT INTO holidays (id,holiday_date,name,kind,recurring,created_at)
                           VALUES (?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE name=VALUES(name), kind=VALUES(kind)');
    $added = 0;
    foreach ($rows as $r) {
        $date = date_or_null($r, 'date') ?: date_or_null($r, 'holiday_date');
        $name = str_or($r, 'name');
        if (!$date || $name === '') continue;
        $stmt->execute([uuidv4(), $date, $name, str_or($r, 'kind', 'Regular Holiday') ?: 'Regular Holiday', !empty($r['recurring']) ? 1 : 0]);
        $added++;
    }
    log_action('holiday.import', $added . ' holidays');
    respond(['ok' => true, 'added' => $added]);
}

/* --------------------------------------------------------------- shifts */
if ($action === 'shifts') {
    require_auth('attendance.view');
    respond(['ok' => true, 'rows' => $pdo->query('SELECT * FROM shifts ORDER BY time_in, name')->fetchAll()]);
}

if ($action === 'shift-save') {
    require_auth('departments.manage');
    $id = str_or($in, 'id') ?: uuidv4();
    $name = str_or($in, 'name');
    $timeIn = str_or($in, 'time_in');
    $timeOut = str_or($in, 'time_out');
    if ($name === '' || !preg_match('/^\d{2}:\d{2}$/', $timeIn) || !preg_match('/^\d{2}:\d{2}$/', $timeOut)) {
        fail('Shift name, time in and time out are required (HH:MM).');
    }
    $pdo->prepare('INSERT INTO shifts (id,name,time_in,lunch_out,lunch_in,time_out,grace_minutes,created_at)
                   VALUES (?,?,?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE
                   name=VALUES(name), time_in=VALUES(time_in), lunch_out=VALUES(lunch_out), lunch_in=VALUES(lunch_in),
                   time_out=VALUES(time_out), grace_minutes=VALUES(grace_minutes)')
        ->execute([$id, $name, $timeIn, str_or($in, 'lunch_out'), str_or($in, 'lunch_in'), $timeOut, int_or($in, 'grace_minutes', 10)]);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'shift-delete') {
    require_auth('departments.manage');
    $pdo->prepare('DELETE FROM shifts WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* ------------------------------------------- employee documents / 201 files */
if ($action === 'documents') {
    require_auth('employees.view');
    $emp = str_or($in, 'employee_id') ?: (string)($_GET['employee_id'] ?? '');
    if ($emp === '') fail('Employee is required.');
    $stmt = $pdo->prepare('SELECT id, employee_id, doc_type, doc_number, title, issue_date, expiry_date,
                                  file_name, file_mime, notes, created_at, (file_data IS NOT NULL) AS has_file
                           FROM employee_documents WHERE employee_id = ? ORDER BY created_at DESC');
    $stmt->execute([$emp]);
    respond(['ok' => true, 'rows' => $stmt->fetchAll()]);
}

if ($action === 'document-save') {
    require_auth('employees.edit');
    $id = str_or($in, 'id') ?: uuidv4();
    $emp = str_or($in, 'employee_id');
    $title = str_or($in, 'title');
    if ($emp === '' || $title === '') fail('Employee and document title are required.');
    $fileName = str_or($in, 'file_name');
    $mime = str_or($in, 'file_mime', 'application/octet-stream');
    $data = null;
    if (!empty($in['file_data'])) {
        $raw = base64_decode((string)$in['file_data'], true);
        if ($raw === false) fail('Invalid file data.');
        if (strlen($raw) > 4 * 1024 * 1024) fail('File is too large (max 4 MB).');
        if (!preg_match('/^[a-zA-Z0-9._-]{1,180}$/', $fileName)) fail('Invalid file name.');
        $data = $raw;
    }
    $stmt = $pdo->prepare('INSERT INTO employee_documents
        (id,employee_id,doc_type,doc_number,title,issue_date,expiry_date,file_name,file_mime,file_data,notes,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,NOW())
        ON DUPLICATE KEY UPDATE doc_type=VALUES(doc_type), doc_number=VALUES(doc_number), title=VALUES(title),
          issue_date=VALUES(issue_date), expiry_date=VALUES(expiry_date), file_name=VALUES(file_name),
          file_mime=VALUES(file_mime), file_data=COALESCE(VALUES(file_data), file_data), notes=VALUES(notes)');
    $stmt->execute([$id, $emp, str_or($in, 'doc_type', 'Other'), str_or($in, 'doc_number'), $title,
        date_or_null($in, 'issue_date'), date_or_null($in, 'expiry_date'), $fileName, $mime, $data, str_or($in, 'notes')]);
    log_action('document.save', $title);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'document-download') {
    require_auth('employees.view');
    $stmt = $pdo->prepare('SELECT file_name, file_mime, file_data FROM employee_documents WHERE id = ?');
    $stmt->execute([(string)($_GET['id'] ?? '')]);
    $row = $stmt->fetch();
    if (!$row || $row['file_data'] === null) fail('No file attached to this document.', 404);
    respond(['ok' => true, 'name' => $row['file_name'], 'mime' => $row['file_mime'],
             'data' => base64_encode($row['file_data'])]);
}

if ($action === 'document-delete') {
    require_auth('employees.edit');
    $pdo->prepare('DELETE FROM employee_documents WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* ----------------------------------------------------------- leave rules */
if ($action === 'leave-adjustments') {
    require_auth('leave.view');
    $stmt = $pdo->prepare("SELECT a.*, e.first_name, e.last_name, lt.name AS leave_type
                           FROM leave_adjustments a
                           JOIN employees e ON e.id = a.employee_id
                           JOIN leave_types lt ON lt.id = a.leave_type_id
                           ORDER BY a.created_at DESC LIMIT 500");
    $stmt->execute();
    respond(['ok' => true, 'rows' => $stmt->fetchAll()]);
}

if ($action === 'leave-adjustment-save') {
    require_auth('leave.approve');
    $days = num_or($in, 'days');
    if ($days == 0) fail('Days must be a non-zero number.');
    $id = str_or($in, 'id') ?: uuidv4();
    $pdo->prepare('INSERT INTO leave_adjustments (id,employee_id,leave_type_id,days,reason,created_by,created_at)
                   VALUES (?,?,?,?,?,?,NOW())')
        ->execute([$id, str_or($in, 'employee_id'), str_or($in, 'leave_type_id'), $days,
                   str_or($in, 'reason'), $AUTH['username'] ?? 'system']);
    log_action('leave.adjustment', $days . ' day(s)');
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'leave-adjustment-delete') {
    require_auth('leave.approve');
    $pdo->prepare('DELETE FROM leave_adjustments WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* ------------------------------------------------------ payroll components */
if ($action === 'salary-components') {
    require_auth('payroll.view');
    respond(['ok' => true, 'rows' => $pdo->query('SELECT * FROM salary_components ORDER BY kind, name')->fetchAll()]);
}

if ($action === 'salary-component-save') {
    require_auth('payroll.manage');
    $name = str_or($in, 'name');
    if ($name === '') fail('Component name is required.');
    $id = str_or($in, 'id') ?: uuidv4();
    $pdo->prepare('INSERT INTO salary_components (id,name,kind,default_amount,is_statutory,active,created_at)
                   VALUES (?,?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE
                   name=VALUES(name), kind=VALUES(kind), default_amount=VALUES(default_amount),
                   is_statutory=VALUES(is_statutory), active=VALUES(active)')
        ->execute([$id, $name, in_array(str_or($in, 'kind'), ['earning','deduction'], true) ? str_or($in, 'kind') : 'earning',
                   num_or($in, 'default_amount'), !empty($in['is_statutory']) ? 1 : 0, !empty($in['active']) ? 1 : 0]);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'salary-component-delete') {
    require_auth('payroll.manage');
    $pdo->prepare('DELETE FROM salary_components WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

if ($action === 'employee-components') {
    require_auth('payroll.view');
    $emp = str_or($in, 'employee_id') ?: (string)($_GET['employee_id'] ?? '');
    if ($emp === '') fail('Employee is required.');
    $stmt = $pdo->prepare("SELECT ec.id, ec.component_id, ec.amount, c.name, c.kind, c.default_amount
                           FROM employee_components ec JOIN salary_components c ON c.id = ec.component_id
                           WHERE ec.employee_id = ? ORDER BY c.kind, c.name");
    $stmt->execute([$emp]);
    respond(['ok' => true, 'rows' => $stmt->fetchAll()]);
}

if ($action === 'employee-component-save') {
    require_auth('payroll.manage');
    $emp = str_or($in, 'employee_id');
    $comp = str_or($in, 'component_id');
    if ($emp === '' || $comp === '') fail('Employee and component are required.');
    $pdo->prepare('INSERT INTO employee_components (id,employee_id,component_id,amount)
                   VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE amount=VALUES(amount)')
        ->execute([str_or($in, 'id') ?: uuidv4(), $emp, $comp, num_or($in, 'amount')]);
    respond(['ok' => true]);
}

if ($action === 'employee-component-delete') {
    require_auth('payroll.manage');
    $pdo->prepare('DELETE FROM employee_components WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* -------------------------------------------------------- loans / advances */
if ($action === 'loans') {
    require_auth('payroll.view');
    $sql = "SELECT l.*, e.first_name, e.last_name, e.emp_code FROM employee_loans l
            JOIN employees e ON e.id = l.employee_id WHERE 1=1";
    $args = [];
    if ($branch !== '') { $sql .= ' AND e.branch_id = ?'; $args[] = $branch; }
    $sql .= ' ORDER BY l.created_at DESC LIMIT 500';
    $stmt = $pdo->prepare($sql); $stmt->execute($args);
    respond(['ok' => true, 'rows' => $stmt->fetchAll()]);
}

if ($action === 'loan-save') {
    require_auth('payroll.manage');
    $principal = num_or($in, 'principal');
    if ($principal <= 0) fail('Principal must be greater than zero.');
    $id = str_or($in, 'id') ?: uuidv4();
    $pdo->prepare('INSERT INTO employee_loans (id,employee_id,kind,reference_no,principal,amortization,remaining,start_date,status,notes,created_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE
                   kind=VALUES(kind), reference_no=VALUES(reference_no), principal=VALUES(principal),
                   amortization=VALUES(amortization), remaining=VALUES(remaining), start_date=VALUES(start_date),
                   status=VALUES(status), notes=VALUES(notes)')
        ->execute([$id, str_or($in, 'employee_id'), in_array(str_or($in, 'kind'), ['loan','advance'], true) ? str_or($in, 'kind') : 'loan',
                   str_or($in, 'reference_no'), $principal, num_or($in, 'amortization'),
                   num_or($in, 'remaining', $principal), date_or_null($in, 'start_date'),
                   str_or($in, 'status', 'Active') ?: 'Active', str_or($in, 'notes')]);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'loan-payment') {
    require_auth('payroll.manage');
    $amount = num_or($in, 'amount');
    if ($amount <= 0) fail('Payment must be greater than zero.');
    $stmt = $pdo->prepare('SELECT remaining FROM employee_loans WHERE id = ?');
    $stmt->execute([str_or($in, 'id')]);
    $row = $stmt->fetch();
    if (!$row) fail('Loan not found.', 404);
    $remaining = max(0, (float)$row['remaining'] - $amount);
    $pdo->prepare('UPDATE employee_loans SET remaining = ?, status = ? WHERE id = ?')
        ->execute([$remaining, $remaining == 0 ? 'Paid' : 'Active', str_or($in, 'id')]);
    respond(['ok' => true, 'remaining' => $remaining]);
}

if ($action === 'loan-delete') {
    require_auth('payroll.manage');
    $pdo->prepare('DELETE FROM employee_loans WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* ---------------------------------------------------------- 13th month pay */
if ($action === 'thirteenth-month') {
    require_auth('payroll.view');
    $year = max(2000, min(2100, (int)($_GET['year'] ?? date('Y'))));
    $branch = trim((string)($_GET['branch_id'] ?? ''));
    $sql = "SELECT e.id, e.emp_code, CONCAT(e.first_name,' ',e.last_name) AS name, b.name AS branch,
                   COALESCE(SUM(CASE WHEN pp.id IS NOT NULL THEN ps.basic_pay ELSE 0 END),0) AS basic_total,
                   ROUND(COALESCE(SUM(CASE WHEN pp.id IS NOT NULL THEN ps.basic_pay ELSE 0 END),0) / 12, 2) AS thirteenth
            FROM employees e
            LEFT JOIN branches b ON b.id = e.branch_id
            LEFT JOIN payslips ps ON ps.employee_id = e.id
            LEFT JOIN payroll_periods pp ON pp.id = ps.period_id AND YEAR(pp.start_date) = ?
            WHERE e.archived_at IS NULL";
    $args = [$year];
    if ($branch !== '') { $sql .= ' AND e.branch_id = ?'; $args[] = $branch; }
    $sql .= ' GROUP BY e.id ORDER BY e.last_name, e.first_name';
    $stmt = $pdo->prepare($sql); $stmt->execute($args);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) { $r['basic_total'] = (float)$r['basic_total']; $r['thirteenth'] = round((float)$r['thirteenth'], 2); }
    unset($r);
    respond(['ok' => true, 'year' => $year, 'rows' => $rows]);
}

/* ------------------------------------------------------------- recruitment */
if ($action === 'recruitment') {
    require_auth('employees.view');
    respond([
        'ok' => true,
        'jobs' => $pdo->query("SELECT j.*, d.name AS department, b.name AS branch,
                                    (SELECT COUNT(*) FROM candidates c WHERE c.job_id = j.id) AS applicants
                             FROM jobs j LEFT JOIN departments d ON d.id = j.department_id
                             LEFT JOIN branches b ON b.id = j.branch_id ORDER BY j.created_at DESC LIMIT 200")->fetchAll(),
        'candidates' => $pdo->query("SELECT c.*, CONCAT(c.first_name,' ',c.last_name) AS name, j.title AS job_title
                                     FROM candidates c LEFT JOIN jobs j ON j.id = c.job_id
                                     ORDER BY c.created_at DESC LIMIT 500")->fetchAll(),
    ]);
}

if ($action === 'job-save') {
    require_auth('employees.edit');
    $title = str_or($in, 'title');
    if ($title === '') fail('Job title is required.');
    $id = str_or($in, 'id') ?: uuidv4();
    $pdo->prepare('INSERT INTO jobs (id,title,department_id,branch_id,location,employment_type,salary_min,salary_max,description,status,published_at,created_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE
                   title=VALUES(title), department_id=VALUES(department_id), branch_id=VALUES(branch_id),
                   location=VALUES(location), employment_type=VALUES(employment_type), salary_min=VALUES(salary_min),
                   salary_max=VALUES(salary_max), description=VALUES(description), status=VALUES(status), published_at=VALUES(published_at)')
        ->execute([$id, $title, str_or($in, 'department_id') ?: null, str_or($in, 'branch_id') ?: null,
                   str_or($in, 'location'), str_or($in, 'employment_type', 'Full-time'), num_or($in, 'salary_min'),
                   num_or($in, 'salary_max'), str_or($in, 'description'), str_or($in, 'status', 'Open') ?: 'Open',
                   date_or_null($in, 'published_at')]);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'job-delete') {
    require_auth('employees.edit');
    $pdo->prepare('DELETE FROM jobs WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

if ($action === 'candidate-save') {
    require_auth('employees.edit');
    $first = str_or($in, 'first_name'); $last = str_or($in, 'last_name');
    if ($first === '' || $last === '') fail('Candidate name is required.');
    $id = str_or($in, 'id') ?: uuidv4();
    $pdo->prepare('INSERT INTO candidates (id,job_id,first_name,last_name,email,phone,source,stage,rating,notes,created_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE
                   job_id=VALUES(job_id), first_name=VALUES(first_name), last_name=VALUES(last_name),
                   email=VALUES(email), phone=VALUES(phone), source=VALUES(source), stage=VALUES(stage),
                   rating=VALUES(rating), notes=VALUES(notes)')
        ->execute([$id, str_or($in, 'job_id') ?: null, $first, $last, str_or($in, 'email'), str_or($in, 'phone'),
                   str_or($in, 'source'), str_or($in, 'stage', 'Applied') ?: 'Applied', int_or($in, 'rating'), str_or($in, 'notes')]);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'candidate-stage') {
    require_auth('employees.edit');
    $pdo->prepare('UPDATE candidates SET stage = ? WHERE id = ?')->execute([str_or($in, 'stage'), str_or($in, 'id')]);
    respond(['ok' => true]);
}

if ($action === 'candidate-delete') {
    require_auth('employees.edit');
    $pdo->prepare('DELETE FROM candidates WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* ------------------------------------------------------------- onboarding */
if ($action === 'onboarding') {
    require_auth('employees.view');
    $q = "SELECT o.*, CONCAT(e.first_name,' ',e.last_name) AS name, e.emp_code
          FROM onboarding_tasks o JOIN employees e ON e.id = o.employee_id";
    $args = [];
    if ($branch !== '') { $q .= ' WHERE e.branch_id = ?'; $args[] = $branch; }
    $q .= ' ORDER BY o.due_date, o.status';
    $st = $pdo->prepare($q); $st->execute($args);
    respond(['ok' => true, 'rows' => $st->fetchAll()]);
}

if ($action === 'onboarding-save') {
    require_auth('employees.edit');
    $title = str_or($in, 'title');
    if ($title === '' || str_or($in, 'employee_id') === '') fail('Employee and task title are required.');
    $id = str_or($in, 'id') ?: uuidv4();
    $pdo->prepare('INSERT INTO onboarding_tasks (id,employee_id,title,due_date,status,created_at)
                   VALUES (?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE title=VALUES(title), due_date=VALUES(due_date), status=VALUES(status)')
        ->execute([$id, str_or($in, 'employee_id'), $title, date_or_null($in, 'due_date'), str_or($in, 'status', 'Pending')]);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'onboarding-toggle') {
    require_auth('employees.edit');
    $pdo->prepare("UPDATE onboarding_tasks SET status = IF(status='Done','Pending','Done'),
                   completed_at = IF(status='Done',NULL,NOW()) WHERE id = ?")->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* ------------------------------------------------------------- performance */
if ($action === 'performance') {
    require_auth('employees.view');
    respond(['ok' => true, 'rows' => $pdo->query("SELECT r.*, CONCAT(e.first_name,' ',e.last_name) AS name, e.emp_code,
                    CONCAT(rv.first_name,' ',rv.last_name) AS reviewer
                    FROM performance_reviews r JOIN employees e ON e.id = r.employee_id
                    LEFT JOIN employees rv ON rv.id = r.reviewer_id ORDER BY r.created_at DESC LIMIT 500")->fetchAll()]);
}

if ($action === 'performance-save') {
    require_auth('employees.edit');
    if (str_or($in, 'employee_id') === '' || str_or($in, 'period') === '') fail('Employee and period are required.');
    $id = str_or($in, 'id') ?: uuidv4();
    $pdo->prepare('INSERT INTO performance_reviews (id,employee_id,period,reviewer_id,score,goals,strengths,improvements,status,reviewed_at,created_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE
                   period=VALUES(period), reviewer_id=VALUES(reviewer_id), score=VALUES(score), goals=VALUES(goals),
                   strengths=VALUES(strengths), improvements=VALUES(improvements), status=VALUES(status), reviewed_at=VALUES(reviewed_at)')
        ->execute([$id, str_or($in, 'employee_id'), str_or($in, 'period'), str_or($in, 'reviewer_id') ?: null,
                   num_or($in, 'score'), str_or($in, 'goals'), str_or($in, 'strengths'), str_or($in, 'improvements'),
                   str_or($in, 'status', 'Draft'), date_or_null($in, 'reviewed_at') ?: null]);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'performance-delete') {
    require_auth('employees.edit');
    $pdo->prepare('DELETE FROM performance_reviews WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* ---------------------------------------------------------------- training */
if ($action === 'trainings') {
    require_auth('employees.view');
    respond(['ok' => true, 'rows' => $pdo->query("SELECT t.*, CONCAT(e.first_name,' ',e.last_name) AS name, e.emp_code
                    FROM trainings t JOIN employees e ON e.id = t.employee_id ORDER BY t.start_date DESC LIMIT 500")->fetchAll()]);
}

if ($action === 'training-save') {
    require_auth('employees.edit');
    if (str_or($in, 'employee_id') === '' || str_or($in, 'title') === '') fail('Employee and title are required.');
    $id = str_or($in, 'id') ?: uuidv4();
    $pdo->prepare('INSERT INTO trainings (id,employee_id,title,provider,start_date,end_date,hours,status)
                   VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE
                   title=VALUES(title), provider=VALUES(provider), start_date=VALUES(start_date), end_date=VALUES(end_date),
                   hours=VALUES(hours), status=VALUES(status)')
        ->execute([$id, str_or($in, 'employee_id'), str_or($in, 'title'), str_or($in, 'provider'),
                   date_or_null($in, 'start_date'), date_or_null($in, 'end_date'), num_or($in, 'hours'),
                   str_or($in, 'status', 'Planned')]);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'training-delete') {
    require_auth('employees.edit');
    $pdo->prepare('DELETE FROM trainings WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* ------------------------------------------------------------------ assets */
if ($action === 'assets') {
    require_auth('departments.view');
    $sql = "SELECT a.*, CONCAT(e.first_name,' ',e.last_name) AS assignee, b.name AS branch
            FROM assets a LEFT JOIN employees e ON e.id = a.assigned_to
            LEFT JOIN branches b ON b.id = a.branch_id WHERE 1=1";
    $args = [];
    if ($branch !== '') { $sql .= ' AND a.branch_id = ?'; $args[] = $branch; }
    $sql .= ' ORDER BY a.asset_code LIMIT 500';
    $st = $pdo->prepare($sql); $st->execute($args);
    respond(['ok' => true, 'rows' => $st->fetchAll()]);
}

if ($action === 'asset-save') {
    require_auth('departments.manage');
    $code = str_or($in, 'asset_code'); $name = str_or($in, 'name');
    if ($code === '' || $name === '') fail('Asset code and name are required.');
    $id = str_or($in, 'id') ?: uuidv4();
    $pdo->prepare('INSERT INTO assets (id,asset_code,name,category,brand,serial_no,assigned_to,branch_id,status,acquired_date,notes,created_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE
                   name=VALUES(name), category=VALUES(category), brand=VALUES(brand), serial_no=VALUES(serial_no),
                   assigned_to=VALUES(assigned_to), branch_id=VALUES(branch_id), status=VALUES(status),
                   acquired_date=VALUES(acquired_date), notes=VALUES(notes)')
        ->execute([$id, $code, $name, str_or($in, 'category'), str_or($in, 'brand'), str_or($in, 'serial_no'),
                   str_or($in, 'assigned_to') ?: null, str_or($in, 'branch_id') ?: null,
                   str_or($in, 'status', 'Available'), date_or_null($in, 'acquired_date'), str_or($in, 'notes')]);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'asset-delete') {
    require_auth('departments.manage');
    $pdo->prepare('DELETE FROM assets WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* ----------------------------------------------------------- notifications */
if ($action === 'notifications') {
    require_auth();
    $st = $pdo->prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100');
    $st->execute([$uid]);
    respond(['ok' => true, 'rows' => $st->fetchAll()]);
}

if ($action === 'notification-read') {
    require_auth();
    $id = str_or($in, 'id');
    if ($id === '') $pdo->prepare('UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL')->execute([$uid]);
    else $pdo->prepare('UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ?')->execute([$id, $uid]);
    respond(['ok' => true]);
}

if ($action === 'notification-save') {
    require_auth('users.manage');
    $title = str_or($in, 'title');
    if ($title === '') fail('Notification title is required.');
    $targets = $in['user_ids'] ?? [];
    if (!is_array($targets) || !count($targets)) fail('Choose at least one recipient.');
    $targets = array_values(array_unique(array_filter(array_map('strval', $targets), 'strlen')));
    if (count($targets) > 200) fail('Too many recipients (max 200).');
    $stmt = $pdo->prepare('INSERT INTO notifications (id,user_id,title,body,link,created_at) VALUES (?,?,?,?,?,NOW())');
    $sent = 0;
    foreach ($targets as $target) {
        $stmt->execute([uuidv4(), $target, $title, str_or($in, 'body'), str_or($in, 'link')]);
        $sent++;
    }
    log_action('notification.send', $sent . ' recipient(s)');
    respond(['ok' => true, 'sent' => $sent]);
}

/* ------------------------------------------------------------------ events */
if ($action === 'events') {
    require_auth('dashboard.view');
    $st = $pdo->prepare('SELECT * FROM events WHERE event_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) ORDER BY event_date LIMIT 200');
    $st->execute();
    respond(['ok' => true, 'rows' => $st->fetchAll()]);
}

if ($action === 'event-save') {
    require_auth('settings.manage');
    if (str_or($in, 'title') === '') fail('Event title is required.');
    $date = date_or_null($in, 'event_date');
    if (!$date) fail('Event date is required.');
    $id = str_or($in, 'id') ?: uuidv4();
    $pdo->prepare('INSERT INTO events (id,title,event_date,end_date,kind,description,branch_id,created_at)
                   VALUES (?,?,?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE
                   title=VALUES(title), event_date=VALUES(event_date), end_date=VALUES(end_date), kind=VALUES(kind),
                   description=VALUES(description), branch_id=VALUES(branch_id)')
        ->execute([$id, str_or($in, 'title'), $date, date_or_null($in, 'end_date'), str_or($in, 'kind', 'Company'),
                   str_or($in, 'description'), str_or($in, 'branch_id') ?: null]);
    respond(['ok' => true, 'id' => $id]);
}

if ($action === 'event-delete') {
    require_auth('settings.manage');
    $pdo->prepare('DELETE FROM events WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* ------------------------------------------------------------ CSV import */
if ($action === 'import-employees') {
    require_auth('employees.create');
    $rows = is_array($in['rows'] ?? null) ? $in['rows'] : [];
    if (count($rows) > 500) fail('Too many rows (max 500).');
    $st = $pdo->prepare('INSERT INTO employees (id,emp_code,first_name,last_name,email,phone,hire_date,basic_salary,created_at,updated_at)
                         VALUES (?,?,?,?,?,?,?,?,NOW(),NOW())');
    $added = 0; $skipped = 0;
    foreach ($rows as $r) {
        $first = str_or($r, 'first_name'); $last = str_or($r, 'last_name');
        $email = str_or($r, 'email'); $code = str_or($r, 'emp_code');
        if ($first === '' || $last === '') { $skipped++; continue; }
        if ($code === '') {
            $max = (int)$pdo->query("SELECT COALESCE(MAX(CAST(SUBSTRING(emp_code,5) AS UNSIGNED)),0) FROM employees WHERE emp_code LIKE 'EMP-%'")->fetchColumn();
            $code = 'EMP-' . str_pad((string)($max + 1), 4, '0', STR_PAD_LEFT);
        }
        $dup = $pdo->prepare('SELECT id FROM employees WHERE emp_code = ? OR (email <> "" AND email = ?)');
        $dup->execute([$code, $email]);
        if ($dup->fetch()) { $skipped++; continue; }
        $st->execute([uuidv4(), $code, $first, $last, $email, str_or($r, 'phone'),
                      date_or_null($r, 'hire_date'), num_or($r, 'basic_salary')]);
        $added++;
    }
    log_action('employee.import', $added . ' added, ' . $skipped . ' skipped');
    respond(['ok' => true, 'added' => $added, 'skipped' => $skipped]);
}

if ($action === 'import-attendance') {
    require_auth('attendance.manage');
    $rows = is_array($in['rows'] ?? null) ? $in['rows'] : [];
    if (count($rows) > 1000) fail('Too many rows (max 1000).');
    $empSt = $pdo->prepare('SELECT id FROM employees WHERE emp_code = ? LIMIT 1');
    $st = $pdo->prepare('INSERT INTO attendance (id,employee_id,work_date,time_in,lunch_out,lunch_in,coffee_out,coffee_in,time_out,status,created_at,updated_at)
                         VALUES (?,?,?,?,?,?,?,?,?,?,NOW(),NOW())
                         ON DUPLICATE KEY UPDATE time_in=VALUES(time_in), lunch_out=VALUES(lunch_out), lunch_in=VALUES(lunch_in),
                         coffee_out=VALUES(coffee_out), coffee_in=VALUES(coffee_in), time_out=VALUES(time_out)');
    $added = 0; $skipped = 0;
    foreach ($rows as $r) {
        $empSt->execute([str_or($r, 'emp_code')]);
        $empId = $empSt->fetchColumn();
        $date = date_or_null($r, 'work_date');
        if (!$empId || !$date) { $skipped++; continue; }
        $st->execute([uuidv4(), $empId, $date, dt_or_null($date, str_or($r, 'time_in')), dt_or_null($date, str_or($r, 'lunch_out')),
            dt_or_null($date, str_or($r, 'lunch_in')), dt_or_null($date, str_or($r, 'coffee_out')), dt_or_null($date, str_or($r, 'coffee_in')),
            dt_or_null($date, str_or($r, 'time_out')), str_or($r, 'status', 'Present')]);
        $added++;
    }
    log_action('attendance.import', $added . ' added, ' . $skipped . ' skipped');
    respond(['ok' => true, 'added' => $added, 'skipped' => $skipped]);
}

/* ---------------------------------------------------- employee archive */
if ($action === 'employee-archive') {
    require_auth('employees.delete');
    $pdo->prepare('UPDATE employees SET archived_at = NOW(), status = "Archived" WHERE id = ?')->execute([str_or($in, 'id')]);
    log_action('employee.archive', str_or($in, 'id'));
    respond(['ok' => true]);
}

if ($action === 'employee-restore') {
    require_auth('employees.edit');
    $pdo->prepare('UPDATE employees SET archived_at = NULL, status = "Active" WHERE id = ?')->execute([str_or($in, 'id')]);
    respond(['ok' => true]);
}

/* -------------------------------------------------------------- backup */
if ($action === 'backup-export') {
    require_auth('settings.manage');
    $tables = ['roles','role_permissions','users','branches','departments','positions','employees','attendance',
               'leave_types','leave_requests','payroll_periods','payslips','settings','holidays','shifts','salary_components',
               'employee_components','employee_loans','jobs','candidates','onboarding_tasks','performance_reviews',
               'trainings','assets','events'];
    $dump = [];
    foreach ($tables as $t) {
        $dump[$t] = $pdo->query('SELECT * FROM ' . $t)->fetchAll(PDO::FETCH_ASSOC);
    }
    respond(['ok' => true, 'generated_at' => date('c'), 'tables' => $dump]);
}

fail('Unknown feature action: ' . $action, 404);
