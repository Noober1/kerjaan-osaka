import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseDay } from "./parseDay";
import { toSyncRows } from "./toSyncRows";

const d16 = readFileSync(new URL("./fixtures/day-kuromon-2026-12-16.html", import.meta.url), "utf8");
const DATE = "2026-12-16";

describe("toSyncRows", () => {
  test("Kuromon 16 Des: 13 baris SyncRow, semua tipe cocok dengan tabel nomor kamar", () => {
    const { rows, unassigned } = toSyncRows("kuromon", DATE, parseDay(d16));
    expect(rows).toHaveLength(13);
    expect(unassigned).toEqual([]);
    expect(rows[0]).toEqual({ site: "kuromon", date: DATE, room: "503" });
  });

  test("guests dan nights tidak diisi: data di daftar 日 milik tamu yang check-out, bukan booking berikutnya", () => {
    const { rows } = toSyncRows("kuromon", DATE, parseDay(d16));
    for (const r of rows) {
      expect(r).not.toHaveProperty("guests");
      expect(r).not.toHaveProperty("nights");
    }
  });

  test("dengan booking berikutnya (detail): guests dan nights diisi dari 次チェックイン", () => {
    const next = new Map([[29316175, { checkIn: "2026-12-16", checkOut: "2026-12-19", nights: 3, guests: 5 }]]);
    const { rows } = toSyncRows("kuromon", DATE, parseDay(d16), next);
    expect(rows[0]).toEqual({ site: "kuromon", date: DATE, room: "503", guests: 5, nights: 3 });
    expect(rows[1]).not.toHaveProperty("guests");
  });

  test("tanpa booking berikutnya (null di peta): guests dan nights kosong → kapasitas ranjang", () => {
    const next = new Map([[29316175, null]]);
    const { rows } = toSyncRows("kuromon", DATE, parseDay(d16), next);
    expect(rows[0]).toEqual({ site: "kuromon", date: DATE, room: "503" });
  });

  test("baris tanpa nomor kamar masuk unassigned, bukan SyncRow", () => {
    const html = d16
      .replace(/(class="room-number[^"]*">)\s*ROOM #５０３\s*(<)/, "$1 $2")
      .replace('<div class="room-type">ダブル3_ソファベッド1</div>', '<div class="room-type"></div>');
    const { rows, unassigned } = toSyncRows("kuromon", DATE, parseDay(html));
    expect(rows).toHaveLength(12);
    expect(rows.some((r) => r.room === "503")).toBe(false);
    expect(unassigned).toHaveLength(1);
    expect(unassigned[0]).toMatchObject({ kamar: null, malamTotal: 3, dewasa: 5, reportId: 29316175 });
  });

  test("tipe di daftar beda dengan tabel nomor kamar: error", () => {
    const bad = d16.replace("ダブル3_ソファベッド1", "ダブル2");
    expect(() => toSyncRows("kuromon", DATE, parseDay(bad))).toThrow(/tidak cocok dengan tabel/);
  });

  test("lokasi salah (tabel Shinsaibashi tidak cocok dengan kamar Kuromon): error", () => {
    expect(() => toSyncRows("shinsaibashi", DATE, parseDay(d16))).toThrow(/tidak cocok|tidak dikenal/);
  });

  test("kamar ada tapi tipe kosong: error", () => {
    const rows = parseDay(d16).map((r, i) => (i === 0 ? { ...r, tipe: null } : r));
    expect(() => toSyncRows("kuromon", DATE, rows)).toThrow(/503/);
  });

  test("nomor kamar dua kali di hari yang sama (entri ganda di situs): satu SyncRow, sisanya di duplicates", () => {
    const [first, ...rest] = parseDay(d16);
    const twin = { ...first!, reportId: first!.reportId + 1 };
    const { rows, duplicates } = toSyncRows("kuromon", DATE, [first!, twin, ...rest]);
    expect(rows).toHaveLength(13);
    expect(rows.filter((r) => r.room === "503")).toHaveLength(1);
    expect(duplicates).toEqual([twin]);
  });

  test("kembaran dengan tipe beda dari tabel tetap error (divalidasi per baris)", () => {
    const [first, ...rest] = parseDay(d16);
    const bad = { ...first!, tipe: "ダブル2", reportId: 1 };
    expect(() => toSyncRows("kuromon", DATE, [first!, bad, ...rest])).toThrow(/tidak cocok dengan tabel/);
  });
});
