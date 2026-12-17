import { ORDER_ITEMS, addDays, roomTypeOf, type IsoDate, type OrderItem, type RoomValues, type Site } from "@osaka/linen";

export const MAX_BUFFER_PCT = 1000;
export const MAX_MULTIPLIER = 10;

type Get = (key: string) => string;

export const isSite = (s: string): s is Site => s === "kuromon" || s === "shinsaibashi";

/** YYYY-MM-DD that exists on the calendar (rejects 2026-02-30, which Date would roll over). */
export function isRealIsoDate(s: string): s is IsoDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  try {
    return addDays(s, 0) === s;
  } catch {
    return false; // Invalid Date (month 13 etc.)
  }
}

export const ALL_ITEMS: readonly OrderItem[] = Object.values(ORDER_ITEMS).flatMap((specs) => specs.map((s) => s.item));

function optNumber(raw: string, label: string, min: number, max: number, integer: boolean): number | undefined {
  if (raw.trim() === "") return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
    throw new Error(`${label} tidak valid: ${raw}`);
  }
  return n;
}

export interface OverrideInput {
  site: Site;
  date: IsoDate;
  room: string;
  guests?: number;
  nights?: number;
  /** Only ever false: "not cleaned". Unchecked = follow sync. */
  cleaned?: false;
}

/** Validate a manual override form. Throws a user-facing Error. */
export function parseOverrideInput(get: Get): OverrideInput {
  const site = get("site");
  if (!isSite(site)) throw new Error(`Lokasi tidak dikenal: ${site}`);
  const date = get("date");
  if (!isRealIsoDate(date)) throw new Error("Tanggal tidak valid.");
  const room = get("room").trim();
  roomTypeOf(site, room); // unknown room -> throws
  const out: OverrideInput = { site, date, room };
  const guests = optNumber(get("guests"), "計人数", 0, 99, true);
  const nights = optNumber(get("nights"), "泊数", 1, 99, true);
  if (guests !== undefined) out.guests = guests;
  if (nights !== undefined) out.nights = nights;
  if (get("cleanedOff") === "on") out.cleaned = false;
  if (out.guests === undefined && out.nights === undefined && out.cleaned === undefined) {
    throw new Error("Isi minimal satu: 計人数, 泊数, atau batal bersihkan.");
  }
  return out;
}

/** Scope of one buffer form: a vendor's items, or "umum" (multiplier shared by the whole site). */
export const BUFFER_SHARED = "umum";

export interface BufferInput {
  site: Site;
  scope: string;
  /** Only this scope's items (vendor scope). Empty/0 omitted. */
  pct: Partial<Record<OrderItem, number>>;
  /** Only set for scope "umum". */
  longWindowMultiplier?: number;
}

/** Validate one buffer form (fields `vendor`, `pct.<item>` of that vendor, or `multiplier` for "umum"). */
export function parseBufferInput(get: Get): BufferInput {
  const site = get("site");
  if (!isSite(site)) throw new Error(`Lokasi tidak dikenal: ${site}`);
  const scope = get("vendor");
  if (scope === BUFFER_SHARED) {
    return { site, scope, pct: {}, longWindowMultiplier: optNumber(get("multiplier"), "Pengali", 1, MAX_MULTIPLIER, false) ?? 1 };
  }
  if (!Object.hasOwn(ORDER_ITEMS, scope)) throw new Error(`Vendor tidak dikenal: ${scope}`);
  const pct: Partial<Record<OrderItem, number>> = {};
  for (const { item } of ORDER_ITEMS[scope]) {
    const n = optNumber(get(`pct.${item}`), `Buffer ${item}`, 0, MAX_BUFFER_PCT, false);
    if (n) pct[item] = n;
  }
  return { site, scope, pct };
}

export interface BufferRow {
  pct: Record<string, number>;
  longWindowMultiplier: number;
}

/** Apply one scoped form to the stored row: other vendors' items and the multiplier stay untouched. */
export function mergeBuffer(stored: BufferRow | undefined, input: BufferInput): BufferRow {
  const pct = { ...(stored?.pct ?? {}) };
  if (input.scope !== BUFFER_SHARED) {
    for (const { item } of ORDER_ITEMS[input.scope]) delete pct[item];
    Object.assign(pct, input.pct);
  }
  return { pct, longWindowMultiplier: input.longWindowMultiplier ?? stored?.longWindowMultiplier ?? 1 };
}

/** Keep only the items this vendor orders (buffer rows hold every vendor's items; vendorOrder rejects foreign keys). */
export function bufferForVendor(
  vendor: string,
  pct: Readonly<Record<string, number>> | undefined,
): Partial<Record<OrderItem, number>> {
  const mine = new Set<string>(ORDER_ITEMS[vendor].map((s) => s.item));
  return Object.fromEntries(Object.entries(pct ?? {}).filter(([k]) => mine.has(k)));
}

export type { RoomValues };

/** Row id from a delete form. Missing/garbage must fail loudly, not silently delete nothing. */
export function parseRowId(raw: string): number {
  const n = Number(raw);
  if (raw.trim() === "" || !Number.isInteger(n) || n < 1) throw new Error("id tidak valid.");
  return n;
}

/** Active tab from the page URL the action was submitted from (SiteTabs keeps ?tab= in the address bar). */
export function tabFromReferer(referer: string | null, allowed: readonly string[]): string | undefined {
  if (!referer) return undefined;
  try {
    const tab = new URL(referer).searchParams.get("tab");
    return tab && allowed.includes(tab) ? tab : undefined;
  } catch {
    return undefined;
  }
}

/** Typed-but-unsaved form values (stock.*, bag.*) mirrored into the page URL; carried through the redirect. */
export function keepInputParams(referer: string | null): Record<string, string> {
  if (!referer) return {};
  try {
    return Object.fromEntries([...new URL(referer).searchParams].filter(([k]) => /^(stock|bag)\./.test(k)));
  } catch {
    return {};
  }
}

/** Validate site+date for the manual-entry / holiday forms. Throws a user-facing Error. */
export function parseSiteDate(site: string, date: string): { site: Site; date: IsoDate } {
  if (!isSite(site)) throw new Error(`Lokasi tidak dikenal: ${site}`);
  if (!isRealIsoDate(date)) throw new Error("Tanggal tidak valid.");
  return { site, date };
}

export function parseHolidayInput(vendor: string, date: string, vendors: readonly string[]): { vendor: string; date: IsoDate } {
  if (!vendors.includes(vendor)) throw new Error(`Vendor tidak dikenal: ${vendor}`);
  if (!isRealIsoDate(date)) throw new Error("Tanggal libur tidak valid.");
  return { vendor, date };
}

/** Pesan sukses sync; peringatan scraper (detail kamar tak terbaca) ditempel supaya tidak diam-diam hilang. */
export function syncMessage(days: number, sites: number, warnings: readonly string[]): string {
  const base = `Sync selesai (${days} hari, ${sites} lokasi).`;
  return warnings.length ? `${base} Peringatan: ${warnings.join("; ")}` : base;
}
