# Registers a Task Scheduler task that runs dist\start.cmd at logon of the current user.
# Usage: powershell -ExecutionPolicy Bypass -File install-autostart.ps1 [-WhatIf]
# -WhatIf prints the exact call and changes nothing.
[CmdletBinding(SupportsShouldProcess)]
param(
  [string]$TaskName = 'OsakaControlPanel',
  [string]$StartCmd = (Join-Path (Split-Path $PSScriptRoot -Parent) 'start.cmd')
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $StartCmd)) { throw "start.cmd not found: $StartCmd" }
$user = "$env:USERDOMAIN\$env:USERNAME"
# cmd /c + conhost-less hidden window: Hidden setting hides the task's console.
$action   = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$StartCmd`"" -WorkingDirectory (Split-Path $StartCmd -Parent)
$trigger  = New-ScheduledTaskTrigger -AtLogOn -User $user
$settings = New-ScheduledTaskSettingsSet -Hidden -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited

$call = "Register-ScheduledTask -TaskName '$TaskName' -Action (cmd.exe /c `"$StartCmd`") -Trigger (AtLogOn $user) -Settings (Hidden, RestartCount 999 every 1 min, no time limit) -Principal ($user, Interactive, Limited) -Force"
if ($PSCmdlet.ShouldProcess($TaskName, $call)) {
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
  Write-Host "Registered '$TaskName'. Start now: Start-ScheduledTask -TaskName $TaskName"
} else {
  Write-Host "DRY-RUN: $call"
}
