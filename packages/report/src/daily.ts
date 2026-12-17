import type { IsoDate, Site } from "@osaka/linen";
import type { RoomDay } from "@osaka/scraper";

/** Hanya 清掃済 dihitung selesai (SPEC). */
export const DONE_STATUS = "清掃済";
export const UNASSIGNED_TYPE = "(unassigned)";

/** Jejak data: dari mana angka berasal. Diisi pemanggil dari catatan sync. */
export interface DataSource {
  syncedAt?: string;
  version?: string;
}

/** Baris "sumber" untuk laporan teks; null kalau tidak ada jejak. */
export function sourceLine(source: DataSource): string | null {
  if (!source.syncedAt && !source.version) return null;
  return `sumber\t${source.version ?? ""} ${source.syncedAt ?? ""}`.trimEnd();
}

export interface DailyReport {
  site: Site;
  date: IsoDate;
  /** no-data: belum pernah sync (bukan nol). scheduled: tanggal belum lewat. past: sudah lewat/hari ini. */
  state: "no-data" | "scheduled" | "past";
  /** Kamar bernomor, tanpa duplikat; MENGECUALIKAN unassigned (beda dengan DayLoad.rooms/MonthlyReport.totalRooms yang menyertakannya; total = rooms + unassigned). */
  rooms: number;
  done: number;
  pending: number;
  byType: Record<string, number>;
  /** Catatan kualitas data, TIDAK ikut dalam `rooms`. */
  unassigned: number;
  duplicates: string[];
  source: DataSource;
}

/**
 * Laporan harian satu lokasi. rows undefined = tidak ada data sync.
 * today harus tanggal JST (YYYY-MM-DD). today: tanggal > today → "scheduled", tidak ada yang dihitung selesai.
 */
export function dailyReport(site: Site, date: IsoDate, rows: readonly RoomDay[] | undefined, today: IsoDate, source: DataSource = {}): DailyReport {
  const base = { site, date, source, byType: {}, rooms: 0, done: 0, pending: 0, unassigned: 0, duplicates: [] };
  if (rows === undefined) return { ...base, state: "no-data" };

  const seen = new Map<string, RoomDay>();
  const dup = new Set<string>();
  let unassigned = 0;
  for (const r of rows) {
    if (r.kamar === null) unassigned++;
    else if (seen.has(r.kamar)) dup.add(r.kamar);
    else seen.set(r.kamar, r);
  }

  const byType: Record<string, number> = {};
  let done = 0;
  for (const r of seen.values()) {
    const t = r.tipe ?? UNASSIGNED_TYPE;
    byType[t] = (byType[t] ?? 0) + 1;
    if (r.statusBersih === DONE_STATUS) done++;
  }
  const future = date > today;
  if (future) done = 0;
  return {
    ...base,
    state: future ? "scheduled" : "past",
    rooms: seen.size,
    done,
    pending: seen.size - done,
    byType,
    unassigned,
    duplicates: [...dup].sort(),
  };
}

export function formatDaily(r: DailyReport): string {
  const head = `${r.date}\t${r.site}`;
  if (r.state === "no-data") return `${head}\ttidak ada data`;
  const lines = [
    `${head}\t${r.state === "scheduled" ? "terjadwal" : "lewat"}`,
    `kamar\t${r.rooms}`,
    `selesai\t${r.done}`,
    `belum\t${r.pending}`,
    ...Object.entries(r.byType).map(([t, n]) => `tipe ${t}\t${n}`),
  ];
  if (r.unassigned) lines.push(`catatan: tanpa nomor kamar\t${r.unassigned}`, `total termasuk tanpa nomor\t${r.rooms + r.unassigned}`);
  if (r.duplicates.length) lines.push(`catatan: duplikat\t${r.duplicates.join(",")}`);
  const src = sourceLine(r.source);
  if (src) lines.push(src);
  return lines.join("\n");
}
