$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "1. Starting local PostgreSQL..." -ForegroundColor Cyan
$PgCtl = Join-Path $Root ".pgsql\bin\pg_ctl.exe"
$PgData = Join-Path $Root ".pgdata"
$PgLog = Join-Path $Root ".pg.log"

& $PgCtl -D $PgData status *> $null
if ($LASTEXITCODE -ne 0) {
    & $PgCtl -D $PgData -l $PgLog -o "-p 5433" -w start
} else {
    Write-Host "   PostgreSQL is already running." -ForegroundColor Green
}

Write-Host "2. Starting FastAPI backend on http://localhost:5000 ..." -ForegroundColor Cyan
$BackendDir = Join-Path $Root "backend"
$PythonExe = Join-Path $BackendDir ".venv\Scripts\python.exe"
Start-Process -FilePath $PythonExe -ArgumentList "-m", "uvicorn", "app.main:app", "--reload", "--host", "127.0.0.1", "--port", "5000" -WorkingDirectory $BackendDir

Write-Host "3. Starting React frontend on http://localhost:5173 ..." -ForegroundColor Cyan
$ClientDir = Join-Path $Root "client"
Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit", "-Command", "npm run dev" -WorkingDirectory $ClientDir

Write-Host ""
Write-Host "All services started!" -ForegroundColor Green
Write-Host "  Frontend : http://localhost:5173"
Write-Host "  Backend  : http://localhost:5000"
Write-Host "  API Docs : http://localhost:5000/docs"
Write-Host "Run .\stop-local.ps1 to stop PostgreSQL."
