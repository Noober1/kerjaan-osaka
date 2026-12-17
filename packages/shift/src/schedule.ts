import type { IsoDate, Site } from "@osaka/linen";
import { type DayLoad, type StaffingSettings, requiredStaff } from "./load";

export interface Staff {
  name: string;
  /** Lokasi yang bisa ditangani. */
  sites: readonly Site[];
  /** Hari kerja 0 = Minggu ... 6 = Sabtu. undefined = semua hari. */
  weekdays?: readonly number[];
  /** Libur/izin. */
  daysOff?: readonly IsoDate[];
  /** Boleh di >1 lokasi sehari. Default false. */
  multiSite?: boolean;
}

/** Override manual: delta staf dibutuhkan pada tanggal+lokasi; menimpa saran otomatis. */
export interface ShiftOverride {
  date: IsoDate;
  site: Site;
  delta: number;
  note?: string;
}

export type WarningKind = "shortage" | "estimated" | "highLoad";

export interface DayPlan {
  date: IsoDate;
  site: Site;
  rooms: number;
  suggested: number;
  override: number;
  /** suggested + override, minimal 0. */
  required: number;
  assigned: string[];
  /** assigned.length - required (negatif = kurang). */
  gap: number;
  warnings: WarningKind[];
}

export function isAvailable(s: Staff, site: Site, date: IsoDate): boolean {
  if (!s.sites.includes(site)) return false;
  if (s.daysOff?.includes(date)) return false;
  if (s.weekdays) {
    const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (!s.weekdays.includes(wd)) return false;
  }
  return true;
}

/**
 * Draf jadwal: per tanggal, per lokasi (urutan input), pilih staf tersedia dengan
 * penugasan paling sedikit sejauh ini. Hanya saran; manusia yang menetapkan.
 */
export function planShifts(
  loads: readonly DayLoad[],
  staff: readonly Staff[],
  settings: StaffingSettings,
  overrides: readonly ShiftOverride[] = [],
): DayPlan[] {
  const names = new Set(staff.map((s) => s.name));
  if (names.size !== staff.length) throw new Error("Nama staf harus unik");
  const loadKeys = new Set<string>();
  for (const l of loads) {
    const k = `${l.date}|${l.site}`;
    if (loadKeys.has(k)) throw new Error(`Beban duplikat untuk ${k}`);
    loadKeys.add(k);
  }
  const orphans = overrides.map((o) => `${o.date}|${o.site}`).filter((k) => !loadKeys.has(k));
  if (orphans.length) throw new Error(`Override tanpa beban pada tanggal+lokasi: ${[...new Set(orphans)].join(", ")}`);
  const count = new Map<string, number>(staff.map((s) => [s.name, 0]));
  const dates = [...new Set(loads.map((l) => l.date))].sort();
  const plans: DayPlan[] = [];

  for (const date of dates) {
    const busy = new Set<string>(); // sudah di-assign hari ini (untuk non-multiSite)
    for (const l of loads.filter((x) => x.date === date)) {
      const suggested = requiredStaff(l.rooms, settings);
      const override = overrides.filter((o) => o.date === date && o.site === l.site).reduce((n, o) => n + o.delta, 0);
      const required = Math.max(0, suggested + override);
      const pool = staff
        .filter((s) => isAvailable(s, l.site, date) && (s.multiSite || !busy.has(s.name)))
        .sort((a, b) => count.get(a.name)! - count.get(b.name)!);
      const assigned = pool.slice(0, required).map((s) => s.name);
      for (const n of assigned) {
        busy.add(n);
        count.set(n, count.get(n)! + 1);
      }
      const warnings: WarningKind[] = [];
      if (assigned.length < required) warnings.push("shortage");
      if (l.estimated) warnings.push("estimated");
      if (settings.highLoadRooms !== undefined && l.rooms >= settings.highLoadRooms) warnings.push("highLoad");
      plans.push({ date, site: l.site, rooms: l.rooms, suggested, override, required, assigned, gap: assigned.length - required, warnings });
    }
  }
  return plans;
}

export const shortageDays = (plans: readonly DayPlan[]): DayPlan[] => plans.filter((p) => p.warnings.includes("shortage"));

export interface PlanChange {
  date: IsoDate;
  site: Site;
  /** null = tidak ada di salah satu sisi. */
  before: Pick<DayPlan, "rooms" | "required" | "assigned"> | null;
  after: Pick<DayPlan, "rooms" | "required" | "assigned"> | null;
}

/** Selisih dua draf (mis. sebelum/sesudah sync ulang): hanya tanggal+lokasi yang berubah. */
export function diffPlans(prev: readonly DayPlan[], next: readonly DayPlan[]): PlanChange[] {
  const pick = (p: DayPlan | undefined) => (p ? { rooms: p.rooms, required: p.required, assigned: p.assigned } : null);
  const same = (x: ReturnType<typeof pick>, y: ReturnType<typeof pick>) =>
    x === null || y === null
      ? x === y
      : x.rooms === y.rooms && x.required === y.required && x.assigned.length === y.assigned.length && x.assigned.every((n, i) => n === y.assigned[i]);
  const entries = new Map<string, { date: IsoDate; site: Site; a?: DayPlan; b?: DayPlan }>();
  for (const [side, plans] of [["a", prev], ["b", next]] as const) {
    for (const p of plans) {
      const k = `${p.date}|${p.site}`;
      const e = entries.get(k) ?? { date: p.date, site: p.site };
      e[side] = p;
      entries.set(k, e);
    }
  }
  const out: PlanChange[] = [];
  for (const k of [...entries.keys()].sort()) {
    const e = entries.get(k)!;
    const before = pick(e.a);
    const after = pick(e.b);
    if (!same(before, after)) out.push({ date: e.date, site: e.site, before, after });
  }
  return out;
}

/** Tabel tanggal x staf (TSV, siap tempel ke sheet). Sel = kode lokasi, kosong = tidak bertugas. */
export function formatSchedule(plans: readonly DayPlan[], staff: readonly Staff[]): string {
  const dates = [...new Set(plans.map((p) => p.date))].sort();
  const rows = [["tanggal", ...staff.map((s) => s.name)].join("\t")];
  for (const d of dates) {
    const cells = staff.map((s) =>
      plans.filter((p) => p.date === d && p.assigned.includes(s.name)).map((p) => p.site).join("+"),
    );
    rows.push([d, ...cells].join("\t"));
  }
  return rows.join("\n");
}
