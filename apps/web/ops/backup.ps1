<#
 Consistent DB snapshot (VACUUM INTO, safe while the server runs) into BackupDir, keeping the newest N.
 BackupDir: -BackupDir, else env/.env.local BACKUP_DIR, else <dist>\data\backups. Point it to ANOTHER folder.
 -Daily: skip if a backup from today exists (safe to schedule more than once a day).
 Exit code 0 = ok (or skipped), 1 = failure.
#>
param(
  [string]$DistDir,
  [string]$BackupDir,
  [int]$Keep = 0,
  [switch]$Daily
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')
try {
  $dist = Get-DistRoot $DistDir
  if (-not $BackupDir) { $BackupDir = Get-PathSetting $dist 'BACKUP_DIR' (Join-Path $dist 'data\backups') }
  if ($Keep -le 0) { $Keep = [int](Get-Setting $dist 'BACKUP_KEEP' '14') }
  if ($Keep -lt 1) { throw "BACKUP_KEEP/-Keep must be at least 1 (got $Keep); 0 would delete every backup" }
  $db = Get-DbFile $dist
  if (-not (Test-Path -LiteralPath $db)) { throw "database not found: $db" }
  New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  if ($Daily -and (Get-ChildItem -LiteralPath $BackupDir -Filter ("osaka-" + $stamp.Substring(0, 8) + "-*.db"))) {
    Write-Host "backup already exists for today, skipped"
    exit 0
  }
  $dest = Join-Path $BackupDir "osaka-$stamp.db"
  Invoke-DbTool $dist @('backup', $db, $dest) | Out-Null
  Write-Host "backup ok: $dest"

  Get-ChildItem -LiteralPath $BackupDir -Filter 'osaka-????????-??????.db' |
    Sort-Object Name -Descending | Select-Object -Skip $Keep |
    ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force; Write-Host "pruned: $($_.Name)" }
  exit 0
} catch {
  Write-Error "BACKUP FAILED: $($_.Exception.Message)"
  exit 1
}
