<#
 Update the panel to a new dist (folder or .zip from `bun run package`).
 Steps: stage new -> DB backup (backup.ps1) -> stop server -> copy data\ + .env.local into new
        -> old dist becomes <dist>.prev -> new becomes <dist> -> start server.
 On any failure after the server was stopped, the old dist is put back and restarted.
 Undo later with rollback.ps1. Migrations only go forward, so rollback also returns to the pre-update DB.
#>
param(
  [Parameter(Mandatory)][string]$New,
  [string]$DistDir,
  [switch]$NoStart
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')
$backupScript = Join-Path $PSScriptRoot 'backup.ps1'
$dist = (Get-DistRoot $DistDir).TrimEnd('\')
# Resolve a relative -New before changing cwd.
if (Test-Path -LiteralPath $New) { $New = (Resolve-Path -LiteralPath $New).Path }
# We may be running from inside $dist; do not hold it as cwd, or the rename fails.
Set-Location $env:TEMP
[Environment]::CurrentDirectory = $env:TEMP

$stage = "$dist.new"; $prev = "$dist.prev"
$port = Get-Port $dist
$wasRunning = $false; $stopped = $false; $swapped = $false
try {
  if (-not (Test-Path -LiteralPath $New)) { throw "new dist not found: $New" }
  if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
  if ((Get-Item -LiteralPath $New).PSIsContainer) {
    Copy-Item -LiteralPath $New -Destination $stage -Recurse
  } else {
    Expand-Archive -LiteralPath $New -DestinationPath $stage
    $kids = @(Get-ChildItem -LiteralPath $stage)
    if (-not (Test-Path (Join-Path $stage 'start.cmd')) -and $kids.Count -eq 1 -and $kids[0].PSIsContainer) {
      $inner = $kids[0].FullName
      Get-ChildItem -LiteralPath $inner -Force | Move-Item -Destination $stage
      Remove-Item -LiteralPath $inner -Force
    }
  }
  foreach ($f in 'start.cmd', 'apps\web\server.js') {
    if (-not (Test-Path (Join-Path $stage $f))) { throw "new dist looks wrong: $f missing" }
  }

  Write-Host '1/5 backup DB'
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $backupScript -DistDir $dist
  if ($LASTEXITCODE -ne 0) { throw 'backup failed, update aborted (nothing changed)' }

  Write-Host '2/5 stop server'
  $wasRunning = Test-PortOpen $port
  # Unconditional: a start.cmd loop sitting in `timeout` has no listener but would restart the old dist.
  Stop-ScheduledTask -TaskName $script:TaskName -ErrorAction SilentlyContinue
  Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains("$dist\start.cmd") } |
    ForEach-Object { & taskkill.exe /F /T /PID $_.ProcessId 2>&1 | Out-Null }
  if ($wasRunning) { Stop-Panel $port; $stopped = $true }

  Write-Host '3/5 carry over data and .env.local'
  New-Item -ItemType Directory -Force -Path (Join-Path $stage 'data') | Out-Null
  if (Test-Path (Join-Path $dist 'data')) { Copy-Item -Path (Join-Path $dist 'data\*') -Destination (Join-Path $stage 'data') -Recurse -Force }
  if (Test-Path (Join-Path $dist '.env.local')) { Copy-Item -LiteralPath (Join-Path $dist '.env.local') -Destination $stage -Force }

  Write-Host "4/5 swap (old dist kept as $prev)"
  if (Test-Path -LiteralPath $prev) { Remove-Item -LiteralPath $prev -Recurse -Force }
  Move-Item -LiteralPath $dist -Destination $prev
  $swapped = $true
  Move-Item -LiteralPath $stage -Destination $dist

  if (-not $NoStart) {
    Write-Host '5/5 start server'
    Start-Panel $dist $port
  }
  Write-Host "update ok. If something is wrong: ops\rollback.ps1 (in $dist)"
  exit 0
} catch {
  $err = $_.Exception.Message
  try {
    if ($swapped) {
      try { Stop-Panel $port } catch {}
      if (Test-Path -LiteralPath $dist) { Move-Item -LiteralPath $dist -Destination "$dist.failed-$(Get-Date -Format 'yyyyMMdd-HHmmss')" }
      Move-Item -LiteralPath $prev -Destination $dist
    }
    if ($stopped) { Start-Panel $dist $port }
  } catch { $err += " (also failed to restore the old dist: $($_.Exception.Message))" }
  Write-Error "UPDATE FAILED: $err"
  exit 1
}
