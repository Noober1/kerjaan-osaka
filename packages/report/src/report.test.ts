import { describe, expect, test } from "bun:test";
import type { RoomDay } from "@osaka/scraper";
import { dailyReport, formatDaily, formatMonthly, monthDays, monthlyReport } from "./index";
import type { OrderRecord } from "./index";

const row = (kamar: string | null, tipe: string | null, statusBersih = "清掃待ち"): RoomDay => ({
  kamar, tipe, statusKamar: "CO予定", statusBersih, malamKe: 1, malamTotal: 1, dewasa: 2, anak: 0, jamCO: "10:00", jamCI: null, reportId: 1,
});
const rows = [row("501", "A", "清掃済"), row("502", "A"), row("503", "B", "清掃済"), row("502", "A"), row(null, null)];

describe("dailyReport", () => {
  test("hanya 清掃済 selesai; unassigned dan duplikat dipisah dari total", () => {
    const r = dailyReport("kuromon", "2026-12-15", rows, "2026-12-16");
    expect(r).toMatchObject({ state: "past", rooms: 3, done: 2, pending: 1, unassigned: 1, duplicates: ["502"], byType: { A: 2, B: 1 } });
  });
  test("tanggal belum lewat = terjadwal, tidak ada yang selesai", () => {
    const r = dailyReport("kuromon", "2026-12-20", rows, "2026-12-16");
    expect(r).toMatchObject({ state: "scheduled", done: 0, pending: 3 });
  });
  test("hari ini dihitung lewat, bukan terjadwal", () => {
    expect(dailyReport("kuromon", "2026-12-16", rows, "2026-12-16").state).toBe("past");
  });
  test("tanpa data ≠ nol", () => {
    const r = dailyReport("kuromon", "2026-12-15", undefined, "2026-12-16");
    expect(r.state).toBe("no-data");
    expect(formatDaily(r)).toContain("tidak ada data");
    expect(dailyReport("kuromon", "2026-12-15", [], "2026-12-16").state).toBe("past");
  });
  test("kamar duplikat: baris pertama menang", () => {
    const r = dailyReport("kuromon", "2026-12-15", [row("502", "A", "清掃済"), row("502", "B")], "2026-12-16");
    expect(r).toMatchObject({ rooms: 1, done: 1, byType: { A: 1 }, duplicates: ["502"] });
  });
  test("tipe null dihitung (unassigned)", () => {
    expect(dailyReport("kuromon", "2026-12-15", [row("501", null)], "2026-12-16").byType).toEqual({ "(unassigned)": 1 });
  });
  test("format memuat catatan dan sumber", () => {
    const t = formatDaily(dailyReport("kuromon", "2026-12-15", rows, "2026-12-16", { version: "ver12-13", syncedAt: "16:15" }));
    expect(t).toContain("catatan: duplikat\t502");
    expect(t).toContain("catatan: tanpa nomor kamar\t1");
    expect(t).toContain("total termasuk tanpa nomor\t4");
    expect(t).toContain("sumber\tver12-13 16:15");
  });
});

describe("monthlyReport", () => {
  test("monthDays", () => {
    expect(monthDays(2026, 2).length).toBe(28);
    expect(monthDays(2026, 12).at(-1)).toBe("2026-12-31");
  });
  test("monthDays: Februari kabisat, bulan tidak valid ditolak", () => {
    expect(monthDays(2028, 2).length).toBe(29);
    expect(monthDays(2028, 12)).toHaveLength(31);
    for (const m of [0, 13, 1.5]) expect(() => monthDays(2026, m)).toThrow();
  });
  test("hitungan di luar bulan diabaikan", () => {
    const r = monthlyReport("kuromon", 2026, 12, [{ tanggal: "2026-11-30", jumlahKamar: 50 }, { tanggal: "2027-01-01", jumlahKamar: 50 }, { tanggal: "2026-12-01", jumlahKamar: 2 }]);
    expect(r).toMatchObject({ totalRooms: 2, daysWithData: 1 });
  });
  test("order bulan/lokasi lain dikecualikan", () => {
    const o = (site: "kuromon" | "shinsaibashi", orderDate: string): OrderRecord => ({ site, vendor: "V", orderDate, deliveryDate: orderDate, items: { x: 1 } });
    const r = monthlyReport("kuromon", 2026, 12, [], [o("shinsaibashi", "2026-12-02"), o("kuromon", "2027-12-02"), o("kuromon", "2026-12-02")]);
    expect(r.orders).toHaveLength(1);
  });
  const counts = [
    { tanggal: "2026-12-01", jumlahKamar: 4 },
    { tanggal: "2026-12-02", jumlahKamar: 10 },
    { tanggal: "2026-12-03", jumlahKamar: 0 },
  ];
  const orders: OrderRecord[] = [
    { site: "kuromon", vendor: "Hikari", orderDate: "2026-12-02", deliveryDate: "2026-12-04", items: { pillowCase: 20 } },
    { site: "kuromon", vendor: "ICROSS", orderDate: "2026-12-01", deliveryDate: "2026-12-03", items: { bathTowel: 10, faceTowel: 20 } },
    { site: "kuromon", vendor: "ICROSS", orderDate: "2026-12-05", deliveryDate: "2026-12-07", items: { bathTowel: 10 } },
    { site: "shinsaibashi", vendor: "ICROSS", orderDate: "2026-12-01", deliveryDate: "2026-12-03", items: { bathTowel: 99 } },
    { site: "kuromon", vendor: "ICROSS", orderDate: "2026-11-30", deliveryDate: "2026-12-02", items: { bathTowel: 99 } },
  ];
  test("tanggal duplikat pada counts ditolak", () => {
    expect(() => monthlyReport("kuromon", 2026, 12, [{ tanggal: "2026-12-01", jumlahKamar: 1 }, { tanggal: "2026-12-01", jumlahKamar: 2 }])).toThrow("duplikat");
  });
  test("total, rata-rata, puncak; hari tanpa data tidak dihitung nol", () => {
    const r = monthlyReport("kuromon", 2026, 12, counts, orders);
    expect(r).toMatchObject({ totalRooms: 14, daysWithData: 3, peak: { date: "2026-12-02", rooms: 10 } });
    expect(r.averagePerDay).toBeCloseTo(14 / 3);
    expect(r.missingDays.length).toBe(28);
  });
  test("order terfilter lokasi+bulan, urut, total per item", () => {
    const r = monthlyReport("kuromon", 2026, 12, counts, orders);
    expect(r.orders.map((o) => o.orderDate)).toEqual(["2026-12-01", "2026-12-02", "2026-12-05"]);
    expect(r.orderTotals).toEqual({ bathTowel: 20, faceTowel: 20, pillowCase: 20 });
  });
  test("bulan tanpa data", () => {
    const r = monthlyReport("kuromon", 2026, 12, []);
    expect(r).toMatchObject({ averagePerDay: null, peak: null, totalRooms: 0 });
    expect(formatMonthly(r)).toContain("tidak ada data");
  });
  test("format", () => {
    const t = formatMonthly(monthlyReport("kuromon", 2026, 12, counts, orders));
    expect(t).toContain("total kamar\t14");
    expect(t).toContain("order\t2026-12-01\tICROSS\tbathTowel=10 faceTowel=20");
  });
});
