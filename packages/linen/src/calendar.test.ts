import { describe, expect, test } from "bun:test";
import { HIKARI, ICROSS, addDays, earliestDelivery, needWindow } from "./calendar";

const YEAR_END = ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];

test("anchor: 2026-12-14 hari Senin (sesuai SPEC 12/14(月))", () => {
  expect(new Date("2026-12-14T00:00:00Z").getUTCDay()).toBe(1);
});

describe("earliestDelivery", () => {
  test("ICROSS sesuai contoh SPEC (Senin→Rabu, Selasa→Kamis, Rabu→Jumat, Jumat→Senin)", () => {
    expect(earliestDelivery(ICROSS, "2026-12-14")).toBe("2026-12-16");
    expect(earliestDelivery(ICROSS, "2026-12-15")).toBe("2026-12-17");
    expect(earliestDelivery(ICROSS, "2026-12-16")).toBe("2026-12-18");
    expect(earliestDelivery(ICROSS, "2026-12-18")).toBe("2026-12-21");
  });
  test("ICROSS Kamis→Senin (Sabtu bukan hari 納品)", () => {
    expect(earliestDelivery(ICROSS, "2026-12-17")).toBe("2026-12-21");
  });
  test("Hikari sesuai contoh SPEC (Selasa→Kamis, Kamis→Minggu, Jumat→Minggu)", () => {
    expect(earliestDelivery(HIKARI, "2026-12-15")).toBe("2026-12-17");
    expect(earliestDelivery(HIKARI, "2026-12-17")).toBe("2026-12-20");
    expect(earliestDelivery(HIKARI, "2026-12-18")).toBe("2026-12-20");
  });
  test("hari libur menggeser 納品 ke hari 納品 berikutnya", () => {
    expect(earliestDelivery(ICROSS, "2026-12-14", ["2026-12-16"])).toBe("2026-12-17");
  });
  test("libur di antara hari pesan dan 納品 tidak memperpanjang lead time", () => {
    expect(earliestDelivery(ICROSS, "2026-12-14", ["2026-12-15"])).toBe("2026-12-16");
  });
  test("年末年始 lintas tahun", () => {
    expect(earliestDelivery(ICROSS, "2026-12-28", YEAR_END)).toBe("2027-01-04");
  });
  test("semua hari libur → error, bukan infinite loop", () => {
    const all = Array.from({ length: 70 }, (_, i) => addDays("2026-12-16", i));
    expect(() => earliestDelivery(ICROSS, "2026-12-14", all)).toThrow(/tidak ada hari 納品/);
  });
});

describe("needWindow", () => {
  test("ICROSS pesan Jumat, 納品 Senin: stok tutup Sabtu, Minggu, Senin (SPEC)", () => {
    const w = needWindow({ vendor: ICROSS, orderDate: "2026-12-18" });
    expect(w.delivery).toBe("2026-12-21");
    expect(w.nextDelivery).toBe("2026-12-22");
    expect(w.stockDays).toEqual(["2026-12-19", "2026-12-20", "2026-12-21"]);
    expect(w.orderDays).toEqual(["2026-12-22"]);
  });
  test("ICROSS T2 diatur user: pesanan menutup T+1..T2", () => {
    const w = needWindow({ vendor: ICROSS, orderDate: "2026-12-18", nextDelivery: "2026-12-23" });
    expect(w.orderDays).toEqual(["2026-12-22", "2026-12-23"]);
  });
  test("Hikari pesan Selasa, 納品 Kamis: stok Rabu, pesan Kamis-Sabtu (SPEC)", () => {
    const w = needWindow({ vendor: HIKARI, orderDate: "2026-12-15" });
    expect(w.delivery).toBe("2026-12-17");
    expect(w.nextDelivery).toBe("2026-12-20");
    expect(w.stockDays).toEqual(["2026-12-16"]);
    expect(w.orderDays).toEqual(["2026-12-17", "2026-12-18", "2026-12-19"]);
  });
  test("Hikari pesan Kamis, 納品 Minggu, T2 default Selasa", () => {
    const w = needWindow({ vendor: HIKARI, orderDate: "2026-12-17" });
    expect(w.stockDays).toEqual(["2026-12-18", "2026-12-19"]);
    expect(w.orderDays).toEqual(["2026-12-20", "2026-12-21"]);
  });
  test("hari libur tetap masuk jendela (cuma blokir 納品)", () => {
    const w = needWindow({ vendor: ICROSS, orderDate: "2026-12-14", holidays: ["2026-12-16"] });
    expect(w.delivery).toBe("2026-12-17");
    expect(w.stockDays).toEqual(["2026-12-15", "2026-12-16", "2026-12-17"]);
  });
  test("年末年始: stok harus tutup 29 Des sampai 4 Jan", () => {
    const w = needWindow({ vendor: ICROSS, orderDate: "2026-12-28", holidays: YEAR_END });
    expect(w.delivery).toBe("2027-01-04");
    expect(w.stockDays).toEqual([...YEAR_END, "2027-01-04"]);
    expect(w.orderDays).toEqual(["2027-01-05"]);
  });
  test("override 納品 lebih lambat diterima", () => {
    const w = needWindow({ vendor: ICROSS, orderDate: "2026-12-14", delivery: "2026-12-17" });
    expect(w.stockDays).toEqual(["2026-12-15", "2026-12-16", "2026-12-17"]);
    expect(w.nextDelivery).toBe("2026-12-18");
  });
  test("input tidak valid → error", () => {
    expect(() => needWindow({ vendor: ICROSS, orderDate: "2026-12-14", delivery: "2026-12-15" })).toThrow(); // < lead time
    expect(() => needWindow({ vendor: ICROSS, orderDate: "2026-12-14", delivery: "2026-12-19" })).toThrow(); // Sabtu
    expect(() => needWindow({ vendor: ICROSS, orderDate: "2026-12-18", nextDelivery: "2026-12-21" })).toThrow(); // = T
    expect(() => needWindow({ vendor: ICROSS, orderDate: "2026-12-18", nextDelivery: "2026-12-27" })).toThrow(); // Minggu
    expect(() => needWindow({ vendor: ICROSS, orderDate: "2026-02-30" })).toThrow(/Tanggal tidak valid/);
    expect(() => needWindow({ vendor: ICROSS, orderDate: "2026-12-14", holidays: ["2026-12-1"] })).toThrow(/Tanggal tidak valid/);
  });
});
