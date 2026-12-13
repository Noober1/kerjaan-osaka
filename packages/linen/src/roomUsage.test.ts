import { describe, expect, test } from "bun:test";
import { type Site, parseRoomType, roomTypeOf } from "./roomType";
import { NUKIAGE_PER_ROOM, roomUsage, towelFactor } from "./roomUsage";

const beds = parseRoomType;

describe("towelFactor", () => {
  test("泊数 1 → 1, 2 atau lebih → 2", () => {
    expect(towelFactor(1)).toBe(1);
    expect(towelFactor(2)).toBe(2);
    expect(towelFactor(7)).toBe(2);
  });
  test("泊数 tidak valid → error", () => {
    for (const n of [0, -1, 1.5, Number.NaN]) expect(() => towelFactor(n)).toThrow(/泊数 tidak valid/);
  });
});

describe("roomUsage: handuk", () => {
  test("contoh SPEC: 4 orang, 2 malam atau lebih = 8 bath + 9 face", () => {
    const u = roomUsage({ site: "kuromon", beds: beds("D2_S1_SF1"), guests: 4, nights: 2 });
    expect([u.bathTowel, u.faceTowel]).toEqual([8, 9]);
    const u5 = roomUsage({ site: "kuromon", beds: beds("D2_S1_SF1"), guests: 4, nights: 5 });
    expect([u5.bathTowel, u5.faceTowel]).toEqual([8, 9]);
  });
  test("contoh SPEC: 4 orang, 1 malam = 4 bath + 5 face", () => {
    const u = roomUsage({ site: "kuromon", beds: beds("D2_S1_SF1"), guests: 4, nights: 1 });
    expect([u.bathTowel, u.faceTowel]).toEqual([4, 5]);
  });
  test("baris nyata Shinsaibashi 801 12/14: 泊数 1, 計人数 2 → タオル 2 (+1 toilet untuk face)", () => {
    const u = roomUsage({ site: "shinsaibashi", beds: roomTypeOf("shinsaibashi", "801"), guests: 2, nights: 1 });
    expect([u.bathTowel, u.faceTowel, u.usedCapacity]).toEqual([2, 3, false]);
  });
});

describe("roomUsage: fallback kapasitas", () => {
  test("contoh SPEC: D2_S1_SF1 tanpa booking = 6 orang, f = 2, ditandai", () => {
    const u = roomUsage({ site: "kuromon", beds: beds("D2_S1_SF1") });
    expect([u.bathTowel, u.faceTowel, u.usedCapacity]).toEqual([12, 13, true]);
  });
  test("計人数 0 sama dengan kosong; 泊数 diabaikan", () => {
    const u = roomUsage({ site: "kuromon", beds: beds("D2_S1_SF1"), guests: 0, nights: 1 });
    expect([u.bathTowel, u.faceTowel, u.usedCapacity]).toEqual([12, 13, true]);
  });
  test("kapasitas per jenis: D2 = 4, S3_SF1 = 4", () => {
    expect(roomUsage({ site: "shinsaibashi", beds: beds("D2") }).bathTowel).toBe(8);
    expect(roomUsage({ site: "shinsaibashi", beds: beds("S3_SF1") }).bathTowel).toBe(8);
  });
});

describe("roomUsage: linen per kasur", () => {
  test("pillow case contoh SPEC: D2 = 8, S3_SF1 = 7", () => {
    expect(roomUsage({ site: "shinsaibashi", beds: beds("D2"), guests: 2, nights: 1 }).pillowCase).toBe(8);
    expect(roomUsage({ site: "shinsaibashi", beds: beds("S3_SF1"), guests: 2, nights: 1 }).pillowCase).toBe(7);
  });
  test("sheet + duvet contoh SPEC: D2_S1 = 2 set double + 1 set single", () => {
    const u = roomUsage({ site: "kuromon", beds: beds("D2_S1"), guests: 3, nights: 1 });
    expect([u.sheetDouble, u.duvetDouble, u.sheetSingle, u.duvetSemiDouble]).toEqual([2, 2, 1, 1]);
  });
  test("SF dihitung single (merah): S3_SF1 = 4 set single", () => {
    const u = roomUsage({ site: "shinsaibashi", beds: beds("S3_SF1"), guests: 4, nights: 1 });
    expect([u.sheetDouble, u.duvetDouble, u.sheetSingle, u.duvetSemiDouble]).toEqual([0, 0, 4, 4]);
  });
  test("bath mat selalu 2", () => {
    expect(roomUsage({ site: "shinsaibashi", beds: beds("D2"), guests: 1, nights: 1 }).bathMat).toBe(2);
    expect(roomUsage({ site: "kuromon", beds: beds("D3_SF1") }).bathMat).toBe(2);
  });
  test("prefix 高_ tidak mengubah hasil", () => {
    const a = roomUsage({ site: "shinsaibashi", beds: beds("高_D2"), guests: 2, nights: 2 });
    const b = roomUsage({ site: "shinsaibashi", beds: beds("D2"), guests: 2, nights: 2 });
    expect(a).toEqual(b);
  });
});

describe("roomUsage: 抜き上げタオル per lokasi", () => {
  test("default 8 di kedua lokasi", () => {
    expect(NUKIAGE_PER_ROOM).toEqual({ shinsaibashi: 8, kuromon: 8 });
    expect(roomUsage({ site: "kuromon", beds: beds("D3") }).nukiageTowel).toBe(8);
  });
  test("override per panggilan", () => {
    expect(roomUsage({ site: "shinsaibashi", beds: beds("D2"), nukiagePerRoom: 5 }).nukiageTowel).toBe(5);
  });
});

test("satu kamar lengkap: Kuromon 1104, 4 orang, 2 malam", () => {
  expect(roomUsage({ site: "kuromon", beds: roomTypeOf("kuromon", "1104"), guests: 4, nights: 2 })).toEqual({
    bathTowel: 8, faceTowel: 9, bathMat: 2, pillowCase: 11,
    sheetDouble: 2, sheetSingle: 2, duvetDouble: 2, duvetSemiDouble: 2,
    nukiageTowel: 8, usedCapacity: false,
  });
});

describe("roomUsage: input tidak valid → error", () => {
  test("計人数 tidak valid", () => {
    for (const g of [-1, 1.5, Number.NaN]) {
      expect(() => roomUsage({ site: "kuromon", beds: beds("D3"), guests: g, nights: 1 })).toThrow(/計人数 tidak valid/);
    }
  });
  test("泊数 kosong padahal 計人数 ada", () => {
    expect(() => roomUsage({ site: "kuromon", beds: beds("D3"), guests: 2 })).toThrow(/泊数 kosong/);
  });
  test("泊数 0 dengan 計人数 ada", () => {
    expect(() => roomUsage({ site: "kuromon", beds: beds("D3"), guests: 2, nights: 0 })).toThrow(/泊数 tidak valid/);
  });
  test("lokasi tidak dikenal", () => {
    expect(() => roomUsage({ site: "namba" as Site, beds: beds("D2") })).toThrow(/Lokasi tidak dikenal/);
    expect(() => roomUsage({ site: "toString" as Site, beds: beds("D2") })).toThrow(/Lokasi tidak dikenal/);
  });
  test("kasur tidak valid atau kosong", () => {
    expect(() => roomUsage({ site: "kuromon", beds: { D: 0, S: 0, SF: 0 } })).toThrow(/Kamar tanpa kasur/);
    expect(() => roomUsage({ site: "kuromon", beds: { D: -1, S: 1, SF: 0 } })).toThrow(/Jumlah kasur D tidak valid/);
  });
  test("抜き上げタオル override tidak valid", () => {
    expect(() => roomUsage({ site: "kuromon", beds: beds("D3"), nukiagePerRoom: -1 })).toThrow(/抜き上げタオル per kamar tidak valid/);
  });
});
