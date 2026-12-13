import type { IsoDate, NeedWindow, VendorSchedule } from "./calendar";
import type { RoomUsage } from "./roomUsage";

/** Item yang dihitung otomatis (= field angka RoomUsage). 回収袋/リネン袋 input manual, bukan di sini. */
export type OrderItem =
  | "bathTowel"
  | "faceTowel"
  | "bathMat"
  | "sheetSingle"
  | "sheetDouble"
  | "duvetSemiDouble"
  | "duvetDouble"
  | "pillowCase"
  | "nukiageTowel";

export interface OrderItemSpec {
  item: OrderItem;
  /** Nama baris di sheet Excel vendor. */
  excelName: string;
  /** Satuan kemasan (結束数 / ロット). */
  pack: number;
}

/** Barang per vendor (key = VendorSchedule.name), urut seperti baris sheet Excel. Kemasan dari SPEC. */
export const ORDER_ITEMS: Record<string, readonly OrderItemSpec[]> = {
  ICROSS: [
    { item: "bathTowel", excelName: "今治バスタオル", pack: 10 },
    { item: "faceTowel", excelName: "今治フェイスタオル", pack: 20 },
    { item: "bathMat", excelName: "イクロスバスマット", pack: 30 },
  ],
  Hikari: [
    { item: "sheetSingle", excelName: "シーツ シングル", pack: 10 },
    { item: "sheetDouble", excelName: "シーツ ダブル", pack: 10 },
    { item: "duvetSemiDouble", excelName: "デュベ セミダブル", pack: 5 },
    { item: "duvetDouble", excelName: "デュベ ダブル", pack: 5 },
    { item: "pillowCase", excelName: "ピローケース", pack: 20 },
    { item: "nukiageTowel", excelName: "抜き上げタオル", pack: 20 },
  ],
};

/** Jendela panjang: stockDays >= 3 (contoh SPEC: ICROSS pesan Jumat, stok Sabtu-Senin). */
export const LONG_WINDOW_DAYS = 3;

const EPS = 1e-9;

export interface OrderInput {
  vendor: VendorSchedule;
  /** Hasil needWindow untuk vendor yang sama. */
  window: NeedWindow;
  /**
   * Satu lokasi. Pemakaian per tanggal (hasil roomUsage per baris 清掃リスト).
   * Semua tanggal jendela wajib ada; [] = tidak ada pembersihan. Tanggal lain diabaikan.
   */
  usage: Readonly<Record<IsoDate, readonly RoomUsage[]>>;
  /** Stok hitungan user per item. Kosong → dianggap pas menutup stockDays. */
  stock?: Partial<Record<OrderItem, number>>;
  /** Buffer persen per item (setelan lokasi). Default 0. */
  bufferPct?: Partial<Record<OrderItem, number>>;
  /** Pengali persen buffer kalau jendela panjang. Default 1. */
  longWindowMultiplier?: number;
}

export interface OrderLine {
  item: OrderItem;
  /** Kebutuhan yang harus ditutup stok yang ada (stockDays), tanpa buffer. */
  stockNeed: number;
  /** Kebutuhan yang harus ditutup pesanan (orderDays), tanpa buffer. */
  orderNeed: number;
  totalNeed: number;
  /** Jumlah pesan: total + buffer - stok, minimal 0, dibulatkan ke atas per kemasan. */
  order: number;
}

/** Bulatkan ke atas ke kelipatan kemasan. <= 0 → 0. */
export function packCeil(qty: number, pack: number): number {
  // EPS: 100 × 1.1 = 110.00000000000001 tidak boleh jadi kemasan tambahan; max(0) buang -0
  return Math.max(0, Math.ceil(qty / pack - EPS)) * pack;
}

function checkKeys(rec: object, items: readonly OrderItem[], label: string, vendor: string): void {
  for (const k of Object.keys(rec)) {
    if (!items.includes(k as OrderItem)) throw new Error(`${label}: ${k} bukan barang ${vendor}`);
  }
}

function sumOver(usage: OrderInput["usage"], days: readonly IsoDate[], item: OrderItem): number {
  let n = 0;
  for (const d of days) {
    if (!Object.hasOwn(usage, d)) throw new Error(`Data pemakaian tanggal ${d} tidak ada`);
    for (const u of usage[d]) n += u[item];
  }
  return n;
}

/** Order satu vendor untuk satu lokasi: tiga angka mentah + jumlah pesan per item. */
export function vendorOrder(input: OrderInput): OrderLine[] {
  const { vendor, window: w, usage, stock = {}, bufferPct = {}, longWindowMultiplier = 1 } = input;
  if (!Object.hasOwn(ORDER_ITEMS, vendor.name)) throw new Error(`Vendor tidak dikenal: ${vendor.name}`);
  const specs = ORDER_ITEMS[vendor.name];
  const items = specs.map((s) => s.item);
  checkKeys(stock, items, "Stok", vendor.name);
  checkKeys(bufferPct, items, "Buffer", vendor.name);
  if (!Number.isFinite(longWindowMultiplier) || longWindowMultiplier < 1) {
    throw new Error(`Pengali jendela panjang tidak valid: ${longWindowMultiplier}`);
  }
  const m = w.stockDays.length >= LONG_WINDOW_DAYS ? longWindowMultiplier : 1;

  return specs.map(({ item, pack }) => {
    const stockNeed = sumOver(usage, w.stockDays, item);
    const orderNeed = sumOver(usage, w.orderDays, item);
    const totalNeed = stockNeed + orderNeed;
    const pct = bufferPct[item] ?? 0;
    if (!Number.isFinite(pct) || pct < 0) throw new Error(`Buffer ${item} tidak valid: ${pct}`);
    const have = stock[item] ?? stockNeed; // stok tidak diisi → anggap pas menutup stockDays
    if (!Number.isInteger(have) || have < 0) throw new Error(`Stok ${item} tidak valid: ${have}`);
    const order = packCeil((totalNeed * (100 + pct * m)) / 100 - have, pack);
    return { item, stockNeed, orderNeed, totalNeed, order };
  });
}
