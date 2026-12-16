import { describe, expect, test } from "bun:test";
import { type Site, checkRoom, parseRoomType, roomTypeOf } from "./roomType";

describe("parseRoomType", () => {
  test("contoh SPEC", () => {
    expect(parseRoomType("D2")).toEqual({ D: 2, S: 0, SF: 0 });
    expect(parseRoomType("D3")).toEqual({ D: 3, S: 0, SF: 0 });
    expect(parseRoomType("D2_S1")).toEqual({ D: 2, S: 1, SF: 0 });
    expect(parseRoomType("D3_SF1")).toEqual({ D: 3, S: 0, SF: 1 });
    expect(parseRoomType("D2_S1_SF1")).toEqual({ D: 2, S: 1, SF: 1 });
  });
  test("S3_SF1: SF tidak terbaca sebagai S + F1", () => {
    expect(parseRoomType("S3_SF1")).toEqual({ D: 0, S: 3, SF: 1 });
  });
  test("prefix 高_ diabaikan", () => {
    expect(parseRoomType("高_D2")).toEqual({ D: 2, S: 0, SF: 0 });
    expect(parseRoomType("高_D2_S1_SF1")).toEqual({ D: 2, S: 1, SF: 1 });
  });
  test("spasi di pinggir di-trim, urutan segmen bebas", () => {
    expect(parseRoomType(" D2_S1 ")).toEqual({ D: 2, S: 1, SF: 0 });
    expect(parseRoomType("S1_D2")).toEqual({ D: 2, S: 1, SF: 0 });
  });
  test("nama Jepang dari minpakuIN: ダブル=D, シングル=S, ソファベッド=SF", () => {
    expect(parseRoomType("ダブル2_シングル1_ソファベッド1")).toEqual({ D: 2, S: 1, SF: 1 });
    expect(parseRoomType("ダブル2_シングル1")).toEqual({ D: 2, S: 1, SF: 0 });
    expect(parseRoomType("ダブル3_ソファベッド1")).toEqual({ D: 3, S: 0, SF: 1 });
    expect(parseRoomType("シングル3_ソファベッド1")).toEqual({ D: 0, S: 3, SF: 1 });
    expect(parseRoomType("高_ダブル2")).toEqual({ D: 2, S: 0, SF: 0 });
  });
  test("nama Jepang: jenis ganda atau tanpa angka → error", () => {
    expect(() => parseRoomType("ダブル2_D1")).toThrow(/Tipe kamar tidak dikenal/);
    expect(() => parseRoomType("ダブル")).toThrow(/Tipe kamar tidak dikenal/);
    expect(() => parseRoomType("ダブル0")).toThrow(/Tipe kamar tidak dikenal/);
    expect(() => parseRoomType("トリプル2")).toThrow(/Tipe kamar tidak dikenal/);
  });
  test("tipe tidak dikenal → error, bukan 0", () => {
    const bad = [
      "", "高_", "D", "SF", "D0", "D01", "X2", "d2", "Ｄ２", "高＿D2",
      "D2_", "D2__S1", "D2-S1", "D2 S1", "D1_D1", "高_高_D2", "D2_高_S1",
    ];
    for (const b of bad) expect(() => parseRoomType(b)).toThrow(/Tipe kamar tidak dikenal/);
  });
});

describe("roomTypeOf", () => {
  test("Kuromon: semua baris tabel, lantai berapa pun", () => {
    expect(roomTypeOf("kuromon", "201")).toEqual(parseRoomType("D2_S1"));
    expect(roomTypeOf("kuromon", "1202")).toEqual(parseRoomType("D3"));
    expect(roomTypeOf("kuromon", "503")).toEqual(parseRoomType("D3_SF1"));
    expect(roomTypeOf("kuromon", "1104")).toEqual(parseRoomType("D2_S1_SF1"));
  });
  test("Shinsaibashi: semua baris tabel (801 = baris nyata 12/14 di SPEC)", () => {
    expect(roomTypeOf("shinsaibashi", "801")).toEqual(parseRoomType("D2"));
    expect(roomTypeOf("shinsaibashi", "1402")).toEqual(parseRoomType("D2"));
    expect(roomTypeOf("shinsaibashi", "303")).toEqual(parseRoomType("S3_SF1"));
  });
  test("nomor kamar tidak dikenal → error", () => {
    expect(() => roomTypeOf("shinsaibashi", "804")).toThrow(/Nomor kamar tidak dikenal/); // Shinsaibashi cuma 01-03
    for (const n of ["805", "800", "80", "12345", "0801", "801号室", "abc", ""]) {
      expect(() => roomTypeOf("kuromon", n)).toThrow(/Nomor kamar tidak dikenal/);
    }
  });
  test("lokasi tidak dikenal → error", () => {
    expect(() => roomTypeOf("namba" as Site, "801")).toThrow(/Lokasi tidak dikenal/);
    expect(() => roomTypeOf("toString" as Site, "801")).toThrow(/Lokasi tidak dikenal/);
  });
});

describe("checkRoom", () => {
  test("cocok (prefix 高_ tidak bikin beda)", () => {
    expect(checkRoom("shinsaibashi", "801", "高_D2")).toEqual({ D: 2, S: 0, SF: 0 });
    expect(checkRoom("kuromon", "1104", "D2_S1_SF1")).toEqual({ D: 2, S: 1, SF: 1 });
  });
  test("beda dengan tabel → error", () => {
    expect(() => checkRoom("kuromon", "801", "D2")).toThrow(/tidak cocok dengan tabel \(D2_S1\)/);
  });
  test("tipe di daftar rusak → error parse", () => {
    expect(() => checkRoom("kuromon", "801", "D2_X1")).toThrow(/Tipe kamar tidak dikenal/);
  });
});
