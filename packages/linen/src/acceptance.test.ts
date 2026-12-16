// Acceptance: rantai asli SyncRow -> applyOverrides -> roomUsage -> needWindow -> vendorOrder -> orderForm.
// Semua angka dihitung tangan (lihat komentar). Kalender 2026: 12-14 = Senin.
import { describe, expect, test } from "bun:test";
import { HIKARI, ICROSS, type IsoDate, addDays, needWindow } from "./calendar";
import type { NeedWindow } from "./calendar";
import { vendorOrder } from "./order";
import { formTsv, orderForm } from "./orderForm";
import { type Override, type SyncRow, applyOverrides, createOverride } from "./override";
import { roomTypeOf } from "./roomType";
import { type RoomUsage, roomUsage } from "./roomUsage";

const S = "shinsaibashi" as const;
const row = (date: IsoDate, room: string, guests?: number, nights?: number): SyncRow => ({ site: S, date, room, guests, nights });

// Tipe: 801/802 = D2, 803 = S3_SF1.
// Pemakaian per kamar (bath, face, mat, pillow, sheetD, sheetS, duvetD, duvetSemi, nukiage 8):
//   801 g2 n1 (f=1): 2, 3, 2, 8, 2, 0, 2, 0
//   802 g3 n2 (f=2): 6, 7, 2, 8, 2, 0, 2, 0
//   802 g2 n1      : 2, 3, 2, 8, 2, 0, 2, 0
//   802 tanpa guests (kapasitas 2x2=4, f=2): 8, 9, 2, 8, 2, 0, 2, 0
//   803 g4 n2 (f=2): 8, 9, 2, 7, 0, 4, 0, 4  (S3_SF1: pillow 3*2+1, sheet single 3+1)

/** Sync + override -> RoomUsage per hari jendela. Kamar cleaned=false dibuang, hari tanpa kamar = []. */
function usageFor(sync: readonly SyncRow[], overrides: readonly Override[], w: NeedWindow): Record<IsoDate, RoomUsage[]> {
  const out: Record<IsoDate, RoomUsage[]> = {};
  for (const d of [...w.stockDays, ...w.orderDays]) out[d] = [];
  for (const r of applyOverrides(sync, overrides)) {
    if (!r.cleaned || !(r.date in out)) continue;
    out[r.date].push(roomUsage({ site: r.site, beds: roomTypeOf(r.site, r.room), guests: r.guests, nights: r.nights }));
  }
  return out;
}

const qty = (rows: { excelName: string; qty: number }[]) => Object.fromEntries(rows.map((r) => [r.excelName, r.qty]));

// Data Sabtu 12-12 .. Selasa 12-15, dipakai skenario 1 dan 4.
const FRI_SYNC: SyncRow[] = [
  row("2026-12-12", "801", 2, 1), row("2026-12-12", "802", 3, 2), row("2026-12-12", "803", 4, 2),
  row("2026-12-13", "801", 2, 1), row("2026-12-13", "803", 4, 2),
  row("2026-12-14", "802", 2, 1), row("2026-12-14", "803", 4, 2),
  row("2026-12-15", "801", 2, 1),
];

describe("skenario 1: ICROSS pesan Jumat 2026-12-11 (jendela panjang)", () => {
  const w = needWindow({ vendor: ICROSS, orderDate: "2026-12-11" });

  test("jendela: 納品 Senin 12-14, stok Sabtu-Senin, pesan Selasa", () => {
    expect(w.delivery).toBe("2026-12-14");
    expect(w.nextDelivery).toBe("2026-12-15");
    expect(w.stockDays).toEqual(["2026-12-12", "2026-12-13", "2026-12-14"]);
    expect(w.orderDays).toEqual(["2026-12-15"]);
  });

  // bath: 12-12 = 2+6+8=16, 12-13 = 2+8=10, 12-14 = 2+8=10 -> stok 36; 12-15 = 2 -> pesan 2; total 38
  // face: 12-12 = 3+7+9=19, 12-13 = 3+9=12, 12-14 = 3+9=12 -> stok 43; 12-15 = 3; total 46
  // mat : 6 + 4 + 4 = 14; 12-15 = 2; total 16
  const usage = usageFor(FRI_SYNC, [], w);
  const base = { vendor: ICROSS, window: w, usage, stock: { bathTowel: 33, faceTowel: 40, bathMat: 10 } };

  test("tiga angka mentah", () => {
    const l = vendorOrder(base);
    expect(l.map((x) => [x.item, x.stockNeed, x.orderNeed, x.totalNeed])).toEqual([
      ["bathTowel", 36, 2, 38], ["faceTowel", 43, 3, 46], ["bathMat", 14, 2, 16],
    ]);
  });

  test("buffer 10% x pengali 1.5 = 15%; ke atas per kemasan; kantong manual", () => {
    // bath: 38 x 1.15 = 43.7 - 33 = 10.7 -> pack 10 -> 20   (tanpa pengali: 41.8 - 33 = 8.8 -> 10)
    // face: 46 x 1.15 = 52.9 - 40 = 12.9 -> pack 20 -> 20
    // mat : 16 x 1.0 - 10 = 6 -> pack 30 -> 30
    const input = { ...base, bufferPct: { bathTowel: 10, faceTowel: 10 }, longWindowMultiplier: 1.5 };
    const rows = orderForm("ICROSS", vendorOrder(input), 2);
    expect(rows.map((r) => r.qty)).toEqual([20, 20, 30, 2]);
    expect(formTsv(rows)).toBe("20\n20\n30\n2");
    const noMult = vendorOrder({ ...input, longWindowMultiplier: 1 });
    expect(noMult[0].order).toBe(10);
  });
});

describe("skenario 2: tengah minggu", () => {
  const sync: SyncRow[] = [
    row("2026-12-16", "801", 2, 1), row("2026-12-16", "803", 4, 2),
    row("2026-12-17", "802", 3, 2), row("2026-12-17", "803", 4, 2),
    row("2026-12-18", "801", 2, 1), row("2026-12-18", "802"), // OUT→空 tanpa booking: pakai kapasitas
    row("2026-12-19", "801", 2, 1), row("2026-12-19", "802", 3, 2), row("2026-12-19", "803", 4, 2),
    row("2026-12-20", "802", 2, 1),
    row("2026-12-21", "803", 4, 2),
  ];

  test("Hikari Selasa 12-15: 納品 Kamis, stok Rabu, pesan Kamis-Sabtu", () => {
    const w = needWindow({ vendor: HIKARI, orderDate: "2026-12-15" });
    expect([w.delivery, w.nextDelivery]).toEqual(["2026-12-17", "2026-12-20"]);
    expect(w.stockDays).toEqual(["2026-12-16"]);
    expect(w.orderDays).toEqual(["2026-12-17", "2026-12-18", "2026-12-19"]);
    // stok 12-16 (801+803): sheetS 4, sheetD 2, duvSemi 4, duvD 2, pillow 8+7=15, nukiage 16
    // pesan: 12-17 (802+803), 12-18 (801+802 kapasitas), 12-19 (801+802+803)
    //   sheetS = 4+0+4 = 8; sheetD = 2+4+4 = 10; duvSemi 8; duvD 10
    //   pillow = 15 + 16 + 23 = 54; nukiage = 7 kamar x 8 = 56
    // total: sheetS 12, sheetD 12, duvSemi 12, duvD 12, pillow 69, nukiage 72
    const lines = vendorOrder({
      vendor: HIKARI, window: w, usage: usageFor(sync, [], w),
      stock: { sheetSingle: 3, sheetDouble: 1, duvetSemiDouble: 4, duvetDouble: 2, pillowCase: 15, nukiageTowel: 16 },
      bufferPct: { sheetSingle: 10, sheetDouble: 10, duvetSemiDouble: 10, duvetDouble: 10, pillowCase: 5 },
    });
    expect(lines.map((l) => [l.stockNeed, l.orderNeed, l.totalNeed])).toEqual([
      [4, 8, 12], [2, 10, 12], [4, 8, 12], [2, 10, 12], [15, 54, 69], [16, 56, 72],
    ]);
    // sheetS 12 x 1.1 = 13.2 - 3 = 10.2 -> pack 10 -> 20;  sheetD 13.2 - 1 = 12.2 -> 20
    // duvSemi 13.2 - 4 = 9.2 -> pack 5 -> 10;  duvD 13.2 - 2 = 11.2 -> 15
    // pillow 69 x 1.05 = 72.45 - 15 = 57.45 -> pack 20 -> 60;  nukiage 72 - 16 = 56 -> 60
    const rows = orderForm("Hikari", lines, 3);
    expect(rows.map((r) => r.qty)).toEqual([20, 20, 10, 15, 60, 60, 3]);
    expect(qty(rows)["リネン袋"]).toBe(3);
  });

  test("ICROSS Rabu 12-16: 納品 Jumat, stok Kamis-Jumat, pesan Sabtu-Senin; pengali tidak berlaku (2 hari)", () => {
    const w = needWindow({ vendor: ICROSS, orderDate: "2026-12-16" });
    expect([w.delivery, w.nextDelivery]).toEqual(["2026-12-18", "2026-12-21"]);
    expect(w.stockDays).toEqual(["2026-12-17", "2026-12-18"]);
    expect(w.orderDays).toEqual(["2026-12-19", "2026-12-20", "2026-12-21"]);
    // bath stok: 12-17 (6+8=14) + 12-18 (2+8=10) = 24; pesan: 12-19 (2+6+8=16) + 12-20 (2) + 12-21 (8) = 26; total 50
    // face stok: 16 + 12 = 28; pesan: 19 + 3 + 9 = 31; total 59
    // mat  stok: 4 + 4 = 8; pesan: 6 + 2 + 2 = 10; total 18
    const lines = vendorOrder({
      vendor: ICROSS, window: w, usage: usageFor(sync, [], w),
      stock: { bathTowel: 20, faceTowel: 25, bathMat: 8 },
      bufferPct: { bathTowel: 10, faceTowel: 10 }, longWindowMultiplier: 2,
    });
    expect(lines.map((l) => [l.stockNeed, l.orderNeed, l.totalNeed])).toEqual([[24, 26, 50], [28, 31, 59], [8, 10, 18]]);
    // bath 50 x 1.1 = 55 - 20 = 35 -> 40;  face 59 x 1.1 = 64.9 - 25 = 39.9 -> 40 (kalau pengali 2 berlaku: 70.8-25 -> 60)
    // mat 18 - 8 = 10 -> 30
    expect(orderForm("ICROSS", lines).map((r) => r.qty)).toEqual([40, 40, 30, 0]);
  });
});

describe("skenario 3: menjelang 年末年始 dengan libur vendor manual", () => {
  const holidays = ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
  // 801 + 802 (g2 n1) tiap hari 12-25..01-04; 803 (g4 n2) hanya 12-31 dan 01-01.
  const sync: SyncRow[] = [];
  for (let d = "2026-12-25"; d <= "2027-01-04"; d = addDays(d, 1)) {
    sync.push(row(d, "801", 2, 1), row(d, "802", 2, 1));
    if (d === "2026-12-31" || d === "2027-01-01") sync.push(row(d, "803", 4, 2));
  }

  test("Hikari Kamis 12-24: 納品 Minggu 12-27; Selasa/Kamis/Minggu libur -> 納品 berikut Selasa 01-05", () => {
    const normal = needWindow({ vendor: HIKARI, orderDate: "2026-12-24" });
    expect(normal.nextDelivery).toBe("2026-12-29"); // tanpa libur
    const w = needWindow({ vendor: HIKARI, orderDate: "2026-12-24", holidays });
    expect([w.delivery, w.nextDelivery]).toEqual(["2026-12-27", "2027-01-05"]);
    expect(w.stockDays).toEqual(["2026-12-25", "2026-12-26"]);
    expect(w.orderDays).toHaveLength(9); // 12-27 .. 01-04, hari libur tetap dihitung sebagai pemakaian
    expect([w.orderDays[0], w.orderDays[8]]).toEqual(["2026-12-27", "2027-01-04"]);

    // stok: 2 hari x 2 kamar = 4 pemakaian; pesan: 9 hari x 2 = 18 + 2 (803) = 20 pemakaian
    // sheetD = 2 x kamar D: stok 8, pesan 36 (18x2); sheetS = 803 x2 x 4 = 8; duvSemi 8; duvD 36
    // pillow: stok 4x8 = 32; pesan 18x8 + 2x7 = 158; total 190
    // nukiage: stok 4x8 = 32; pesan 20x8 = 160; total 192
    const lines = vendorOrder({
      vendor: HIKARI, window: w, usage: usageFor(sync, [], w),
      stock: { pillowCase: 32, nukiageTowel: 30 }, bufferPct: { pillowCase: 5 },
    });
    expect(lines.map((l) => [l.stockNeed, l.orderNeed, l.totalNeed])).toEqual([
      [0, 8, 8], [8, 36, 44], [0, 8, 8], [8, 36, 44], [32, 158, 190], [32, 160, 192],
    ]);
    // sheetS 8 -> 10; sheetD 44 - 8 = 36 -> 40; duvSemi 8 -> 10; duvD 36 -> 40
    // pillow 190 x 1.05 = 199.5 - 32 = 167.5 -> pack 20 -> 180;  nukiage 192 - 30 = 162 -> 180
    expect(orderForm("Hikari", lines, 5).map((r) => r.qty)).toEqual([10, 40, 10, 40, 180, 180, 5]);
  });

  test("ICROSS Jumat 12-25: 納品 Senin 12-28, 納品 berikut Senin 01-04; jendela panjang 3 hari", () => {
    const w = needWindow({ vendor: ICROSS, orderDate: "2026-12-25", holidays });
    expect([w.delivery, w.nextDelivery]).toEqual(["2026-12-28", "2027-01-04"]);
    expect(w.stockDays).toEqual(["2026-12-26", "2026-12-27", "2026-12-28"]);
    expect(w.orderDays).toHaveLength(7); // 12-29 .. 01-04
    // stok default = stockNeed: bath 3 hari x 4 = 12; pesan: 7x4 + 2x8 = 44
    // face: 3x6 = 18; pesan 7x6 + 2x9 = 60. mat: 3x4 = 12; pesan 7x4 + 2x2 = 32
    const lines = vendorOrder({ vendor: ICROSS, window: w, usage: usageFor(sync, [], w) });
    expect(lines.map((l) => [l.stockNeed, l.orderNeed])).toEqual([[12, 44], [18, 60], [12, 32]]);
    // pesan = orderNeed ke atas: 44 -> 50 (pack 10), 60 -> 60 (pack 20), 32 -> 60 (pack 30)
    expect(orderForm("ICROSS", lines).map((r) => r.qty)).toEqual([50, 60, 60, 0]);
  });

  test("hari 納品 diminta jatuh di hari libur -> error", () => {
    expect(() => needWindow({ vendor: HIKARI, orderDate: "2026-12-24", holidays, delivery: "2026-12-29" })).toThrow();
  });
});

describe("skenario 4: override Chatwork di atas sync memengaruhi order", () => {
  const w = needWindow({ vendor: ICROSS, orderDate: "2026-12-11" });
  const overrides = [
    createOverride(FRI_SYNC, { site: S, date: "2026-12-13", room: "803", guests: 2 }), // 4 -> 2 orang
    createOverride(FRI_SYNC, { site: S, date: "2026-12-12", room: "802", nights: 1 }), // g3, f 2 -> 1
    createOverride(FRI_SYNC, { site: S, date: "2026-12-15", room: "801", cleaned: false }), // batal
    createOverride(FRI_SYNC, { site: S, date: "2026-12-13", room: "802", guests: 2, nights: 1 }), // kamar tambahan
  ];
  const order = (ov: Override[]) =>
    vendorOrder({
      vendor: ICROSS, window: w, usage: usageFor(FRI_SYNC, ov, w),
      stock: { bathTowel: 25, faceTowel: 30, bathMat: 10 },
      bufferPct: { bathTowel: 10, faceTowel: 10 }, longWindowMultiplier: 1.5,
    });

  test("override mengubah angka dan pesanan", () => {
    // 803 12-13 g2 n2: bath 4 face 5 (tadinya 8/9)   -> -4 / -4
    // 802 12-12 g3 n1: bath 3 face 4 (tadinya 6/7)   -> -3 / -3
    // 801 12-15 batal: pesan jadi 0                   -> bath -2, face -3, mat -2
    // 802 12-13 tambahan g2 n1: bath 2 face 3 mat 2   -> +2 / +3 / +2
    // stok bath: 13 + 8 + 10 = 31; face 16 + 11 + 12 = 39; mat 6 + 6 + 4 = 16; pesan 0
    const lines = order(overrides);
    expect(lines.map((l) => [l.stockNeed, l.orderNeed, l.totalNeed])).toEqual([[31, 0, 31], [39, 0, 39], [16, 0, 16]]);
    // bath 31 x 1.15 = 35.65 - 25 = 10.65 -> 20;  face 39 x 1.15 = 44.85 - 30 = 14.85 -> 20;  mat 16 - 10 = 6 -> 30
    expect(orderForm("ICROSS", lines).map((r) => r.qty)).toEqual([20, 20, 30, 0]);
  });

  test("tanpa override (hanya sync): angka dan pesanan berbeda", () => {
    // total 38/46/16: bath 43.7 - 25 = 18.7 -> 20;  face 52.9 - 30 = 22.9 -> 40;  mat 6 -> 30
    expect(orderForm("ICROSS", order([])).map((r) => r.qty)).toEqual([20, 40, 30, 0]);
  });

  test("sync ulang mengubah nilai asli: override tetap menang, ditandai stale", () => {
    const resync = FRI_SYNC.map((r) => (r.date === "2026-12-13" && r.room === "803" ? { ...r, guests: 5 } : r));
    const eff = applyOverrides(resync, overrides).find((r) => r.date === "2026-12-13" && r.room === "803");
    expect(eff?.guests).toBe(2);
    expect(eff?.stale).toBe(true);
  });
});
