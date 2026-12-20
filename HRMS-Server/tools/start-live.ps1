param(
  [string]$Cloudflared = 'C:\Users\welbert\OneDrive\Desktop\POS System - Hardened\Runtime\cloudflared.exe',
  [int]$RouterPort = 8787
)

$ErrorActionPreference = 'Stop'
$base = Split-Path -Parent $PSScriptRoot
$php = 'C:\xampp\php\php.exe'
$mysqld = 'C:\xampp\mysql\bin\mysqld.exe'
$myIni = 'C:\xampp\mysql\bin\my.ini'
$urlFile = Join-Path $base 'api-url.txt'

if (-not (Test-Path $php)) { throw "PHP not found: $php" }
if (-not (Test-Path $Cloudflared)) { throw "cloudflared not found: $Cloudflared" }

# 1. MySQL
if (-not (Test-NetConnection 127.0.0.1 -Port 3306 -WarningAction SilentlyContinue).TcpTestSucceeded) {
  Write-Host 'Starting MySQL...'
  Start-Process -FilePath $mysqld -ArgumentList "--defaults-file=$myIni", '--standalone' -WindowStyle Hidden
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    if ((Test-NetConnection 127.0.0.1 -Port 3306 -WarningAction SilentlyContinue).TcpTestSucceeded) { break }
  }
}
if (-not (Test-NetConnection 127.0.0.1 -Port 3306 -WarningAction SilentlyContinue).TcpTestSucceeded) {
  throw 'MySQL did not start on port 3306.'
}
Write-Host 'MySQL: up'

# 2. Loopback-only API router (exposes only /api.php and /healthz)
if (-not (Get-NetTCPConnection -LocalPort $RouterPort -State Listen -ErrorAction SilentlyContinue)) {
  Write-Host "Starting API router on 127.0.0.1:$RouterPort..."
  Start-Process -FilePath $php -ArgumentList "-S 127.0.0.1:$RouterPort `"$PSScriptRoot\hrms-api-router.php`"" -WindowStyle Hidden
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 300
    if (Get-NetTCPConnection -LocalPort $RouterPort -State Listen -ErrorAction SilentlyContinue) { break }
  }
}
if (-not (Get-NetTCPConnection -LocalPort $RouterPort -State Listen -ErrorAction SilentlyContinue)) {
  throw "API router did not start on port $RouterPort."
}
Write-Host "API router: http://127.0.0.1:$RouterPort/api.php"

# 3. Cloudflare quick tunnel
$err = Join-Path $env:TEMP 'hrms-cloudflared.log'
if (-not (Get-Process cloudflared -ErrorAction SilentlyContinue)) {
  Write-Host 'Starting HTTPS tunnel...'
  Start-Process -FilePath $Cloudflared -ArgumentList 'tunnel', '--url', "http://127.0.0.1:$RouterPort" -RedirectStandardError $err -WindowStyle Hidden
}
$url = ''
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 700
  $text = Get-Content $err -Raw -ErrorAction SilentlyContinue
  $m = [regex]::Match([string]$text, 'https://[a-z0-9-]+\.trycloudflare\.com')
  if ($m.Success) { $url = $m.Value; break }
}
if (-not $url) { throw "No tunnel URL found. See $err" }

Set-Content -Path $urlFile -Value "$url/api.php" -Encoding UTF8
Write-Host ''
Write-Host "TUNNEL API: $url/api.php"
Write-Host "PAGES UI:   https://welbert23.github.io/hrms-system/"
Write-Host "OPEN:       https://welbert23.github.io/hrms-system/?api=$url/api.php"
Write-Host ''
Write-Host 'The ?api= value is remembered by the browser. Quick tunnel URLs change on restart.'
