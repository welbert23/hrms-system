$ErrorActionPreference = 'SilentlyContinue'
$routerPort = 8787

Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force
Get-NetTCPConnection -LocalPort $routerPort -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }

Write-Host 'Stopped cloudflared and the HRMS API router.'
Write-Host 'MySQL was left running (shared with other local tools).'
