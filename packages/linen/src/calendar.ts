/** Tanggal kalender "YYYY-MM-DD" (tanpa jam, tanpa zona waktu). */
export type IsoDate = string;

export interface VendorSchedule {
  name: string;
  /** Hari 納品: 0 = Minggu ... 6 = Sabtu (sama dengan Date.getUTCDay). */
  deliveryWeekdays: readonly number[];
  /** Minimal hari kalender dari 発注 sampai 納品. */
  leadDays: number;
  /** morning: barang terpakai di hari 納品. evening: baru terpakai besoknya. */
  arrival: "morning" | "evening";
}

export const HIKARI: VendorSchedule = {
  name: "Hikari",
  deliveryWeekdays: [0, 2, 4],
  leadDays: 2,
  arrival: "morning",
};

export const ICROSS: VendorSchedule = {
  name: "ICROSS",
  deliveryWeekdays: [1, 2, 3, 4, 5],
  leadDays: 2,
  arrival: "evening",
};

export interface NeedWindowInput {
  vendor: VendorSchedule;
  /** Hari 発注 (D). Tidak dihitung dalam jendela. */
  orderDate: IsoDate;
  /** Hari libur vendor, diinput manual. Hanya memblokir 納品, tetap dihitung sebagai hari pemakaian. */
  holidays?: readonly IsoDate[];
  /** Override 納品 (T). Default: 納品 paling cepat. */
  delivery?: IsoDate;
  /** Override 納品 berikutnya (T2). Default: hari 納品 berikutnya setelah T. */
  nextDelivery?: IsoDate;
}

export interface NeedWindow {
  orderDate: IsoDate;
  delivery: IsoDate;
  nextDelivery: IsoDate;
  /** Hari yang harus ditutup stok yang ada. */
  stockDays: IsoDate[];
  /** Hari yang harus ditutup pesanan. Total = stockDays + orderDays. */
  orderDays: IsoDate[];
}

const DAY_MS = 86_400_000;
const MAX_SEARCH_DAYS = 60;

function toMs(d: IsoDate): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  const ms = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== d) {
    throw new Error(`Tanggal tidak valid: ${d}`);
  }
  return ms;
}

export function addDays(d: IsoDate, n: number): IsoDate {
  return new Date(toMs(d) + n * DAY_MS).toISOString().slice(0, 10);
}

function range(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function isDeliveryDay(v: VendorSchedule, d: IsoDate, holidays: readonly IsoDate[] = []): boolean {
  return v.deliveryWeekdays.includes(new Date(toMs(d)).getUTCDay()) && !holidays.includes(d);
}

function firstDeliveryFrom(v: VendorSchedule, from: IsoDate, holidays: readonly IsoDate[]): IsoDate {
  let d = from;
  for (let i = 0; i < MAX_SEARCH_DAYS; i++, d = addDays(d, 1)) {
    if (isDeliveryDay(v, d, holidays)) return d;
  }
  throw new Error(`${v.name}: tidak ada hari 納品 dalam ${MAX_SEARCH_DAYS} hari sejak ${from}`);
}

/** 納品 paling cepat untuk 発注 di orderDate: hari 納品 pertama >= orderDate + leadDays, lewati hari libur. */
export function earliestDelivery(v: VendorSchedule, orderDate: IsoDate, holidays: readonly IsoDate[] = []): IsoDate {
  return firstDeliveryFrom(v, addDays(orderDate, v.leadDays), holidays);
}

export function needWindow(input: NeedWindowInput): NeedWindow {
  const { vendor: v, orderDate, holidays = [], delivery, nextDelivery } = input;
  holidays.forEach(toMs); // input manual: format salah harus error, bukan diam-diam diabaikan
  const earliest = earliestDelivery(v, orderDate, holidays);
  const t = delivery ?? earliest;
  if (t < earliest || !isDeliveryDay(v, t, holidays)) {
    throw new Error(`${v.name}: 納品 ${t} tidak valid (paling cepat ${earliest})`);
  }
  const t2 = nextDelivery ?? firstDeliveryFrom(v, addDays(t, 1), holidays);
  if (t2 <= t || !isDeliveryDay(v, t2, holidays)) {
    throw new Error(`${v.name}: 納品 berikutnya ${t2} harus hari 納品 setelah ${t}`);
  }
  // morning: barang terpakai di hari 納品; evening: baru terpakai besoknya
  const shift = v.arrival === "morning" ? 1 : 0;
  return {
    orderDate,
    delivery: t,
    nextDelivery: t2,
    stockDays: range(addDays(orderDate, 1), addDays(t, -shift)),
    orderDays: range(addDays(t, 1 - shift), addDays(t2, -shift)),
  };
}
