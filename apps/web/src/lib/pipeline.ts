import {
  ICROSS,
  HIKARI,
  applyOverrides,
  checkRoom,
  diffSync,
  formTsv,
  needWindow,
  orderForm,
  roomTypeOf,
  roomUsage,
  rowKey,
  vendorOrder,
  type FormRow,
  type IsoDate,
  type NeedWindow,
  type EffectiveRow,
  type OrderItem,
  type OrderLine,
  type Override,
  type RoomUsage,
  type Site,
  type SyncDiff,
  type SyncRow,
  type VendorSchedule,
} from "@osaka/linen";

import { bufferForVendor } from "./inputs";

export const SITES: readonly Site[] = ["kuromon", "shinsaibashi"];
export const VENDORS: readonly VendorSchedule[] = [ICROSS, HIKARI];

/** Manual entry for a booking that minpakuIN lists without a room number. */
export interface ManualEntry {
  site: Site;
  date: IsoDate;
  room: string;
  /** Raw type, cross-checked with the room table when given. */
  type?: string | null;
  guests?: number | null;
  nights?: number | null;
}

export interface MergeResult {
  rows: SyncRow[];
  /** Manual entries whose room already exists in the sync: the sync row wins. */
  conflicts: ManualEntry[];
}

/** Add manual entries (unassigned bookings) to the sync rows. Invalid room/type throws. */
export function mergeUnassigned(rows: readonly SyncRow[], manual: readonly ManualEntry[]): MergeResult {
  const taken = new Set(rows.map(rowKey));
  const out = [...rows];
  const conflicts: ManualEntry[] = [];
  for (const m of manual) {
    const room = m.room.trim();
    if (m.type) checkRoom(m.site, room, m.type);
    const key = rowKey({ site: m.site, date: m.date, room });
    if (taken.has(key)) {
      conflicts.push(m);
      continue;
    }
    taken.add(key);
    const row: SyncRow = { site: m.site, date: m.date, room };
    if (m.guests != null) row.guests = m.guests;
    if (m.nights != null) row.nights = m.nights;
    out.push(row);
  }
  return { rows: out, conflicts };
}

export interface Snapshot {
  site: string;
  date: IsoDate;
  rows: SyncRow[];
  syncedAt: Date;
}

export interface LatestSync {
  /** Latest rows per date. */
  byDate: Record<IsoDate, SyncRow[]>;
  syncedAt: Date | null;
  /** Latest snapshot vs the one before it, only for dates that have a previous snapshot. */
  diff: SyncDiff;
}

/** Latest snapshot per date for one site + diff against the previous snapshot of the same date. */
export function latestSync(snapshots: readonly Snapshot[], site: Site): LatestSync {
  const perDate = new Map<IsoDate, Snapshot[]>();
  for (const s of snapshots) {
    if (s.site !== site) continue;
    perDate.set(s.date, [...(perDate.get(s.date) ?? []), s]);
  }
  const byDate: Record<IsoDate, SyncRow[]> = {};
  const diff: SyncDiff = { added: [], removed: [], changed: [] };
  let syncedAt: Date | null = null;
  for (const [date, list] of perDate) {
    const sorted = [...list].sort((a, b) => a.syncedAt.getTime() - b.syncedAt.getTime());
    const last = sorted[sorted.length - 1];
    byDate[date] = last.rows;
    if (!syncedAt || last.syncedAt > syncedAt) syncedAt = last.syncedAt;
    if (sorted.length > 1) {
      const d = diffSync(sorted[sorted.length - 2].rows, last.rows);
      diff.added.push(...d.added);
      diff.removed.push(...d.removed);
      diff.changed.push(...d.changed);
    }
  }
  return { byDate, syncedAt, diff };
}

export interface Plan {
  windows: Record<string, NeedWindow>;
  /** Union of all dates any vendor window needs, sorted. */
  dates: IsoDate[];
}

/** Need windows for every vendor + the dates the sync has to cover. */
export function planOrder(orderDate: IsoDate, holidays: Readonly<Record<string, readonly IsoDate[]>> = {}): Plan {
  const windows: Record<string, NeedWindow> = {};
  const dates = new Set<IsoDate>();
  for (const v of VENDORS) {
    const w = needWindow({ vendor: v, orderDate, holidays: holidays[v.name] ?? [] });
    windows[v.name] = w;
    for (const d of [...w.stockDays, ...w.orderDays]) dates.add(d);
  }
  return { windows, dates: [...dates].sort() };
}

export interface OrderInputs {
  site: Site;
  vendor: VendorSchedule;
  window: NeedWindow;
  /** Effective sync rows (after manual merge) per date. */
  byDate: Readonly<Record<IsoDate, readonly SyncRow[]>>;
  overrides?: readonly Override[];
  stock?: Partial<Record<OrderItem, number>>;
  bufferPct?: Partial<Record<OrderItem, number>>;
  longWindowMultiplier?: number;
  bags?: number;
}

export type OrderResult =
  | { ok: true; lines: OrderLine[]; form: FormRow[]; tsv: string; usedCapacity: number }
  | { ok: false; missing: IsoDate[] };

/** Rows → overrides → room usage per date → vendor order → copy-ready form. Missing dates → ok:false. */
export function buildOrder(i: OrderInputs): OrderResult {
  const needed = [...i.window.stockDays, ...i.window.orderDays];
  const missing = needed.filter((d) => !Object.hasOwn(i.byDate, d));
  if (missing.length) return { ok: false, missing };
  const usage: Record<IsoDate, RoomUsage[]> = {};
  let usedCapacity = 0;
  for (const d of needed) {
    const eff = applyOverrides(i.byDate[d], (i.overrides ?? []).filter((o) => o.date === d && o.site === i.site));
    usage[d] = eff
      .filter((r) => r.cleaned)
      .map((r) => roomUsage({ site: i.site, beds: roomTypeOf(i.site, r.room), guests: r.guests, nights: r.nights }));
    usedCapacity += usage[d].filter((u) => u.usedCapacity).length;
  }
  const lines = vendorOrder({
    vendor: i.vendor,
    window: i.window,
    usage,
    stock: i.stock,
    bufferPct: bufferForVendor(i.vendor.name, i.bufferPct),
    longWindowMultiplier: i.longWindowMultiplier,
  });
  const form = orderForm(i.vendor.name, lines, i.bags ?? 0);
  return { ok: true, lines, form, tsv: formTsv(form), usedCapacity };
}

/** Effective rows that carry an override (diff vs sync, stale flag), per date, for one site. */
export function overrideView(
  site: Site,
  byDate: Readonly<Record<IsoDate, readonly SyncRow[]>>,
  overrides: readonly Override[],
): EffectiveRow[] {
  const dates = new Set(overrides.filter((o) => o.site === site).map((o) => o.date));
  return [...dates]
    .sort()
    .flatMap((d) =>
      applyOverrides(byDate[d] ?? [], overrides.filter((o) => o.site === site && o.date === d)).filter((r) => r.override),
    );
}
