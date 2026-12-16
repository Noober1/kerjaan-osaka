import { describe, expect, test } from "bun:test";
import { HIKARI, ICROSS, needWindow } from "./calendar";
import { ORDER_ITEMS, vendorOrder } from "./order";
import { BAG_NAMES, formTsv, orderForm } from "./orderForm";
import { roomTypeOf } from "./roomType";
import { roomUsage } from "./roomUsage";

const r801 = roomUsage({ site: "shinsaibashi", beds: roomTypeOf("shinsaibashi", "801"), guests: 2, nights: 1 });
const r803 = roomUsage({ site: "shinsaibashi", beds: roomTypeOf("shinsaibashi", "803"), guests: 4, nights: 2 });

const icrossLines = vendorOrder({
  vendor: ICROSS,
  window: needWindow({ vendor: ICROSS, orderDate: "2026-12-11" }),
  usage: { "2026-12-12": [r801], "2026-12-13": [r801, r803], "2026-12-14": [r803], "2026-12-15": [r801] },
});
const hikariLines = vendorOrder({
  vendor: HIKARI,
  window: needWindow({ vendor: HIKARI, orderDate: "2026-12-15" }),
  usage: { "2026-12-16": [r801], "2026-12-17": [r801, r803], "2026-12-18": [r803], "2026-12-19": [] },
});

test("BAG_NAMES: satu kantong per vendor ORDER_ITEMS, nama sesuai SPEC", () => {
  expect(Object.keys(BAG_NAMES).sort()).toEqual(Object.keys(ORDER_ITEMS).sort());
  expect(BAG_NAMES).toEqual({ ICROSS: "回収袋", Hikari: "リネン袋" });
});

describe("orderForm", () => {
  test("ICROSS: urut sheet Excel, jumlah = order (sudah dibulatkan), 回収袋 di akhir", () => {
    expect(orderForm("ICROSS", icrossLines, 3)).toEqual([
      { excelName: "今治バスタオル", qty: 10 },
      { excelName: "今治フェイスタオル", qty: 20 },
      { excelName: "イクロスバスマット", qty: 30 },
      { excelName: "回収袋", qty: 3 },
    ]);
  });
  test("Hikari: enam barang + リネン袋; kantong tidak diisi → 0", () => {
    expect(orderForm("Hikari", hikariLines)).toEqual([
      { excelName: "シーツ シングル", qty: 10 },
      { excelName: "シーツ ダブル", qty: 10 },
      { excelName: "デュベ セミダブル", qty: 10 },
      { excelName: "デュベ ダブル", qty: 5 },
      { excelName: "ピローケース", qty: 40 },
      { excelName: "抜き上げタオル", qty: 40 },
      { excelName: "リネン袋", qty: 0 },
    ]);
  });
  test("kantong tidak dibulatkan: 7 tetap 7, 10 tetap 10", () => {
    expect(orderForm("ICROSS", icrossLines, 7).at(-1)).toEqual({ excelName: "回収袋", qty: 7 });
    expect(orderForm("ICROSS", icrossLines, 10).at(-1)).toEqual({ excelName: "回収袋", qty: 10 });
  });
});

describe("formTsv", () => {
  test("satu angka per baris, urut sheet", () => {
    expect(formTsv(orderForm("ICROSS", icrossLines, 3))).toBe("10\n20\n30\n3");
    expect(formTsv(orderForm("Hikari", hikariLines, 2))).toBe("10\n10\n10\n5\n40\n40\n2");
  });
  test("kantong tidak diisi → baris terakhir 0", () => {
    expect(formTsv(orderForm("ICROSS", icrossLines))).toBe("10\n20\n30\n0");
  });
});

describe("orderForm: input tidak valid → error", () => {
  test("vendor tidak dikenal", () => {
    expect(() => orderForm("X", icrossLines)).toThrow(/Vendor tidak dikenal: X/);
    expect(() => orderForm("toString", icrossLines)).toThrow(/Vendor tidak dikenal/);
  });
  test("baris vendor lain / tidak lengkap / urutan salah", () => {
    expect(() => orderForm("ICROSS", hikariLines)).toThrow(/Baris order tidak cocok dengan barang ICROSS/);
    expect(() => orderForm("ICROSS", icrossLines.slice(1))).toThrow(/tidak cocok/);
    expect(() => orderForm("ICROSS", [...icrossLines].reverse())).toThrow(/tidak cocok/);
  });
  test("jumlah kantong tidak valid", () => {
    for (const b of [-1, 1.5, Number.NaN]) {
      expect(() => orderForm("ICROSS", icrossLines, b)).toThrow(/Jumlah 回収袋 tidak valid/);
    }
    expect(() => orderForm("Hikari", hikariLines, -1)).toThrow(/Jumlah リネン袋 tidak valid: -1/);
  });
});
