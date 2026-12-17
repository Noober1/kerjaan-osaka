import { type IsoDate, type Site, addDays } from "@osaka/linen";
import type { DayCount } from "@osaka/scraper";
import { type DataSource, sourceLine } from "./daily";

/** Satu order linen tersimpan. Jumlah sudah final (setelah buffer/kemasan); tidak dihitung ulang. */
export interface OrderRecord {
  site: Site;
  vendor: string;
  orderDate: IsoDate;
  deliveryDate: IsoDate;
  /** key = nama item, mis. "bathTowel". */
  items: Readonly<Record<string, number>>;
}

export interface MonthlyReport {
  site: Site;
  year: number;
  month: number;
  /** Hari kalender tanpa data sync (bukan nol). */
  missingDays: IsoDate[];
  /** Jumlah hari yang punya data. */
  daysWithData: number;
  /** Total kamar dari header 月 per hari: SUDAH termasuk unassigned (sama dengan DayLoad.rooms; beda dengan DailyReport.rooms). */
  totalRooms: number;
  /** null kalau tidak ada data. */
  averagePerDay: number | null;
  peak: { date: IsoDate; rooms: number } | null;
  /** Order dengan orderDate di bulan itu, urut tanggal. */
  orders: OrderRecord[];
  orderTotals: Record<string, number>;
  source: DataSource;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Semua tanggal kalender bulan itu. */
export function monthDays(year: number, month: number): IsoDate[] {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) throw new Error(`Bulan tidak valid: ${year}-${month}`);
  const first = `${year}-${pad(month)}-01`;
  const out: IsoDate[] = [];
  for (let d = first; d.startsWith(`${year}-${pad(month)}`); d = addDays(d, 1)) out.push(d);
  return out;
}

export function monthlyReport(
  site: Site,
  year: number,
  month: number,
  counts: readonly DayCount[],
  orders: readonly OrderRecord[] = [],
  source: DataSource = {},
): MonthlyReport {
  const days = monthDays(year, month);
  const byDate = new Map<IsoDate, number>();
  for (const c of counts) {
    if (byDate.has(c.tanggal)) throw new Error(`Tanggal duplikat pada counts: ${c.tanggal}`);
    byDate.set(c.tanggal, c.jumlahKamar);
  }
  const missingDays = days.filter((d) => !byDate.has(d));
  const known = days.filter((d) => byDate.has(d)).map((d) => ({ date: d, rooms: byDate.get(d)! }));
  const totalRooms = known.reduce((n, k) => n + k.rooms, 0);
  const peak = known.reduce<{ date: IsoDate; rooms: number } | null>((p, k) => (p === null || k.rooms > p.rooms ? k : p), null);

  const prefix = `${year}-${pad(month)}-`;
  const mine = orders
    .filter((o) => o.site === site && o.orderDate.startsWith(prefix))
    .sort((a, b) => a.orderDate.localeCompare(b.orderDate) || a.vendor.localeCompare(b.vendor));
  const orderTotals: Record<string, number> = {};
  for (const o of mine) for (const [k, v] of Object.entries(o.items)) orderTotals[k] = (orderTotals[k] ?? 0) + v;

  return {
    site, year, month, missingDays,
    daysWithData: known.length,
    totalRooms,
    averagePerDay: known.length ? totalRooms / known.length : null,
    peak,
    orders: mine,
    orderTotals,
    source,
  };
}

export function formatMonthly(r: MonthlyReport): string {
  const lines = [`${r.year}-${pad(r.month)}\t${r.site}`];
  if (r.daysWithData === 0) lines.push("kamar\ttidak ada data");
  else {
    lines.push(`total kamar\t${r.totalRooms}`, `rata-rata/hari\t${r.averagePerDay!.toFixed(2)}`, `puncak\t${r.peak!.date}\t${r.peak!.rooms}`);
  }
  if (r.missingDays.length) lines.push(`catatan: tanpa data\t${r.missingDays.length} hari`);
  for (const o of r.orders) {
    lines.push(`order\t${o.orderDate}\t${o.vendor}\t${Object.entries(o.items).map(([k, v]) => `${k}=${v}`).join(" ")}`);
  }
  for (const [k, v] of Object.entries(r.orderTotals)) lines.push(`total ${k}\t${v}`);
  const src = sourceLine(r.source);
  if (src) lines.push(src);
  return lines.join("\n");
}
