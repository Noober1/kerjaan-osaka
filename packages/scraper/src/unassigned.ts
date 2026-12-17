import type { IsoDate } from "@osaka/linen";

export interface UnassignedSummary {
  /** Booking 未定 di hari pesanan: benar-benar mengurangi jumlah pesan. */
  shortfall: number;
  /** Booking 未定 di hari stok: tidak mengubah pesanan (stok kosong dianggap pas menutup), hanya info. */
  stockDaysCount: number;
  stockNote: string | null;
}

/** counts: jumlah booking 未定 per hari. Hanya orderDays dihitung sebagai kekurangan. */
export function summarizeUnassigned(
  counts: Readonly<Record<IsoDate, number>>,
  window: { stockDays: readonly IsoDate[]; orderDays: readonly IsoDate[] },
): UnassignedSummary {
  const sum = (days: readonly IsoDate[]) => days.reduce((n, d) => n + (counts[d] ?? 0), 0);
  const shortfall = sum(window.orderDays);
  const stockDaysCount = sum(window.stockDays);
  const stockNote = stockDaysCount > 0
    ? `INFO: ${stockDaysCount} booking belum dapat kamar (未定) jatuh di hari stok. Stok kosong dianggap pas menutup hari stok sehingga kamar ini tidak terhitung; isi stok asli agar pesanan akurat.`
    : null;
  return { shortfall, stockDaysCount, stockNote };
}
