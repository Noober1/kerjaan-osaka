import { inArray } from "drizzle-orm";
import type { IsoDate, Override, Site } from "@osaka/linen";
import { db } from "../db";
import * as t from "../db/schema";
import type { ManualEntry } from "./pipeline";

export async function loadData(dates: readonly IsoDate[]) {
  const d = db();
  const [snaps, ovs, manual, holidays, buffers] = await Promise.all([
    dates.length ? d.select().from(t.syncSnapshots).where(inArray(t.syncSnapshots.date, [...dates])) : [],
    d.select().from(t.overrides),
    d.select().from(t.manualUnassigned),
    d.select().from(t.vendorHolidays),
    d.select().from(t.bufferSettings),
  ]);
  return {
    snapshots: snaps,
    overrides: ovs.map(
      (o): Override => ({
        site: o.site as Site,
        date: o.date,
        room: o.room,
        ...(o.guests != null && { guests: o.guests }),
        ...(o.nights != null && { nights: o.nights }),
        ...(o.cleaned != null && { cleaned: o.cleaned }),
        original: o.original ?? null,
      }),
    ),
    // Override has no id field (applyOverrides rejects unknown keys), so ids travel separately
    overrideIds: Object.fromEntries(ovs.map((o) => [`${o.site}|${o.date}|${o.room}`, o.id])),
    manual: manual as (ManualEntry & { id: number })[],
    holidays,
    buffers,
  };
}

/** Holidays only (needed before the date plan is known). */
export async function loadHolidays() {
  const rows = await db().select().from(t.vendorHolidays);
  const out: Record<string, IsoDate[]> = {};
  for (const r of rows) (out[r.vendor] ??= []).push(r.date);
  return { byVendor: out, rows };
}
