<?php
declare(strict_types=1);

/*
 * Loopback-only router for the public HTTPS tunnel.
 * Exposes ONLY /api.php and /healthz - never config.local.php, logs,
 * backups, database.sql or any other file in HRMS-Server.
 */

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'] ?? '';

if ($path === '/healthz' && $method === 'GET') {
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo 'ok';
    exit;
}

if ($path !== '/api.php' || !in_array($method, ['GET', 'POST', 'OPTIONS'], true)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Not found';
    exit;
}

require dirname(__DIR__) . '/api.php';
