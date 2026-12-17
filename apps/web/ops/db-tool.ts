// Run with the bundled runtime: bun.exe ops\db-tool.ts backup <src.db> <dest.db> | check <file.db> | recover <file.db>
import { Database } from "bun:sqlite";
import { existsSync, renameSync, rmSync } from "node:fs";

/** Returns "ok" or the first integrity_check problem. Throws when the file is not a readable SQLite DB. */
export function integrityCheck(file: string): string {
  if (!existsSync(file)) throw new Error(`file not found: ${file}`);
  const d = new Database(file, { readonly: true });
  try {
    const row = d.query("PRAGMA integrity_check").get() as { integrity_check: string };
    return row.integrity_check;
  } finally {
    d.close();
  }
}

/** Opens read-write so SQLite rolls back a hot journal (stale -journal after a forced kill), then returns integrity_check. */
export function recover(file: string): string {
  if (!existsSync(file)) throw new Error(`file not found: ${file}`);
  const d = new Database(file, { readwrite: true });
  try {
    const row = d.query("PRAGMA integrity_check").get() as { integrity_check: string };
    return row.integrity_check;
  } finally {
    d.close();
  }
}

/** Consistent snapshot via VACUUM INTO (safe while the server has the DB open); verified before it appears under its final name. */
export function backup(src: string, dest: string): void {
  if (existsSync(dest)) throw new Error(`destination exists: ${dest}`);
  const tmp = `${dest}.tmp`;
  rmSync(tmp, { force: true });
  const d = new Database(src, { readwrite: true }); // no create: a missing source must fail
  try {
    d.run("PRAGMA busy_timeout = 10000");
    d.query("VACUUM INTO ?").run(tmp);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw e;
  } finally {
    d.close();
  }
  const res = integrityCheck(tmp);
  if (res !== "ok") {
    rmSync(tmp, { force: true });
    throw new Error(`snapshot failed integrity_check: ${res}`);
  }
  renameSync(tmp, dest);
}

if (import.meta.main) {
  const [cmd, a, b] = process.argv.slice(2);
  try {
    if (cmd === "backup" && a && b) backup(a, b);
    else if ((cmd === "check" || cmd === "recover") && a) {
      const res = cmd === "check" ? integrityCheck(a) : recover(a);
      console.log(res);
      if (res !== "ok") process.exit(1);
    } else throw new Error("usage: db-tool.ts backup <src> <dest> | check <file> | recover <file>");
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
