// Real end-to-end tests of the ops scripts against throwaway fake dist folders (Windows PowerShell 5.1 required).
import { Database } from "bun:sqlite";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { backup, integrityCheck } from "./db-tool";

const opsDir = import.meta.dirname;
const root = mkdtempSync(join(tmpdir(), "osaka-ops-"));
const template = join(root, "template.db");
const win = process.platform === "win32";
process.env.OSAKA_TASK_NAME = "OsakaControlPanelTest-nonexistent";
const ps = (name: string, args: string[]) => {
  const r = Bun.spawnSync(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(opsDir, name), ...args], { stdout: "pipe", stderr: "pipe" });
  return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() };
};
// Same scripts, but run from inside the fake dist (like production).
const psIn = (dist: string, name: string, args: string[]) => {
  const r = Bun.spawnSync(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(dist, "ops", name), ...args], { stdout: "pipe", stderr: "pipe", cwd: dist });
  return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() };
};

let n = 0;
async function freePort() {
  const s = Bun.serve({ port: 0, fetch: () => new Response("") });
  const p = s.port as number;
  await s.stop(true);
  return p;
}
function rows(db: string) {
  const d = new Database(db, { readonly: true });
  try { return (d.query("SELECT v FROM ops_marker ORDER BY v").all() as { v: string }[]).map((r) => r.v); } finally { d.close(); }
}
function addRow(db: string, v: string) {
  const d = new Database(db);
  d.query("INSERT INTO ops_marker (v) VALUES (?)").run(v);
  d.close();
}
/** Fake dist: real-migration DB, ops copy, start.cmd (same :loop shape as the real one) that serves "version" over HTTP. */
function makeDist(version: string, port: number, withDb = true) {
  const dist = join(root, `dist${++n}`);
  mkdirSync(join(dist, "apps", "web"), { recursive: true });
  mkdirSync(join(dist, "data"), { recursive: true });
  cpSync(opsDir, join(dist, "ops"), { recursive: true });
  writeFileSync(join(dist, "apps", "web", "server.js"), "");
  writeFileSync(join(dist, "VERSION"), version);
  writeFileSync(join(dist, ".env.local"), `PORT=${port}\r\n`);
  writeFileSync(join(dist, "fake-server.ts"), `import { readFileSync } from "node:fs";\nconst v = readFileSync("VERSION", "utf8");\nBun.serve({ port: ${port}, fetch: () => new Response(v) });\n`);
  writeFileSync(join(dist, "start.cmd"), ["@echo off", "cd /d %~dp0", ":loop", "bun fake-server.ts", "timeout /t 60 /nobreak >nul", "goto loop", ""].join("\r\n"));
  if (withDb) cpSync(template, join(dist, "data", "osaka.db"));
  return dist;
}
const sibling = (dist: string, prefix: string) => readdirSync(join(dist, "..")).filter((n) => n.startsWith(`${dist.split(/[\\/]/).pop()}${prefix}`));
const beforeRestore = (db: string) => readdirSync(join(db, "..")).filter((n) => /^osaka\.db\.before-restore-\d{8}-\d{6}$/.test(n)).map((n) => join(db, "..", n));
// Kills the whole start.cmd tree (cmd loop + bun + timeout) so nothing keeps the temp dist locked.
const stopPort = (port: number) => Bun.spawnSync(["powershell.exe", "-NoProfile", "-Command", `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { $pp = (Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)").ParentProcessId; if ((Get-CimInstance Win32_Process -Filter "ProcessId=$pp").Name -eq 'cmd.exe') { taskkill /F /T /PID $pp 2>&1 | Out-Null }; Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }`]);
const served = async (port: number) => (await fetch(`http://127.0.0.1:${port}/`)).text();

beforeAll(async () => {
  process.env.DB_FILE = template;
  process.env.MIGRATIONS_DIR = resolve(opsDir, "..", "drizzle");
  const { db } = await import("../src/db");
  db().$client.close(); // real migrations; release the file
  const d = new Database(template);
  d.run("CREATE TABLE ops_marker (v TEXT)");
  d.run("INSERT INTO ops_marker VALUES ('a')");
  d.close();
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("db-tool", () => {
  test("backup makes a verified snapshot and refuses to overwrite", () => {
    const dest = join(root, "snap.db");
    backup(template, dest);
    expect(integrityCheck(dest)).toBe("ok");
    expect(rows(dest)).toEqual(["a"]);
    expect(() => backup(template, dest)).toThrow(/exists/);
    expect(existsSync(`${dest}.tmp`)).toBe(false);
  });
  test("backup of a missing source fails and leaves nothing behind", () => {
    const dest = join(root, "none.db");
    expect(() => backup(join(root, "missing.db"), dest)).toThrow();
    expect(existsSync(dest)).toBe(false);
  });
  test("integrityCheck rejects a corrupt file", () => {
    const bad = join(root, "bad.db");
    writeFileSync(bad, "this is not sqlite".repeat(100));
    expect(() => integrityCheck(bad)).toThrow();
  });
});

describe.skipIf(!win)("backup.ps1", () => {
  test("snapshots into BackupDir, keeps newest N, -Daily skips", async () => {
    const dist = makeDist("1", await freePort());
    const bdir = join(root, "bk1");
    for (let i = 0; i < 3; i++) {
      const r = ps("backup.ps1", ["-DistDir", dist, "-BackupDir", bdir, "-Keep", "2"]);
      expect(r.code).toBe(0);
      await Bun.sleep(1100); // stamp has 1 s resolution
    }
    const files = readdirSync(bdir).filter((f) => /^osaka-\d{8}-\d{6}\.db$/.test(f));
    expect(files.length).toBe(2);
    expect(rows(join(bdir, files[0]))).toEqual(["a"]);
    const again = ps("backup.ps1", ["-DistDir", dist, "-BackupDir", bdir, "-Keep", "2", "-Daily"]);
    expect(again.code).toBe(0);
    expect(readdirSync(bdir).length).toBe(2);
  }, 60000);
  test("BACKUP_DIR from .env.local is used; default is data\\backups", async () => {
    const dist = makeDist("1", await freePort());
    expect(ps("backup.ps1", ["-DistDir", dist]).code).toBe(0);
    expect(readdirSync(join(dist, "data", "backups")).length).toBe(1);
    const other = join(root, "bk-env");
    writeFileSync(join(dist, ".env.local"), `PORT=1\r\nBACKUP_DIR=${other}\r\n`);
    expect(ps("backup.ps1", ["-DistDir", dist]).code).toBe(0);
    expect(readdirSync(other).length).toBe(1);
  }, 60000);
  test("BACKUP_KEEP=0 is rejected and nothing is pruned", async () => {
    const dist = makeDist("1", await freePort());
    const bdir = join(root, "bk-keep0");
    expect(ps("backup.ps1", ["-DistDir", dist, "-BackupDir", bdir]).code).toBe(0);
    writeFileSync(join(dist, ".env.local"), `PORT=1\r\nBACKUP_KEEP=0\r\n`);
    const r = ps("backup.ps1", ["-DistDir", dist, "-BackupDir", bdir]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("at least 1");
    expect(readdirSync(bdir).length).toBe(1);
  }, 60000);
  // start.cmd pins relative DB_FILE to dist (see start-cmd.test.ts), so ops resolving against dist matches the server.
  test("relative DB_FILE and BACKUP_DIR resolve against the dist folder", async () => {
    const dist = makeDist("1", await freePort());
    cpSync(join(dist, "data", "osaka.db"), join(dist, "data", "alt.db"));
    rmSync(join(dist, "data", "osaka.db"));
    writeFileSync(join(dist, ".env.local"), `PORT=1\r\nDB_FILE=data\\alt.db\r\nBACKUP_DIR=bk-rel\r\n`);
    const r = Bun.spawnSync(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(dist, "ops", "backup.ps1"), "-DistDir", dist], { stdout: "pipe", stderr: "pipe", cwd: root });
    expect(r.exitCode, r.stdout.toString() + r.stderr.toString()).toBe(0);
    expect(readdirSync(join(dist, "bk-rel")).length).toBe(1);
  }, 60000);
  test("exits non-zero when the DB is missing", async () => {
    const dist = makeDist("1", await freePort(), false);
    const r = ps("backup.ps1", ["-DistDir", dist]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("BACKUP FAILED");
  }, 60000);
});

describe.skipIf(!win)("restore.ps1", () => {
  test("restores, keeps before-restore copy, verifies integrity", async () => {
    const dist = makeDist("1", await freePort());
    const db = join(dist, "data", "osaka.db");
    ps("backup.ps1", ["-DistDir", dist]);
    const bk = join(dist, "data", "backups", readdirSync(join(dist, "data", "backups"))[0]);
    addRow(db, "b");
    const r = ps("restore.ps1", ["-DistDir", dist, "-Backup", bk]);
    expect(r.code).toBe(0);
    expect(rows(db)).toEqual(["a"]);
    const kept = beforeRestore(db);
    expect(kept.length).toBe(1);
    expect(rows(kept[0])).toEqual(["a", "b"]);
  }, 60000);
  test("leftover -journal is removed so it cannot corrupt the restored DB", async () => {
    const dist = makeDist("1", await freePort());
    const db = join(dist, "data", "osaka.db");
    ps("backup.ps1", ["-DistDir", dist]);
    const bk = join(dist, "data", "backups", readdirSync(join(dist, "data", "backups"))[0]);
    writeFileSync(`${db}-journal`, Buffer.alloc(2048, 7)); // stale garbage journal
    const r = ps("restore.ps1", ["-DistDir", dist, "-Backup", bk]);
    expect(r.code, r.out).toBe(0);
    expect(existsSync(`${db}-journal`)).toBe(false);
    expect(integrityCheck(db)).toBe("ok");
    expect(rows(db)).toEqual(["a"]);
  }, 60000);
  test("restored copy failing the check puts the previous DB back", async () => {
    const dist = makeDist("1", await freePort());
    const db = join(dist, "data", "osaka.db");
    addRow(db, "b");
    // Passes the pre-check on the backup but fails the post-copy check: swap the file under restore via a poisoned copy.
    const poisoned = join(root, "poison.db");
    cpSync(template, poisoned);
    writeFileSync(join(dist, "ops", "db-tool.ts"), readFileSync(join(opsDir, "db-tool.ts"), "utf8").replace("if (import.meta.main) {", `if (import.meta.main) {\n  if (process.argv[2] === "check" && process.argv[3].endsWith("osaka.db") && process.env.POISON_DB) { console.log("malformed"); process.exit(1); }`));
    const r = Bun.spawnSync(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(dist, "ops", "restore.ps1"), "-DistDir", dist, "-Backup", poisoned], { stdout: "pipe", stderr: "pipe", env: { ...process.env, DB_FILE: "", POISON_DB: "1" } });
    expect(r.exitCode).toBe(1);
    expect(r.stderr.toString() + r.stdout.toString()).toContain("previous DB put back");
    expect(rows(db)).toEqual(["a", "b"]);
  }, 60000);
  test("refuses a corrupt backup and leaves the DB untouched", async () => {
    const dist = makeDist("1", await freePort());
    const db = join(dist, "data", "osaka.db");
    const bad = join(root, "corrupt.db");
    writeFileSync(bad, "garbage".repeat(500));
    const r = ps("restore.ps1", ["-DistDir", dist, "-Backup", bad]);
    expect(r.code).toBe(1);
    expect(rows(db)).toEqual(["a"]);
    expect(existsSync(`${db}.before-restore`)).toBe(false);
  }, 60000);
  test("refuses while the server runs unless -Force", async () => {
    const port = await freePort();
    const dist = makeDist("1", port);
    const db = join(dist, "data", "osaka.db");
    ps("backup.ps1", ["-DistDir", dist]);
    const bk = join(dist, "data", "backups", readdirSync(join(dist, "data", "backups"))[0]);
    addRow(db, "b");
    Bun.spawn(["cmd.exe", "/c", ".\\start.cmd"], { cwd: dist, stdout: "ignore", stderr: "ignore" });
    for (let i = 0; i < 40 && !(await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)); i++) await Bun.sleep(250);
    try {
      expect(ps("restore.ps1", ["-DistDir", dist, "-Backup", bk]).code).toBe(1);
      expect(rows(db)).toEqual(["a", "b"]);
      expect(ps("restore.ps1", ["-DistDir", dist, "-Backup", bk, "-Force"]).code).toBe(0);
      expect(rows(db)).toEqual(["a"]);
      expect(await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)).toBe(false);
    } finally {
      stopPort(port);
    }
  }, 90000);
});

describe.skipIf(!win)("install-backup-task.ps1", () => {
  test("-DryRun and -WhatIf print the call and register nothing", () => {
    for (const flag of ["-DryRun", "-WhatIf"]) {
      const r = ps("install-backup-task.ps1", [flag, "-BackupDir", "D:\\osaka-backup", "-Keep", "7"]);
      expect(r.code).toBe(0);
      expect(r.out).toContain("backup.ps1");
      expect(r.out).toContain("-Daily");
      expect(r.out).toContain("D:\\osaka-backup");
    }
    const t = ps("install-backup-task.ps1", ["-DryRun", "-BackupDir", "D:\\osaka-backup\\"]);
    expect(t.out).toContain('"D:\\osaka-backup"');
    expect(t.out).not.toContain('\\"');
    const q = Bun.spawnSync(["powershell.exe", "-NoProfile", "-Command", "if (Get-ScheduledTask -TaskName OsakaPanelBackup -ErrorAction SilentlyContinue) { 'EXISTS' } else { 'NONE' }"]);
    expect(q.stdout.toString()).toContain("NONE");
  }, 60000);
});

describe.skipIf(!win)("update.ps1 / rollback.ps1", () => {
  test("update swaps dist, carries data + env, rollback restores old dist and DB", async () => {
    const port = await freePort();
    const dist = makeDist("v1", port);
    const next = makeDist("v2", port, false);
    rmSync(join(next, ".env.local"));
    rmSync(join(next, "data"), { recursive: true });
    const bdir = join(root, "bk-upd");
    writeFileSync(join(dist, ".env.local"), `PORT=${port}\r\nBACKUP_DIR=${bdir}\r\n`);
    Bun.spawn(["cmd.exe", "/c", ".\\start.cmd"], { cwd: dist, stdout: "ignore", stderr: "ignore" });
    for (let i = 0; i < 40 && !(await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)); i++) await Bun.sleep(250);
    try {
      addRow(join(dist, "data", "osaka.db"), "pre");
      const u = psIn(dist, "update.ps1", ["-New", next]);
      expect(u.code, u.out).toBe(0);
      expect(await served(port)).toBe("v2");
      expect(readFileSync(join(dist, ".env.local"), "utf8")).toContain("BACKUP_DIR");
      expect(rows(join(dist, "data", "osaka.db"))).toEqual(["a", "pre"]);
      expect(readdirSync(bdir).length).toBe(1); // pre-update backup
      expect(existsSync(`${dist}.prev`)).toBe(true);

      addRow(join(dist, "data", "osaka.db"), "post"); // entered after the update
      const r = psIn(dist, "rollback.ps1", []);
      expect(r.code, r.out).toBe(0);
      expect(await served(port)).toBe("v1");
      expect(rows(join(dist, "data", "osaka.db"))).toEqual(["a", "pre"]);
      const failed = sibling(dist, ".failed-");
      expect(failed.length).toBe(1);
      expect(rows(join(dist, "..", failed[0], "data", "osaka.db"))).toEqual(["a", "post", "pre"]);
      expect(existsSync(`${dist}.prev`)).toBe(false);
    } finally {
      stopPort(port);
    }
  }, 180000);
  test("relative -New is resolved before leaving the cwd", async () => {
    const port = await freePort();
    const dist = makeDist("v1", port);
    const next = makeDist("v2", port, false);
    const r = Bun.spawnSync(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(dist, "ops", "update.ps1"), "-New", `..\\${next.split(/[\\/]/).pop()}`, "-NoStart"], { stdout: "pipe", stderr: "pipe", cwd: dist });
    expect(r.exitCode, r.stdout.toString() + r.stderr.toString()).toBe(0);
    expect(readFileSync(join(dist, "VERSION"), "utf8")).toBe("v2");
  }, 120000);
  test("rollback refuses when DB_FILE is outside the dist folder", async () => {
    const port = await freePort();
    const dist = makeDist("v1", port);
    mkdirSync(`${dist}.prev`);
    cpSync(join(dist, "ops"), join(`${dist}.prev`, "ops"), { recursive: true });
    writeFileSync(join(`${dist}.prev`, ".env.local"), `PORT=${port}\r\nDB_FILE=${template}\r\n`);
    const r = psIn(dist, "rollback.ps1", ["-NoStart"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("outside the dist folder");
    expect(existsSync(join(dist, "VERSION"))).toBe(true);
  }, 60000);
  test("update fails cleanly on a bad new dist, a missing DB, and a failing backup", async () => {
    const port = await freePort();
    const dist = makeDist("v1", port);
    const bad = join(root, "bad-new");
    mkdirSync(bad);
    let r = psIn(dist, "update.ps1", ["-New", bad]);
    expect(r.code).toBe(1);
    expect(existsSync(join(dist, "VERSION"))).toBe(true);
    expect(existsSync(`${dist}.prev`)).toBe(false);

    const good = makeDist("v2", port);
    const noDb = makeDist("v1", port, false);
    r = psIn(noDb, "update.ps1", ["-New", good]); // backup step fails: no DB
    expect(r.code).toBe(1);
    expect(r.out).toContain("backup failed");
    expect(readFileSync(join(noDb, "VERSION"), "utf8")).toBe("v1");
    expect(existsSync(`${noDb}.prev`)).toBe(false);
  }, 120000);
  test("update accepts a zip with a top-level folder; rollback without .prev fails", async () => {
    const port = await freePort();
    const dist = makeDist("v1", port);
    const src = makeDist("v2", port, false);
    const zip = join(root, "new.zip");
    Bun.spawnSync(["powershell.exe", "-NoProfile", "-Command", `Compress-Archive -LiteralPath '${src}' -DestinationPath '${zip}'`]);
    expect(psIn(dist, "rollback.ps1", ["-NoStart"]).code).toBe(1);
    const u = psIn(dist, "update.ps1", ["-New", zip, "-NoStart"]);
    expect(u.code, u.out).toBe(0);
    expect(readFileSync(join(dist, "VERSION"), "utf8")).toBe("v2");
    expect(readFileSync(join(`${dist}.prev`, "VERSION"), "utf8")).toBe("v1");
    expect(rows(join(dist, "data", "osaka.db"))).toEqual(["a"]);
  }, 120000);
});
