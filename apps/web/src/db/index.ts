import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import * as schema from "./schema";

let cached: ReturnType<typeof create> | undefined;

function create(file: string) {
  mkdirSync(dirname(file), { recursive: true });
  const d = drizzle(new Database(file, { create: true }), { schema });
  migrate(d, { migrationsFolder: resolve(/*turbopackIgnore: true*/ process.env.MIGRATIONS_DIR ?? "drizzle") });
  return d;
}

/** Lazy: nothing touches the DB file at import/build time. File = DB_FILE (default data/osaka.db). */
export function db() {
  return (cached ??= create(resolve(/*turbopackIgnore: true*/ process.env.DB_FILE ?? "data/osaka.db")));
}
