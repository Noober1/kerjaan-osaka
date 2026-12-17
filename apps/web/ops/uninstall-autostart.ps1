# Removes the autostart task. Usage: powershell -ExecutionPolicy Bypass -File uninstall-autostart.ps1 [-WhatIf]
[CmdletBinding(SupportsShouldProcess)]
param([string]$TaskName = 'OsakaControlPanel')
$ErrorActionPreference = 'Stop'
$call = "Unregister-ScheduledTask -TaskName '$TaskName' -Confirm:`$false"
if ($PSCmdlet.ShouldProcess($TaskName, $call)) {
  Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "Removed '$TaskName'."
} else {
  Write-Host "DRY-RUN: $call"
}
