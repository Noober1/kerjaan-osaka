import { addDays, type IsoDate } from "./calendar";
import { type Site, roomTypeOf } from "./roomType";

/** Nilai per kamar per hari yang bisa ditimpa manual. Tipe kamar tidak bisa (selalu dari nomor kamar). */
export interface RoomValues {
  /** 計人数. Kosong atau 0 → roomUsage pakai kapasitas ranjang. */
  guests?: number;
  /** 泊数. */
  nights?: number;
}

/** Satu baris 清掃リスト hasil sync minpakuIN: satu lokasi, satu tanggal, satu kamar. */
export interface SyncRow extends RoomValues {
  site: Site;
  date: IsoDate;
  /** Nomor kamar, contoh "801". */
  room: string;
}

/** Koreksi manual per lokasi + tanggal + kamar. Field tidak ditulis = pakai nilai sync. */
export interface Override extends SyncRow {
  /** false = kamar batal dibersihkan hari itu (tidak dihitung). Default true. */
  cleaned?: boolean;
  /** Nilai sync saat override dibuat (SPEC: simpan nilai asli). null = kamar tidak ada di sync (tambahan manual). */
  original: RoomValues | null;
}

export type OverrideField = "guests" | "nights" | "cleaned";

/** Baris efektif (sync ditimpa override) + bahan tampilan diff. */
export interface EffectiveRow extends SyncRow {
  cleaned: boolean;
  /** Nilai sync sekarang. null = kamar tidak ada di sync. */
  sync: RoomValues | null;
  override: Override | null;
  /** Field yang beda dari sync sekarang. Kosong kalau sync null. */
  changed: OverrideField[];
  /** true = sync sekarang beda dari `original` override (sync berubah setelah dikoreksi). Cek ulang. */
  stale: boolean;
}

export interface SyncChange {
  before: SyncRow;
  after: SyncRow;
}

/** Selisih sync baru terhadap sync sebelumnya. */
export interface SyncDiff {
  added: SyncRow[];
  removed: SyncRow[];
  changed: SyncChange[];
}

const FIELDS: readonly OverrideField[] = ["guests", "nights", "cleaned"];
const VALUE_KEYS: readonly string[] = ["guests", "nights"];
const SYNC_KEYS: readonly string[] = ["site", "date", "room", ...VALUE_KEYS];
const OVERRIDE_KEYS: readonly string[] = [...SYNC_KEYS, "cleaned", "original"];

/** Key unik lokasi + tanggal + kamar, contoh "kuromon|2026-12-14|801". Lokasi, tanggal, kamar divalidasi. */
export function rowKey(r: Pick<SyncRow, "site" | "date" | "room">): string {
  roomTypeOf(r.site, r.room); // lokasi / nomor kamar tidak dikenal → error
  addDays(r.date, 0); // tanggal tidak valid → error
  return `${r.site}|${r.date}|${r.room.trim()}`;
}

function checkKeys(o: object, allowed: readonly string[], label: string): void {
  for (const k of Object.keys(o)) {
    if (!allowed.includes(k)) throw new Error(`${label}: field ${k} tidak dikenal`);
  }
}

function pick(r: RoomValues): RoomValues {
  const v: RoomValues = {};
  if (r.guests !== undefined) v.guests = r.guests;
  if (r.nights !== undefined) v.nights = r.nights;
  return v;
}

function checkValues(v: RoomValues, label: string): RoomValues {
  if (v.guests !== undefined && (!Number.isInteger(v.guests) || v.guests < 0)) {
    throw new Error(`${label}: 計人数 tidak valid: ${v.guests}`);
  }
  if (v.nights !== undefined && (!Number.isInteger(v.nights) || v.nights < 1)) {
    throw new Error(`${label}: 泊数 tidak valid: ${v.nights}`);
  }
  return pick(v);
}

// 計人数 kosong dan 0 sama di roomUsage (pakai kapasitas)
function sameValues(a: RoomValues | null, b: RoomValues | null): boolean {
  if (a === null || b === null) return a === b;
  return (a.guests ?? 0) === (b.guests ?? 0) && a.nights === b.nights;
}

function checkSync(r: SyncRow): SyncRow {
  const label = `Baris sync ${rowKey(r)}`;
  checkKeys(r, SYNC_KEYS, label);
  return { site: r.site, date: r.date, room: r.room.trim(), ...checkValues(r, label) };
}

function checkOverride(o: Override): Override {
  const label = `Override ${rowKey(o)}`;
  checkKeys(o, OVERRIDE_KEYS, label);
  for (const k of FIELDS) {
    if (Object.hasOwn(o, k) && o[k] === undefined) {
      throw new Error(`${label}: ${k} undefined; hapus field-nya untuk pakai nilai sync`);
    }
  }
  if (o.cleaned !== undefined && typeof o.cleaned !== "boolean") {
    throw new Error(`${label}: cleaned harus boolean: ${o.cleaned}`);
  }
  if (o.original === undefined || typeof o.original !== "object") {
    throw new Error(`${label}: original wajib (null kalau kamar tidak ada di sync)`);
  }
  if (o.original !== null) checkKeys(o.original, VALUE_KEYS, `${label} original`);
  const out: Override = {
    site: o.site,
    date: o.date,
    room: o.room.trim(),
    ...checkValues(o, label),
    original: o.original && checkValues(o.original, `${label} original`),
  };
  if (o.cleaned !== undefined) out.cleaned = o.cleaned;
  if (out.guests === undefined && out.nights === undefined && out.cleaned === undefined) {
    throw new Error(`${label}: tidak ada nilai yang ditimpa`);
  }
  return out;
}

function indexBy<T extends SyncRow>(rows: readonly T[], label: string): Map<string, T> {
  const m = new Map<string, T>();
  for (const r of rows) {
    const k = rowKey(r);
    if (m.has(k)) throw new Error(`${label} dobel: ${k}`);
    m.set(k, r);
  }
  return m;
}

function byKey(a: SyncRow, b: SyncRow): number {
  return a.site.localeCompare(b.site) || a.date.localeCompare(b.date) || Number(a.room) - Number(b.room);
}

/** Buat override dan simpan nilai sync sekarang sebagai `original`. Input tidak diubah. */
export function createOverride(sync: readonly SyncRow[], patch: Omit<Override, "original">): Override {
  const cur = indexBy(sync.map(checkSync), "Baris sync").get(rowKey(patch));
  return checkOverride({ ...patch, original: cur ? pick(cur) : null });
}

/**
 * Sync ditimpa override per lokasi + tanggal + kamar. Urut lokasi, tanggal, nomor kamar.
 * Kamar tambahan (tidak ada di sync) ikut. Override yang kamarnya hilang dari sync tetap dipakai
 * (field kosong diisi dari `original`) dan ditandai stale. cleaned false tetap dikembalikan; caller yang memfilter.
 */
export function applyOverrides(sync: readonly SyncRow[], overrides: readonly Override[]): EffectiveRow[] {
  const s = indexBy(sync.map(checkSync), "Baris sync");
  const o = indexBy(overrides.map(checkOverride), "Override");
  const rows: EffectiveRow[] = [];
  for (const key of new Set([...s.keys(), ...o.keys()])) {
    const sr = s.get(key);
    const ov = o.get(key) ?? null;
    const src: SyncRow = sr ?? (ov as Override);
    const syncVals = sr ? pick(sr) : null;
    const base: RoomValues = syncVals ?? ov?.original ?? {};
    const guests = ov?.guests ?? base.guests;
    const nights = ov?.nights ?? base.nights;
    const cleaned = ov?.cleaned ?? true;
    const changed: OverrideField[] = [];
    if (syncVals) {
      if ((guests ?? 0) !== (syncVals.guests ?? 0)) changed.push("guests");
      if (nights !== syncVals.nights) changed.push("nights");
      if (!cleaned) changed.push("cleaned");
    }
    rows.push({
      site: src.site,
      date: src.date,
      room: src.room,
      ...pick({ guests, nights }),
      cleaned,
      sync: syncVals,
      override: ov,
      changed,
      stale: ov !== null && !sameValues(ov.original, syncVals),
    });
  }
  return rows.sort(byKey);
}

/** Selisih sync baru terhadap sync sebelumnya (SPEC: tampilkan selisih sebelum memesan). */
export function diffSync(prev: readonly SyncRow[], next: readonly SyncRow[]): SyncDiff {
  const a = indexBy(prev.map(checkSync), "Baris sync lama");
  const b = indexBy(next.map(checkSync), "Baris sync baru");
  const added = [...b].filter(([k]) => !a.has(k)).map(([, r]) => r).sort(byKey);
  const removed = [...a].filter(([k]) => !b.has(k)).map(([, r]) => r).sort(byKey);
  const changed = [...b]
    .flatMap(([k, after]) => {
      const before = a.get(k);
      return before && !sameValues(pick(before), pick(after)) ? [{ before, after }] : [];
    })
    .sort((x, y) => byKey(x.after, y.after));
  return { added, removed, changed };
}
