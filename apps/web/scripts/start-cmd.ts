// start.cmd content for dist/. Separate module so tests can import it without triggering a build.
export const START_CMD_LINES = [
  "@echo off",
  "cd /d %~dp0",
  "if not defined PORT set PORT=3000",
  "if not defined HOSTNAME set HOSTNAME=127.0.0.1",
  "if not defined DB_FILE set DB_FILE=%~dp0data\\osaka.db",
  "if not defined MIGRATIONS_DIR set MIGRATIONS_DIR=%~dp0apps\\web\\drizzle",
  "if exist .env.local for /f \"usebackq tokens=1* delims==\" %%a in (\".env.local\") do set \"%%a=%%b\"",
  // Next standalone server.js chdirs into its own folder, so relative paths would diverge from ops scripts: pin to dist.
  "if defined DB_FILE for %%P in (\"%DB_FILE%\") do set \"DB_FILE=%%~fP\"",
  "if defined MIGRATIONS_DIR for %%P in (\"%MIGRATIONS_DIR%\") do set \"MIGRATIONS_DIR=%%~fP\"",
  "if not exist data\\logs mkdir data\\logs",
  ":loop",
  "rem rotate before each (re)start when > 5 MB (shortcut: not mid-run), keep 3 old files",
  "for %%F in (data\\logs\\server.log) do if %%~zF gtr 5242880 (",
  "  if exist data\\logs\\server.log.3 del data\\logs\\server.log.3",
  "  if exist data\\logs\\server.log.2 move /y data\\logs\\server.log.2 data\\logs\\server.log.3 >nul",
  "  if exist data\\logs\\server.log.1 move /y data\\logs\\server.log.1 data\\logs\\server.log.2 >nul",
  "  move /y data\\logs\\server.log data\\logs\\server.log.1 >nul",
  ")",
  // Explicit path: with NoDefaultCurrentDirectoryInExePath=1 a bare `bun.exe` resolves via PATH, not the bundled runtime.
  "\"%~dp0bun.exe\" --bun apps\\web\\server.js >> data\\logs\\server.log 2>&1",
  "rem server exited: wait, then restart (Task Scheduler restart-on-failure is not reliable here)",
  "timeout /t 60 /nobreak >nul",
  "goto loop",
  "",
];
export const START_CMD = START_CMD_LINES.join("\r\n");
