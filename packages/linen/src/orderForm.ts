import { ORDER_ITEMS, type OrderLine } from "./order";

/** Kantong per vendor (key = VendorSchedule.name). Input manual; baris terakhir form. */
export const BAG_NAMES: Record<string, string> = { ICROSS: "回収袋", Hikari: "リネン袋" };

export interface FormRow {
  /** Nama baris di sheet Excel vendor. */
  excelName: string;
  /** Jumlah pesan. */
  qty: number;
}

/**
 * Form order satu vendor, satu lokasi: baris urut sheet Excel + baris kantong (input manual).
 * Kantong tidak dibulatkan (jumlah dinamis); tidak diisi → 0.
 */
export function orderForm(vendorName: string, lines: readonly OrderLine[], bags = 0): FormRow[] {
  if (!Object.hasOwn(ORDER_ITEMS, vendorName)) throw new Error(`Vendor tidak dikenal: ${vendorName}`);
  const specs = ORDER_ITEMS[vendorName];
  if (lines.map((l) => l.item).join() !== specs.map((s) => s.item).join()) {
    throw new Error(`Baris order tidak cocok dengan barang ${vendorName}`);
  }
  const bag = BAG_NAMES[vendorName];
  if (!Number.isInteger(bags) || bags < 0) throw new Error(`Jumlah ${bag} tidak valid: ${bags}`);
  return [
    ...specs.map((s, i) => ({ excelName: s.excelName, qty: lines[i].order })),
    { excelName: bag, qty: bags },
  ];
}

/** Satu angka per baris, siap paste ke sel jumlah item pertama di sheet. */
export function formTsv(rows: readonly FormRow[]): string {
  return rows.map((r) => r.qty).join("\n");
}
