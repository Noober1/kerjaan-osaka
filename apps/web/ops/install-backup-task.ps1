<#
 Registers scheduled task "OsakaPanelBackup": runs backup.ps1 -Daily at logon and daily at -Time
 (PC is off at night). Running twice a day is harmless (-Daily skips). Re-running this script replaces the task.
 -WhatIf / -DryRun: only print what would be registered. Run as the user that runs the panel (no admin needed).
#>
[CmdletBinding(SupportsShouldProcess)]
param(
  [string]$Time = '12:00',
  [string]$BackupDir,
  [int]$Keep = 0,
  [string]$TaskName = 'OsakaPanelBackup',
  [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'backup.ps1'
if ($BackupDir) { $BackupDir = $BackupDir.TrimEnd('\') } # a trailing \ would escape the closing quote
$psArgs = "-NoProfile -ExecutionPolicy Bypass -File `"$script`" -Daily"
if ($BackupDir) { $psArgs += " -BackupDir `"$BackupDir`"" }
if ($Keep -gt 0) { $psArgs += " -Keep $Keep" }
$user = "$env:USERDOMAIN\$env:USERNAME"

if ($DryRun -or $WhatIfPreference) {
  Write-Host "[dry-run] would register task '$TaskName' as $user (no changes made)"
  Write-Host "  action : powershell.exe $psArgs"
  Write-Host "  trigger: at logon of $user, and daily at $Time (StartWhenAvailable)"
  exit 0
}
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $psArgs
$triggers = @((New-ScheduledTaskTrigger -AtLogOn -User $user), (New-ScheduledTaskTrigger -Daily -At $Time))
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $triggers -Settings $settings -Force | Out-Null
Write-Host "task '$TaskName' registered (logon + daily $Time). Remove: Unregister-ScheduledTask -TaskName $TaskName -Confirm:`$false"
