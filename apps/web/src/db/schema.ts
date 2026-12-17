import { index, integer, real, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import type { SyncRow } from "@osaka/linen";
import type { RoomDay } from "@osaka/scraper";

/** Every sync inserts a new row; latest vs previous per (site, date) gives the sync diff. */
export const syncSnapshots = sqliteTable(
  "sync_snapshots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    site: text("site").notNull(),
    date: text("date").notNull(), // YYYY-MM-DD
    rows: text("rows", { mode: "json" }).$type<SyncRow[]>().notNull(),
    unassigned: text("unassigned", { mode: "json" }).$type<RoomDay[]>().notNull(),
    duplicates: text("duplicates", { mode: "json" }).$type<RoomDay[]>().notNull(),
    syncedAt: integer("synced_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  (t) => [index("sync_snapshots_site_date_synced_idx").on(t.site, t.date, t.syncedAt)],
);

export const overrides = sqliteTable(
  "overrides",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    site: text("site").notNull(),
    date: text("date").notNull(),
    room: text("room").notNull(),
    guests: integer("guests"),
    nights: integer("nights"),
    cleaned: integer("cleaned", { mode: "boolean" }),
    original: text("original", { mode: "json" }).$type<{ guests?: number; nights?: number } | null>(),
  },
  (t) => [unique().on(t.site, t.date, t.room)],
);

/** Manual input for bookings minpakuIN lists without a room number. */
export const manualUnassigned = sqliteTable(
  "manual_unassigned",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    site: text("site").notNull(),
    date: text("date").notNull(),
    room: text("room").notNull(),
    type: text("type"), // optional raw type, cross-checked against the room table
    guests: integer("guests"),
    nights: integer("nights"),
  },
  (t) => [unique().on(t.site, t.date, t.room)],
);

export const vendorHolidays = sqliteTable(
  "vendor_holidays",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    vendor: text("vendor").notNull(),
    date: text("date").notNull(),
  },
  (t) => [unique().on(t.vendor, t.date)],
);

export const bufferSettings = sqliteTable("buffer_settings", {
  site: text("site").primaryKey(),
  /** OrderItem -> percent */
  pct: text("pct", { mode: "json" }).$type<Record<string, number>>().notNull().default({}),
  longWindowMultiplier: real("long_window_multiplier").notNull().default(1),
});
