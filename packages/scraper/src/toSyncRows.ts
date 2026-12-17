import { checkRoom, type IsoDate, type Site, type SyncRow } from "@osaka/linen";
import type { RoomDay } from "./parseDay";
import type { NextStay } from "./parseReport";

export interface SyncDay {
  rows: SyncRow[];
  /** Booking yang belum ditetapkan ke kamar (nomor kosong): tidak bisa jadi SyncRow, perlu input manual. */
  unassigned: RoomDay[];
  /** Baris kedua dst untuk kamar yang sama di hari yang sama (entri ganda di minpakuIN, contoh 803 Shinsaibashi 22 Des 2026). */
  duplicates: RoomDay[];
  /** Kamar yang detailnya tak terbaca (format "kamar X YYYY-MM-DD: alasan"); barisnya jatuh ke kapasitas ranjang. */
  warnings: string[];
}

/**
 * RoomDay (daftar 日) → SyncRow linen. Tipe di daftar divalidasi silang dengan tabel nomor kamar.
 * `guests`/`nights` = 計人数/泊数 booking BERIKUTNYA (SPEC), bukan tamu check-out di daftar 日, jadi hanya
 * diisi dari `next` (halaman detail). Kosong = roomUsage pakai kapasitas ranjang.
 */
export function toSyncRows(
  site: Site,
  date: IsoDate,
  days: readonly RoomDay[],
  /** Booking berikutnya per reportId (dari halaman detail). Tanpa entri = guests/nights kosong. */
  next: ReadonlyMap<number, NextStay | null> = new Map(),
): SyncDay {
  const rows: SyncRow[] = [];
  const unassigned: RoomDay[] = [];
  const duplicates: RoomDay[] = [];
  const seen = new Set<string>();

  for (const day of days) {
    if (day.kamar === null) {
      unassigned.push(day);
      continue;
    }
    if (day.tipe === null) throw new Error(`Kamar ${day.kamar} (${site} ${date}) tanpa tipe di daftar.`);
    checkRoom(site, day.kamar, day.tipe);
    if (seen.has(day.kamar)) {
      duplicates.push(day);
      continue;
    }
    seen.add(day.kamar);
    const stay = next.get(day.reportId);
    rows.push(stay ? { site, date, room: day.kamar, guests: stay.guests, nights: stay.nights } : { site, date, room: day.kamar });
  }
  return { rows, unassigned, duplicates, warnings: [] };
}
