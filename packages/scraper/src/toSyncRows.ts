import { checkRoom, type IsoDate, type Site, type SyncRow } from "@osaka/linen";
import type { RoomDay } from "./parseDay";

export interface SyncDay {
  rows: SyncRow[];
  /** Booking yang belum ditetapkan ke kamar (nomor kosong): tidak bisa jadi SyncRow, perlu input manual. */
  unassigned: RoomDay[];
  /** Baris kedua dst untuk kamar yang sama di hari yang sama (entri ganda di minpakuIN, contoh 803 Shinsaibashi 22 Des 2026). */
  duplicates: RoomDay[];
}

/**
 * RoomDay (daftar 日) → SyncRow linen. Tipe di daftar divalidasi silang dengan tabel nomor kamar.
 * `guests` dan `nights` sengaja tidak diisi: 計人数/泊数 di 清掃リスト = booking berikutnya, sedangkan
 * daftar 日 hanya memuat tamu yang check-out. Kosong = roomUsage pakai kapasitas ranjang.
 * shortcut: isi guests/nights setelah halaman detail (次チェックイン情報) di-scrape.
 */
export function toSyncRows(site: Site, date: IsoDate, days: readonly RoomDay[]): SyncDay {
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
    rows.push({ site, date, room: day.kamar });
  }
  return { rows, unassigned, duplicates };
}
