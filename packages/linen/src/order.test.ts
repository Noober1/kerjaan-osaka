import { describe, expect, test } from "bun:test";
import { HIKARI, ICROSS, needWindow } from "./calendar";
import { ORDER_ITEMS, packCeil, vendorOrder } from "./order";
import { roomTypeOf } from "./roomType";
import { type RoomUsage, roomUsage } from "./roomUsage";

const r801 = roomUsage({ site: "shinsaibashi", beds: roomTypeOf("shinsaibashi", "801"), guests: 2, nights: 1 });
const r803 = roomUsage({ site: "shinsaibashi", beds: roomTypeOf("shinsaibashi", "803"), guests: 4, nights: 2 });
const rep = (u: RoomUsage, n: number): RoomUsage[] => Array(n).fill(u);

const icrossFri = needWindow({ vendor: ICROSS, orderDate: "2026-12-11" }); // stok 12-12..12-14, pesan 12-15
const icrossMon = needWindow({ vendor: ICROSS, orderDate: "2026-12-14" }); // stok 12-15..12-16, pesan 12-17
const hikariTue = needWindow({ vendor: HIKARI, orderDate: "2026-12-15" }); // stok 12-16, pesan 12-17..12-19

const friUsage = {
  "2026-12-12": [r801],
  "2026-12-13": [r801, r803],
  "2026-12-14": [r803],
  "2026-12-15": [r801],
  "2026-12-20": rep(r803, 99), // di luar jendela, harus diabaikan
};

describe("packCeil", () => {
  test("bulat ke atas per kemasan", () => {
    expect([packCeil(0, 10), packCeil(1, 10), packCeil(10, 10), packCeil(11, 10)]).toEqual([0, 10, 10, 20]);
  });
  test("negatif → +0", () => {
    expect(Object.is(packCeil(-3, 20), 0)).toBe(true);
  });
  test("float: 100 × 1.1 tetap 110, bukan 120", () => {
    expect(packCeil(100 * 1.1, 10)).toBe(110);
  });
});

test("ORDER_ITEMS: barang dan kemasan per vendor sesuai SPEC, urut sheet Excel", () => {
  const packs = (v: string) => ORDER_ITEMS[v].map((s) => [s.item, s.pack]);
  expect(packs("ICROSS")).toEqual([["bathTowel", 10], ["faceTowel", 20], ["bathMat", 30]]);
  expect(packs("Hikari")).toEqual([
    ["sheetSingle", 10], ["sheetDouble", 10], ["duvetSemiDouble", 5],
    ["duvetDouble", 5], ["pillowCase", 20], ["nukiageTowel", 20],
  ]);
});

describe("vendorOrder: tiga angka", () => {
  test("contoh SPEC ICROSS pesan Jumat: stok Sabtu-Senin, pesan Selasa; tanpa stok → pesan = orderNeed dibulatkan", () => {
    expect(vendorOrder({ vendor: ICROSS, window: icrossFri, usage: friUsage })).toEqual([
      { item: "bathTowel", stockNeed: 20, orderNeed: 2, totalNeed: 22, order: 10 },
      { item: "faceTowel", stockNeed: 24, orderNeed: 3, totalNeed: 27, order: 20 },
      { item: "bathMat", stockNeed: 8, orderNeed: 2, totalNeed: 10, order: 30 },
    ]);
  });
  test("contoh SPEC Hikari pesan Selasa: stok Rabu, pesan Kamis-Sabtu; hari tanpa pembersihan = []", () => {
    const usage = { "2026-12-16": [r801], "2026-12-17": [r801, r803], "2026-12-18": [r803], "2026-12-19": [] };
    expect(vendorOrder({ vendor: HIKARI, window: hikariTue, usage })).toEqual([
      { item: "sheetSingle", stockNeed: 0, orderNeed: 8, totalNeed: 8, order: 10 },
      { item: "sheetDouble", stockNeed: 2, orderNeed: 2, totalNeed: 4, order: 10 },
      { item: "duvetSemiDouble", stockNeed: 0, orderNeed: 8, totalNeed: 8, order: 10 },
      { item: "duvetDouble", stockNeed: 2, orderNeed: 2, totalNeed: 4, order: 5 },
      { item: "pillowCase", stockNeed: 8, orderNeed: 22, totalNeed: 30, order: 40 },
      { item: "nukiageTowel", stockNeed: 8, orderNeed: 24, totalNeed: 32, order: 40 },
    ]);
  });
});

describe("vendorOrder: stok", () => {
  test("pesan = total - stok, stok berlebih → 0", () => {
    const lines = vendorOrder({
      vendor: ICROSS, window: icrossFri, usage: friUsage,
      stock: { bathTowel: 0, faceTowel: 30, bathMat: 10 },
    });
    expect(lines.map((l) => l.order)).toEqual([30, 0, 0]);
    expect(Object.is(lines[1].order, 0)).toBe(true);
  });
});

describe("vendorOrder: buffer", () => {
  const monUsage = { "2026-12-15": rep(r803, 5), "2026-12-16": rep(r803, 5), "2026-12-17": rep(r803, 5) };
  const friLong = {
    "2026-12-12": rep(r803, 5), "2026-12-13": rep(r803, 5), "2026-12-14": rep(r803, 5), "2026-12-15": rep(r803, 5),
  };
  test("default 0: tanpa buffer", () => {
    expect(vendorOrder({ vendor: ICROSS, window: icrossMon, usage: monUsage })[0].order).toBe(40);
  });
  test("buffer per item; jendela pendek mengabaikan pengali", () => {
    const lines = vendorOrder({
      vendor: ICROSS, window: icrossMon, usage: monUsage, bufferPct: { bathTowel: 10 }, longWindowMultiplier: 2,
    });
    // bath: 120 × 1.1 = 132 - 80 = 52 → 60; face/mat tanpa buffer
    expect(lines.map((l) => l.order)).toEqual([60, 60, 30]);
    expect(lines[0]).toMatchObject({ stockNeed: 80, orderNeed: 40, totalNeed: 120 }); // tiga angka tetap mentah
  });
  test("jendela panjang (stockDays 3): pengali mengalikan persen buffer", () => {
    const base = { vendor: ICROSS, window: icrossFri, usage: friLong, bufferPct: { bathTowel: 10 } };
    expect(vendorOrder(base)[0].order).toBe(60); // 160 × 1.1 = 176 - 120 = 56 → 60
    expect(vendorOrder({ ...base, longWindowMultiplier: 2 })[0].order).toBe(80); // 160 × 1.2 = 192 - 120 = 72 → 80
  });
  test("float: 100 + 10% dengan stok 0 = 110 pas", () => {
    const usage = { "2026-12-15": [], "2026-12-16": [], "2026-12-17": rep(r801, 50) };
    const lines = vendorOrder({ vendor: ICROSS, window: icrossMon, usage, stock: { bathTowel: 0 }, bufferPct: { bathTowel: 10 } });
    expect(lines[0]).toEqual({ item: "bathTowel", stockNeed: 0, orderNeed: 100, totalNeed: 100, order: 110 });
  });
});

describe("vendorOrder: input tidak valid → error", () => {
  const usage = { "2026-12-15": [], "2026-12-16": [], "2026-12-17": [] };
  const ok = { vendor: ICROSS, window: icrossMon, usage };
  test("tanggal jendela tidak ada di data", () => {
    const rest = { ...friUsage } as Record<string, RoomUsage[]>;
    delete rest["2026-12-15"];
    expect(() => vendorOrder({ vendor: ICROSS, window: icrossFri, usage: rest })).toThrow(/Data pemakaian tanggal 2026-12-15 tidak ada/);
  });
  test("vendor tidak dikenal", () => {
    expect(() => vendorOrder({ ...ok, vendor: { ...ICROSS, name: "X" } })).toThrow(/Vendor tidak dikenal: X/);
    expect(() => vendorOrder({ ...ok, vendor: { ...ICROSS, name: "toString" } })).toThrow(/Vendor tidak dikenal/);
  });
  test("stok/buffer untuk barang vendor lain", () => {
    expect(() => vendorOrder({ ...ok, stock: { pillowCase: 5 } })).toThrow(/Stok: pillowCase bukan barang ICROSS/);
    expect(() => vendorOrder({ ...ok, bufferPct: { sheetDouble: 5 } })).toThrow(/Buffer: sheetDouble bukan barang ICROSS/);
  });
  test("stok tidak valid", () => {
    for (const s of [-1, 1.5, Number.NaN]) {
      expect(() => vendorOrder({ ...ok, stock: { bathTowel: s } })).toThrow(/Stok bathTowel tidak valid/);
    }
  });
  test("buffer tidak valid", () => {
    for (const b of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => vendorOrder({ ...ok, bufferPct: { bathTowel: b } })).toThrow(/Buffer bathTowel tidak valid/);
    }
  });
  test("pengali tidak valid", () => {
    for (const m of [0.5, 0, Number.NaN]) {
      expect(() => vendorOrder({ ...ok, longWindowMultiplier: m })).toThrow(/Pengali jendela panjang tidak valid/);
    }
  });
});
