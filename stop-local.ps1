$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$PgCtl = Join-Path $Root ".pgsql\bin\pg_ctl.exe"
$PgData = Join-Path $Root ".pgdata"

Write-Host "Stopping local PostgreSQL..." -ForegroundColor Yellow
& $PgCtl -D $PgData stop
