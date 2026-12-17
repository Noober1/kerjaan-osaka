import type { IsoDate, Site } from "@osaka/linen";
import type { DayCount } from "@osaka/scraper";

/** Beban satu hari di satu lokasi. */
export interface DayLoad {
  date: IsoDate;
  site: Site;
  /**
   * Jumlah kamar dibersihkan, SUDAH termasuk booking unassigned (seperti header 月).
   * Beda dengan DailyReport.rooms yang mengecualikan unassigned; sama dengan MonthlyReport.totalRooms.
   */
  rooms: number;
  /** true = data hari jauh, masih bisa berubah. */
  estimated: boolean;
}

export interface StaffingSettings {
  /** Kamar per orang per shift. Wajib diisi user, tidak ada default. */
  capacityPerStaff: number;
  /** Staf minimum pada hari yang punya beban. Default 0. */
  minStaffOnWorkDay?: number;
  /** Beban (kamar) mulai dari sini dianggap tinggi. undefined = tanpa peringatan beban tinggi. */
  highLoadRooms?: number;
}

export interface LoadOptions {
  /** Tanggal mulai dianggap perkiraan (inklusif). undefined = tidak ada yang perkiraan. */
  estimatedFrom?: IsoDate;
}

/** DayCount hasil parseMonth → DayLoad satu lokasi. */
export function loadsFromCounts(site: Site, counts: readonly DayCount[], { estimatedFrom }: LoadOptions = {}): DayLoad[] {
  return counts.map((c) => ({
    date: c.tanggal,
    site,
    rooms: c.jumlahKamar,
    estimated: estimatedFrom !== undefined && c.tanggal >= estimatedFrom,
  }));
}

/** Staf dibutuhkan = ceil(kamar / kapasitas), minimum min; beban 0 → 0. */
export function requiredStaff(rooms: number, s: StaffingSettings): number {
  if (!Number.isInteger(rooms) || rooms < 0) throw new Error(`Jumlah kamar tidak valid: ${rooms}`);
  if (!Number.isFinite(s.capacityPerStaff) || s.capacityPerStaff <= 0) {
    throw new Error(`Kapasitas per staf harus diisi (> 0): ${s.capacityPerStaff}`);
  }
  const min = s.minStaffOnWorkDay ?? 0;
  if (!Number.isInteger(min) || min < 0) throw new Error(`Staf minimum tidak valid: ${min}`);
  if (rooms === 0) return 0;
  return Math.max(min, Math.ceil(rooms / s.capacityPerStaff));
}
