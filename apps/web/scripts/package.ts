// Builds dist/: Next standalone server + static assets + migrations + bun runtime + start.cmd.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const web = resolve(import.meta.dirname, "..");
const out = join(web, "dist");
const app = join(out, "apps", "web"); // standalone keeps the monorepo layout

const build = Bun.spawnSync(["bun", "--bun", "next", "build"], { cwd: web, stdio: ["inherit", "inherit", "inherit"] });
if (build.exitCode !== 0) process.exit(build.exitCode ?? 1);

rmSync(out, { recursive: true, force: true });
cpSync(join(web, ".next", "standalone"), out, { recursive: true, dereference: true }); // dereference: symlinks need admin on Windows
cpSync(join(web, ".next", "static"), join(app, ".next", "static"), { recursive: true });
if (existsSync(join(web, "public"))) cpSync(join(web, "public"), join(app, "public"), { recursive: true });
cpSync(join(web, "drizzle"), join(app, "drizzle"), { recursive: true }); // migrations

// Bun's isolated node_modules defeats Next's file tracing (e.g. @swc/helpers missing).
// Replace traced node_modules with a flat production install of the few runtime deps.
rmSync(join(out, "node_modules"), { recursive: true, force: true });
rmSync(join(app, "node_modules"), { recursive: true, force: true });
const pkg = await Bun.file(join(web, "package.json")).json();
writeFileSync(
  join(out, "package.json"),
  JSON.stringify({
    name: "osaka-panel-dist",
    private: true,
    dependencies: {
      next: pkg.dependencies.next,
      react: pkg.dependencies.react,
      "react-dom": pkg.dependencies["react-dom"],
      "drizzle-orm": pkg.dependencies["drizzle-orm"],
      "playwright-core": "^1", // serverExternalPackages, loaded at runtime by the scraper
    },
  }),
);
const install = Bun.spawnSync(["bun", "install", "--production", "--linker", "hoisted"], { cwd: out, stdio: ["inherit", "inherit", "inherit"] });
if (install.exitCode !== 0) process.exit(install.exitCode ?? 1);
cpSync(process.execPath, join(out, process.platform === "win32" ? "bun.exe" : "bun")); // no Bun install needed on target

mkdirSync(join(out, "data", "logs"), { recursive: true });
cpSync(join(web, "ops"), join(out, "ops"), { recursive: true }); // operator scripts (autostart, backup, update)
writeFileSync(
  join(out, "start.cmd"),
  [
    "@echo off",
    "cd /d %~dp0",
    "if not defined PORT set PORT=3000",
    "if not defined HOSTNAME set HOSTNAME=127.0.0.1",
    "if not defined DB_FILE set DB_FILE=%~dp0data\\osaka.db",
    "if not defined MIGRATIONS_DIR set MIGRATIONS_DIR=%~dp0apps\\web\\drizzle",
    "if exist .env.local for /f \"usebackq tokens=1* delims==\" %%a in (\".env.local\") do set \"%%a=%%b\"",
    "if not exist data\\logs mkdir data\\logs",
    "rem rotate at start when > 5 MB (shortcut: not mid-run; restart-on-failure/logon covers it), keep 3 old files",
    "for %%F in (data\\logs\\server.log) do if %%~zF gtr 5242880 (",
    "  if exist data\\logs\\server.log.3 del data\\logs\\server.log.3",
    "  if exist data\\logs\\server.log.2 move /y data\\logs\\server.log.2 data\\logs\\server.log.3 >nul",
    "  if exist data\\logs\\server.log.1 move /y data\\logs\\server.log.1 data\\logs\\server.log.2 >nul",
    "  move /y data\\logs\\server.log data\\logs\\server.log.1 >nul",
    ")",
    "bun.exe --bun apps\\web\\server.js >> data\\logs\\server.log 2>&1",
    "",
  ].join("\r\n"),
);
console.log(`dist ready: ${out}`);
