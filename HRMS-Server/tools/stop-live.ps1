$ErrorActionPreference = 'SilentlyContinue'
$routerPort = 8787
$pidFile = Join-Path $env:TEMP 'hrms-cloudflared.pid'
$logFile = Join-Path $env:TEMP 'hrms-cloudflared.log'

$stoppedTunnel = $false
if (Test-Path $pidFile) {
  $pid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($pid) {
    $p = Get-Process -Id $pid -ErrorAction SilentlyContinue
    if ($p) { Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue; $stoppedTunnel = $true }
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}
if (-not $stoppedTunnel) {
  # Fallback for older runs that didn't write a PID file.
  Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force
  $stoppedTunnel = $true
}
if (Test-Path $logFile) { Remove-Item $logFile -Force -ErrorAction SilentlyContinue }

Get-NetTCPConnection -LocalPort $routerPort -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }

Write-Host 'Stopped the HRMS tunnel and the HRMS API router.'
Write-Host 'MySQL was left running (shared with other local tools).'
