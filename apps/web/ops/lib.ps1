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
  $c = New-Object System.Net.Sockets.TcpClient
  try { $c.Connect('127.0.0.1', $Port); $true } catch { $false } finally { $c.Close() }
}

# Kills whatever listens on the panel port, waits for the port to close.
function Stop-Panel {
  param([int]$Port)
  $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) { Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue }
  for ($i = 0; $i -lt 20; $i++) { if (-not (Test-PortOpen $Port)) { return }; Start-Sleep -Milliseconds 500 }
  throw "port $Port still open after stopping the server"
}

function Start-Panel {
  param([string]$Dist, [int]$Port)
  Start-Process -FilePath cmd.exe -ArgumentList '/c', '.\start.cmd' -WorkingDirectory $Dist -WindowStyle Minimized | Out-Null
  for ($i = 0; $i -lt 60; $i++) { if (Test-PortOpen $Port) { return }; Start-Sleep -Milliseconds 500 }
  throw "server did not open port $Port within 30 s (check start.cmd by hand)"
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
