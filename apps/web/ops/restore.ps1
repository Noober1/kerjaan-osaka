<#
 Restore the DB from a backup file. Refuses while the server runs; -Force stops it first.
 Current DB is kept as osaka.db.before-restore-<timestamp>. Restored file is verified with PRAGMA integrity_check
 (rolls back automatically if it fails). The server is NOT restarted; start it with start.cmd.
#>
param(
  [Parameter(Mandatory)][string]$Backup,
  [string]$DistDir,
  [switch]$Force
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')
try {
  $dist = Get-DistRoot $DistDir
  if (-not (Test-Path -LiteralPath $Backup)) { throw "backup file not found: $Backup" }
  $Backup = (Resolve-Path -LiteralPath $Backup).Path
  $db = Get-DbFile $dist
  $port = Get-Port $dist

  $res = (Invoke-DbTool $dist @('check', $Backup)) -join ''
  if ($res -ne 'ok') { throw "backup file is corrupt: $res" }

  if (Test-PortOpen $port) {
    if (-not $Force) { throw "server is running on port $port. Stop it first, or rerun with -Force to stop it." }
    Stop-Panel $port
  }

  $before = "$db.before-restore-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
  $hadDb = Test-Path -LiteralPath $db
  if ($hadDb) {
    # Let SQLite roll back a hot journal first, so the kept copy is consistent.
    try { Invoke-DbTool $dist @('recover', $db) | Out-Null } catch { Write-Warning "recover of current DB failed: $($_.Exception.Message)" }
    Copy-Item -LiteralPath $db -Destination $before -Force
    if (Test-Path -LiteralPath "$db-journal") { Copy-Item -LiteralPath "$db-journal" -Destination "$before-journal" -Force }
  }
  Remove-Item -LiteralPath "$db-wal", "$db-shm", "$db-journal" -Force -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Force -Path (Split-Path $db) | Out-Null
  Copy-Item -LiteralPath $Backup -Destination $db -Force

  $res = ''
  try { $res = (Invoke-DbTool $dist @('check', $db)) -join '' } catch { $res = $_.Exception.Message }
  if ($res -ne 'ok') {
    if ($hadDb) {
      Copy-Item -LiteralPath $before -Destination $db -Force
      if (Test-Path -LiteralPath "$before-journal") { Copy-Item -LiteralPath "$before-journal" -Destination "$db-journal" -Force }
    }
    throw "restored DB failed integrity_check ($res); previous DB put back"
  }
  Write-Host "restore ok: $db (previous DB kept as $before). Start the server with start.cmd."
  exit 0
} catch {
  Write-Error "RESTORE FAILED: $($_.Exception.Message)"
  exit 1
}
