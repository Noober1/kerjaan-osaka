# Shared helpers, dot-sourced by the other ops scripts. ASCII only (Windows PowerShell 5.1 safe).

function Get-DistRoot { param([string]$DistDir) if ($DistDir) { (Resolve-Path -LiteralPath $DistDir).Path } else { (Resolve-Path (Join-Path $PSScriptRoot '..')).Path } }

# KEY=VALUE lines, same simple format start.cmd understands.
function Read-EnvFile {
  param([string]$Dist)
  $h = @{}
  $f = Join-Path $Dist '.env.local'
  if (Test-Path -LiteralPath $f) {
    foreach ($line in Get-Content -LiteralPath $f) {
      if ($line -match '^\s*([^#=\s][^=]*)=(.*)$') { $h[$Matches[1].Trim()] = $Matches[2] }
    }
  }
  $h
}

# Same precedence as start.cmd: .env.local overrides process env, then default.
# Relative paths are resolved against the dist folder (start.cmd runs from there).
function Get-Setting {
  param([string]$Dist, [string]$Name, [string]$Default)
  $e = Read-EnvFile $Dist
  if ($e.ContainsKey($Name) -and $e[$Name]) { return $e[$Name] }
  $v = [Environment]::GetEnvironmentVariable($Name)
  if ($v) { return $v }
  $Default
}

function Get-PathSetting {
  param([string]$Dist, [string]$Name, [string]$Default)
  $p = Get-Setting $Dist $Name $Default
  if ([System.IO.Path]::IsPathRooted($p)) { $p } else { Join-Path $Dist $p }
}

function Get-DbFile { param([string]$Dist) Get-PathSetting $Dist 'DB_FILE' (Join-Path $Dist 'data\osaka.db') }
function Get-Port { param([string]$Dist) [int](Get-Setting $Dist 'PORT' '3000') }

# Bundled runtime in dist, else bun on PATH (dev / tests).
function Get-BunExe {
  param([string]$Dist)
  $b = Join-Path $Dist 'bun.exe'
  if (Test-Path -LiteralPath $b) { return $b }
  $c = Get-Command bun -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  throw 'bun.exe not found (expected in dist folder or on PATH)'
}

function Test-PortOpen {
  param([int]$Port)
  # Any local address: the server may bind HOSTNAME other than 127.0.0.1.
  [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

# Env override lets tests point at a nonexistent task so a real installed task is never touched.
$script:TaskName = if ($env:OSAKA_TASK_NAME) { $env:OSAKA_TASK_NAME } else { 'OsakaControlPanel' }

# Stops the autostart task, kills the start.cmd loop (the DIRECT cmd.exe parent of the port owner, whole tree), then the port owner.
# Killing only bun would let the loop restart it after 60 s and keep dist locked.
# Only the direct parent and only if it is cmd.exe: walking further could follow a reused PID into an unrelated tree.
# The headless conhost exits when its cmd client dies; Stop-ScheduledTask ends the task's own conhost.
function Stop-Panel {
  param([int]$Port)
  Stop-ScheduledTask -TaskName $script:TaskName -ErrorAction SilentlyContinue
  $conns = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
  foreach ($c in $conns) {
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)" -ErrorAction SilentlyContinue
    if ($p -and $p.ParentProcessId) {
      $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)" -ErrorAction SilentlyContinue
      if ($parent -and $parent.Name -eq 'cmd.exe') { & taskkill.exe /F /T /PID $parent.ProcessId 2>&1 | Out-Null }
    }
    Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
  }
  for ($i = 0; $i -lt 20; $i++) { if (-not (Test-PortOpen $Port)) { return }; Start-Sleep -Milliseconds 500 }
  throw "port $Port still open after stopping the server"
}

function Start-Panel {
  param([string]$Dist, [int]$Port)
  if (Get-ScheduledTask -TaskName $script:TaskName -ErrorAction SilentlyContinue) {
    Start-ScheduledTask -TaskName $script:TaskName
  } else {
    Start-Process -FilePath conhost.exe -ArgumentList '--headless', 'cmd.exe', '/c', '.\start.cmd' -WorkingDirectory $Dist -WindowStyle Hidden | Out-Null
  }
  for ($i = 0; $i -lt 60; $i++) { if (Test-PortOpen $Port) { return }; Start-Sleep -Milliseconds 500 }
  throw "server did not open port $Port within 30 s of starting it (check start.cmd by hand)"
}

# Runs ops\db-tool.ts with the bundled runtime; throws on non-zero exit.
function Invoke-DbTool {
  param([string]$Dist, [string[]]$ToolArgs)
  $bun = Get-BunExe $Dist
  $tool = Join-Path $PSScriptRoot 'db-tool.ts'
  $out = & $bun $tool @ToolArgs 2>&1
  if ($LASTEXITCODE -ne 0) { throw ("db-tool " + $ToolArgs[0] + " failed: " + ($out -join ' ')) }
  $out
}
