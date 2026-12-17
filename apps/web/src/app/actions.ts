"use server";

import { and, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkRoom, createOverride, roomTypeOf } from "@osaka/linen";
import { db } from "../db";
import * as t from "../db/schema";
import { loadHolidays } from "../lib/data";
import { keepInputParams, mergeBuffer, parseBufferInput, parseHolidayInput, parseOverrideInput, parseRowId, parseSiteDate, syncMessage, tabFromReferer } from "../lib/inputs";
import { SITES, VENDORS, mergeUnassigned, planOrder } from "../lib/pipeline";
import { resetProgress, startProgress, tickProgress } from "../lib/sync-progress";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optInt = (f: FormData, k: string) => (str(f, k) === "" ? null : Number(str(f, k)));

/** Redirect home, keeping the active site tab (taken from the Referer; SiteTabs mirrors it into ?tab=). */
async function back(orderDate: string, params: Record<string, string>): Promise<never> {
  const referer = (await headers()).get("referer");
  const tab = tabFromReferer(referer, SITES);
  redirect(`/?${new URLSearchParams({ ...keepInputParams(referer), orderDate, ...(tab ? { tab } : {}), ...params })}`);
}

let syncing = false;

/** Sync needs a local Chrome (CDP) logged in to minpakuIN, so it only works when the app runs on this PC. */
export async function syncData(f: FormData) {
  const orderDate = str(f, "orderDate");
  if (syncing) return back(orderDate, { error: "Sync sedang berjalan" });
  syncing = true;
  let msg = "";
  const warnings: string[] = [];
  try {
    const { dates } = planOrder(orderDate, (await loadHolidays()).byVendor);
    startProgress(dates.length * SITES.length);
    const { connectChrome, scrapeSyncDay } = await import("@osaka/scraper");
    const { context, disconnect } = await connectChrome();
    const days: ({ site: string; date: string } & Omit<Awaited<ReturnType<typeof scrapeSyncDay>>, "warnings">)[] = [];
    try {
      for (const site of SITES) {
        for (const date of dates) {
          const { warnings: dayWarnings, ...day } = await scrapeSyncDay(context, site, date);
          warnings.push(...dayWarnings);
          days.push({ site, date, ...day });
          tickProgress();
        }
      }
    } finally {
      await disconnect();
    }
    // All-or-nothing: a failed scrape leaves no mix of fresh and stale days.
    db().transaction((tx) => {
      for (const d of days) tx.insert(t.syncSnapshots).values(d).run();
    });
    msg = syncMessage(dates.length, SITES.length, warnings);
  } catch (e) {
    return back(orderDate, { error: e instanceof Error ? e.message : String(e) });
  } finally {
    syncing = false;
    resetProgress();
  }
  return back(orderDate, { ok: msg });
}

export async function addUnassigned(f: FormData) {
  const orderDate = str(f, "orderDate");
  try {
    const { site, date } = parseSiteDate(str(f, "site"), str(f, "date"));
    const room = str(f, "room");
    const type = str(f, "type") || null;
    if (type) checkRoom(site, room, type);
    else roomTypeOf(site, room);
    const guests = optInt(f, "guests");
    const nights = optInt(f, "nights");
    if (guests !== null && (!Number.isInteger(guests) || guests < 0 || guests > 99)) throw new Error("計人数 tidak valid");
    if (nights !== null && (!Number.isInteger(nights) || nights < 1 || nights > 99)) throw new Error("泊数 tidak valid");
    if (guests && nights === null) throw new Error("泊数 wajib kalau 計人数 diisi");
    await db()
      .insert(t.manualUnassigned)
      .values({ site, date, room, type, guests, nights })
      .onConflictDoUpdate({ target: [t.manualUnassigned.site, t.manualUnassigned.date, t.manualUnassigned.room], set: { type, guests, nights } });
  } catch (e) {
    return back(orderDate, { error: e instanceof Error ? e.message : String(e) });
  }
  return back(orderDate, { ok: "Input manual disimpan." });
}

export async function deleteUnassigned(f: FormData) {
  try {
    await db().delete(t.manualUnassigned).where(eq(t.manualUnassigned.id, parseRowId(str(f, "id"))));
  } catch (e) {
    return back(str(f, "orderDate"), { error: e instanceof Error ? e.message : String(e) });
  }
  return back(str(f, "orderDate"), {});
}

export async function addHoliday(f: FormData) {
  const orderDate = str(f, "orderDate");
  try {
    const h = parseHolidayInput(str(f, "vendor"), str(f, "date"), VENDORS.map((v) => v.name));
    await db().insert(t.vendorHolidays).values(h).onConflictDoNothing();
  } catch (e) {
    return back(orderDate, { error: e instanceof Error ? e.message : String(e) });
  }
  return back(orderDate, {});
}

export async function deleteHoliday(f: FormData) {
  const orderDate = str(f, "orderDate");
  try {
    const h = parseHolidayInput(str(f, "vendor"), str(f, "date"), VENDORS.map((v) => v.name));
    await db().delete(t.vendorHolidays).where(and(eq(t.vendorHolidays.vendor, h.vendor), eq(t.vendorHolidays.date, h.date)));
  } catch (e) {
    return back(orderDate, { error: e instanceof Error ? e.message : String(e) });
  }
  return back(orderDate, {});
}

/** Create or edit an override (unique per site+date+room). `original` is re-snapshotted from the latest sync. */
export async function saveOverride(f: FormData) {
  const orderDate = str(f, "orderDate");
  try {
    const i = parseOverrideInput((k) => str(f, k));
    const [snap] = await db()
      .select()
      .from(t.syncSnapshots)
      .where(and(eq(t.syncSnapshots.site, i.site), eq(t.syncSnapshots.date, i.date)))
      .orderBy(desc(t.syncSnapshots.syncedAt), desc(t.syncSnapshots.id))
      .limit(1);
    if (!snap) throw new Error("Belum ada data sync untuk lokasi/tanggal ini. Sync dulu.");
    const manual = (await db().select().from(t.manualUnassigned).where(and(eq(t.manualUnassigned.site, i.site), eq(t.manualUnassigned.date, i.date)))).map((m) => ({ ...m, site: i.site, date: i.date }));
    // Manual rooms live outside the sync rows; without merging, `original` would be null and the override shows stale forever.
    const o = createOverride(mergeUnassigned(snap.rows, manual).rows, i);
    const set = { guests: o.guests ?? null, nights: o.nights ?? null, cleaned: o.cleaned ?? null, original: o.original };
    await db()
      .insert(t.overrides)
      .values({ site: o.site, date: o.date, room: o.room, ...set })
      .onConflictDoUpdate({ target: [t.overrides.site, t.overrides.date, t.overrides.room], set });
  } catch (e) {
    return back(orderDate, { error: e instanceof Error ? e.message : String(e) });
  }
  return back(orderDate, { ok: "Override disimpan." });
}

export async function deleteOverride(f: FormData) {
  try {
    await db().delete(t.overrides).where(eq(t.overrides.id, parseRowId(str(f, "id"))));
  } catch (e) {
    return back(str(f, "orderDate"), { error: e instanceof Error ? e.message : String(e) });
  }
  return back(str(f, "orderDate"), {});
}

export async function saveBuffer(f: FormData) {
  const orderDate = str(f, "orderDate");
  try {
    const b = parseBufferInput((k) => str(f, k));
    db().transaction((tx) => {
      const [stored] = tx.select().from(t.bufferSettings).where(eq(t.bufferSettings.site, b.site)).all();
      const v = mergeBuffer(stored, b);
      tx.insert(t.bufferSettings).values({ site: b.site, ...v }).onConflictDoUpdate({ target: t.bufferSettings.site, set: v }).run();
    });
  } catch (e) {
    return back(orderDate, { error: e instanceof Error ? e.message : String(e) });
  }
  return back(orderDate, { ok: "Buffer disimpan." });
}
