"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { checkRoom, roomTypeOf, type Site } from "@osaka/linen";
import { db } from "../db";
import * as t from "../db/schema";
import { loadHolidays } from "../lib/data";
import { SITES, planOrder } from "../lib/pipeline";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optInt = (f: FormData, k: string) => (str(f, k) === "" ? null : Number(str(f, k)));

function back(orderDate: string, params: Record<string, string>): never {
  redirect(`/?${new URLSearchParams({ orderDate, ...params })}`);
}

/** Sync needs a local Chrome (CDP) logged in to minpakuIN, so it only works when the app runs on this PC. */
export async function syncData(f: FormData) {
  const orderDate = str(f, "orderDate");
  let msg: string;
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
    back(orderDate, { error: e instanceof Error ? e.message : String(e) });
  }
  back(orderDate, { ok: msg });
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
    back(orderDate, { error: e instanceof Error ? e.message : String(e) });
  }
  back(orderDate, { ok: "Input manual disimpan." });
}

export async function deleteUnassigned(f: FormData) {
  await db().delete(t.manualUnassigned).where(eq(t.manualUnassigned.id, Number(str(f, "id"))));
  back(str(f, "orderDate"), {});
}

export async function addHoliday(f: FormData) {
  const orderDate = str(f, "orderDate");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str(f, "date"))) back(orderDate, { error: "Tanggal libur tidak valid." });
  await db().insert(t.vendorHolidays).values({ vendor: str(f, "vendor"), date: str(f, "date") }).onConflictDoNothing();
  back(orderDate, {});
}

export async function deleteHoliday(f: FormData) {
  await db()
    .delete(t.vendorHolidays)
    .where(and(eq(t.vendorHolidays.vendor, str(f, "vendor")), eq(t.vendorHolidays.date, str(f, "date"))));
  back(str(f, "orderDate"), {});
}
