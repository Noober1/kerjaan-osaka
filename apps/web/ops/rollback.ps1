<#
 Undo the last update.ps1: stop server, current dist -> <dist>.failed-<timestamp>, <dist>.prev -> <dist>, start server.
 <dist>.prev holds the pre-update DB (update copies data\, never moves it), so the DB goes back too.
 Everything entered after the update stays in <dist>.failed-<timestamp>\data (not merged back).
#>
param(
  [string]$DistDir,
  [switch]$NoStart
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')
$dist = (Get-DistRoot $DistDir).TrimEnd('\')
Set-Location $env:TEMP
[Environment]::CurrentDirectory = $env:TEMP
$prev = "$dist.prev"; $failed = "$dist.failed-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
$port = Get-Port $dist
$stopped = $false
try {
  if (-not (Test-Path -LiteralPath $prev)) { throw "nothing to roll back: $prev not found" }
  $prevDb = Get-DbFile $prev
  if (-not $prevDb.StartsWith("$prev\", [StringComparison]::OrdinalIgnoreCase)) { throw "DB_FILE ($prevDb) is outside the dist folder, so it is not rolled back with the code; use restore.ps1 with a backup instead" }
  if (Test-Path -LiteralPath $prevDb) {
    $res = (Invoke-DbTool $dist @('check', $prevDb)) -join ''
    if ($res -ne 'ok') { throw "pre-update DB failed integrity_check: $res" }
  }
  Stop-Panel $port
  $stopped = $true
  Move-Item -LiteralPath $dist -Destination $failed
  try { Move-Item -LiteralPath $prev -Destination $dist }
  catch { Move-Item -LiteralPath $failed -Destination $dist; throw }
  if (-not $NoStart) { Start-Panel $dist $port }
  Write-Host "rollback ok. Newer data from the failed version is in $failed\data."
  exit 0
} catch {
  $err = $_.Exception.Message
  if ($stopped -and -not $NoStart -and -not (Test-PortOpen $port)) {
    try { Start-Panel $dist $port } catch { $err += " (also failed to restart the panel: $($_.Exception.Message))" }
  }
  Write-Error "ROLLBACK FAILED: $err"
  exit 1
}
