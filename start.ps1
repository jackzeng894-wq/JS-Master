# JS Master - One-click Start
# Usage: .\start.ps1

$ErrorActionPreference = "Stop"

Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  JS Master - Startup" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# [1/3] Kill zombie processes on ports 3000-3002
Write-Host "[1/3] Clearing port occupation..." -ForegroundColor Yellow
$ports = @(3000, 3001, 3002)
foreach ($port in $ports) {
    $conns = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
    if ($conns) {
        $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique
        foreach ($p in $pids) {
            $name = (Get-Process -Id $p -ErrorAction SilentlyContinue).ProcessName
            Write-Host "  Port $port occupied by ${name} (PID:${p}), killing..." -ForegroundColor Gray
            Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
        }
        Write-Host "  Port $port released" -ForegroundColor Green
    } else {
        Write-Host "  Port $port free" -ForegroundColor DarkGray
    }
}

# [2/3] Clear .next cache
Write-Host ""
Write-Host "[2/3] Clearing .next cache..." -ForegroundColor Yellow
if (Test-Path ".next") {
    Remove-Item -Recurse -Force ".next"
    Write-Host "  .next deleted" -ForegroundColor Green
} else {
    Write-Host "  No .next directory, skip" -ForegroundColor DarkGray
}

# [3/3] Start dev server
Write-Host ""
Write-Host "[3/3] Starting Next.js dev server..." -ForegroundColor Yellow
Write-Host ""
Write-Host "  Student:  http://localhost:3000/student" -ForegroundColor Cyan
Write-Host "  Teacher:  http://localhost:3000/teacher" -ForegroundColor Cyan
Write-Host "  Graph:    http://localhost:3000/student/knowledge-graph" -ForegroundColor Cyan
Write-Host ""
Write-Host "======================================" -ForegroundColor Green
Write-Host "  Ctrl+C to stop (do NOT just close window!)" -ForegroundColor White
Write-Host "======================================" -ForegroundColor Green
Write-Host ""

npm run dev
