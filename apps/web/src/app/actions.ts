"use server";

import { and, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkRoom, createOverride, roomTypeOf, type Site } from "@osaka/linen";
import { db } from "../db";
import * as t from "../db/schema";
import { loadHolidays } from "../lib/data";
import { parseBufferInput, parseOverrideInput, parseRowId, tabFromReferer } from "../lib/inputs";
import { SITES, planOrder } from "../lib/pipeline";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optInt = (f: FormData, k: string) => (str(f, k) === "" ? null : Number(str(f, k)));

/** Redirect home, keeping the active site tab (taken from the Referer; SiteTabs mirrors it into ?tab=). */
async function back(orderDate: string, params: Record<string, string>): Promise<never> {
  const tab = tabFromReferer((await headers()).get("referer"), SITES);
  redirect(`/?${new URLSearchParams({ orderDate, ...(tab ? { tab } : {}), ...params })}`);
}

/** Sync needs a local Chrome (CDP) logged in to minpakuIN, so it only works when the app runs on this PC. */
export async function syncData(f: FormData) {
  const orderDate = str(f, "orderDate");
  let msg = "";
  try {
    if (process.env.VERCEL) {
      throw new Error("Sync hanya bisa dari PC lokal (butuh Chrome login minpakuIN via CDP), bukan dari Vercel. Jalankan `bun run dev` di PC.");
    }
    const { dates } = planOrder(orderDate, (await loadHolidays()).byVendor);
    const { connectChrome, scrapeSyncDay } = await import("@osaka/scraper");
    const { context, disconnect } = await connectChrome();
    try {
      for (const site of SITES) {
        for (const date of dates) {
          const day = await scrapeSyncDay(context, site, date);
          await db().insert(t.syncSnapshots).values({ site, date, ...day });
        }
      }
    } finally {
      await disconnect();
    }
    msg = `Sync selesai (${dates.length} hari, ${SITES.length} lokasi).`;
  } catch (e) {
    return back(orderDate, { error: e instanceof Error ? e.message : String(e) });
  }
  return back(orderDate, { ok: msg });
}

export async function addUnassigned(f: FormData) {
  const orderDate = str(f, "orderDate");
  try {
    const site = str(f, "site") as Site;
    const room = str(f, "room");
    const type = str(f, "type") || null;
    if (type) checkRoom(site, room, type);
    else roomTypeOf(site, room);
    const guests = optInt(f, "guests");
    const nights = optInt(f, "nights");
    if (guests !== null && (!Number.isInteger(guests) || guests < 0)) throw new Error("計人数 tidak valid");
    if (nights !== null && (!Number.isInteger(nights) || nights < 1)) throw new Error("泊数 tidak valid");
    if (guests && nights === null) throw new Error("泊数 wajib kalau 計人数 diisi");
    await db()
      .insert(t.manualUnassigned)
      .values({ site, date: str(f, "date"), room, type, guests, nights })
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str(f, "date"))) return back(orderDate, { error: "Tanggal libur tidak valid." });
  await db().insert(t.vendorHolidays).values({ vendor: str(f, "vendor"), date: str(f, "date") }).onConflictDoNothing();
  return back(orderDate, {});
}

export async function deleteHoliday(f: FormData) {
  await db()
    .delete(t.vendorHolidays)
    .where(and(eq(t.vendorHolidays.vendor, str(f, "vendor")), eq(t.vendorHolidays.date, str(f, "date"))));
  return back(str(f, "orderDate"), {});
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
    const o = createOverride(snap?.rows ?? [], i);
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
    const v = { pct: b.pct as Record<string, number>, longWindowMultiplier: b.longWindowMultiplier };
    await db().insert(t.bufferSettings).values({ site: b.site, ...v }).onConflictDoUpdate({ target: t.bufferSettings.site, set: v });
  } catch (e) {
    return back(orderDate, { error: e instanceof Error ? e.message : String(e) });
  }
  return back(orderDate, { ok: "Buffer disimpan." });
}
