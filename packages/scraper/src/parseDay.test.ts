import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseDay } from "./parseDay";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const d16 = fixture("day-kuromon-2026-12-16.html");
const d15 = fixture("day-kuromon-2026-12-15.html");

const room = (rows: ReturnType<typeof parseDay>, kamar: string) => rows.find((r) => r.kamar === kamar);

describe("parseDay", () => {
  test("16 Des 2026: 13 kamar, baris pertama lengkap", () => {
    const rows = parseDay(d16);
    expect(rows).toHaveLength(13);
    expect(rows[0]).toEqual({
      kamar: "503",
      tipe: "ダブル3_ソファベッド1",
      statusKamar: "CO予定",
      statusBersih: "清掃待ち",
      malamKe: 3,
      malamTotal: 3,
      dewasa: 5,
      anak: 0,
      jamCO: "10:00",
      jamCI: "16:00",
      reportId: 29316175,
    });
  });

  test("nomor kamar full-width jadi angka biasa", () => {
    const rows = parseDay(d16);
    expect(rows.map((r) => r.kamar)).toEqual(
      ["503", "704", "1101", "1102", "1202", "1203", "602", "1001", "504", "1002", "203", "301", "502"],
    );
  });

  test("tanpa check-in hari itu (CI -): jamCI null; 10/10泊 terbaca", () => {
    const r = room(parseDay(d16), "1102")!;
    expect(r.tipe).toBe("ダブル3");
    expect(r.malamTotal).toBe(10);
    expect(r.jamCI).toBeNull();
  });

  test("15 Des 2026: 8 kamar, status CO済 dan jam C/I tidak bulat", () => {
    const rows = parseDay(d15);
    expect(rows).toHaveLength(8);
    expect(room(rows, "1103")).toMatchObject({ statusKamar: "CO済", jamCI: "13:02", dewasa: 4 });
  });

  test("jumlah baris cocok dengan header; baris hilang: error", () => {
    const bad = d16.replace(/<tr class="row-assigned">.*?<\/tr>/s, "");
    expect(() => parseDay(bad)).toThrow(/13/);
  });

  test("hari tanpa kamar (header semua 0): array kosong", () => {
    const zero = ["清掃待ち", "清掃中", "確認待ち", "清掃済"]
      .map((l) => `<div class="status-item"><span class="dot"></span>${l}<b>0</b></div>`)
      .join("");
    expect(parseDay(`<main>${zero}</main>`)).toEqual([]);
  });

  test("halaman login: error minta login ulang", () => {
    expect(() => parseDay("<main>清掃管理者ページ ログイン</main>")).toThrow(/login/i);
  });

  test("tanpa header status: error", () => {
    expect(() => parseDay("<main><div>kosong</div></main>")).toThrow(/header/i);
  });

  test("物件 belum dipilih (header ada, tabel tidak): error, bukan array kosong", () => {
    const html = `<main>${["清掃待ち", "清掃中", "確認待ち", "清掃済"]
      .map((l, i) => `<div class="status-item"><span class="dot"></span>${l}<b>${i === 0 ? 572 : 0}</b></div>`)
      .join("")}</main>`;
    expect(() => parseDay(html)).toThrow(/572/);
  });

  test("baris tanpa nomor kamar dan tipe (belum ditetapkan): kamar dan tipe null, data lain tetap", () => {
    const html = d16
      .replace(/(class="room-number[^"]*">)\s*ROOM #５０３\s*(<)/, "$1 $2")
      .replace("<div class=\"room-type\">ダブル3_ソファベッド1</div>", "<div class=\"room-type\"></div>");
    const rows = parseDay(html);
    expect(rows).toHaveLength(13);
    expect(rows[0]).toMatchObject({ kamar: null, tipe: null, malamTotal: 3, dewasa: 5, reportId: 29316175 });
  });

  test("struktur tanpa elemen nomor kamar sama sekali: error", () => {
    const bad = d16.replace(/class="room-number[^"]*"/, 'class="nomor"');
    expect(() => parseDay(bad)).toThrow(/struktur/i);
  });

  test("baris tanpa 泊: error menyebut kamar", () => {
    const bad = d16.replace("<span>3/3泊</span>", "<span>-</span>");
    expect(() => parseDay(bad)).toThrow(/503/);
  });
});
