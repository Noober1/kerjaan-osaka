import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseMonth } from "./parseMonth";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const jan = fixture("kuromon-2027-01.html");
const dec = fixture("kuromon-2026-12.html");

const sum = (rows: { jumlahKamar: number }[]) => rows.reduce((a, r) => a + r.jumlahKamar, 0);

// Halaman minimal: dipakai untuk kasus yang tidak ada di fixture asli.
const page = (cells: string, status: Record<string, number>) =>
  `<main><div class="p-status-group">${Object.entries(status)
    .map(([l, n]) => `<div class="status-item"><span class="dot"></span>${l}<b>${n}</b></div>`)
    .join("")}</div><div class="p-schedule_month">${cells}</div></main>`;
const cell = (mm: string, dd: string, total: string) =>
  `<div class="day-cell"><span class="day-month">${mm}/</span> <span class="day-date">${dd}</span><span class="stat-total">${total}</span></div>`;
const zeroStatus = { 清掃待ち: 0, 清掃中: 0, 確認待ち: 0, 清掃済: 0 };

describe("parseMonth", () => {
  test("Jan 2027: 31 hari dengan jumlah kamar per tanggal", () => {
    const rows = parseMonth(jan, { year: 2027, month: 1 });
    expect(rows).toHaveLength(31);
    expect(rows[0]).toEqual({ tanggal: "2027-01-01", jumlahKamar: 6 });
    expect(rows[1]).toEqual({ tanggal: "2027-01-02", jumlahKamar: 14 });
    expect(rows[25]).toEqual({ tanggal: "2027-01-26", jumlahKamar: 3 });
  });

  test("total semua hari cocok dengan header (Jan 279, Des 293)", () => {
    expect(sum(parseMonth(jan, { year: 2027, month: 1 }))).toBe(279);
    expect(sum(parseMonth(dec, { year: 2026, month: 12 }))).toBe(293);
  });

  test("placeholder awal bulan tidak menjadi baris", () => {
    const rows = parseMonth(dec, { year: 2026, month: 12 });
    expect(rows).toHaveLength(31);
    expect(rows[0]!.tanggal).toBe("2026-12-01");
  });

  test("全0件 terbaca sebagai 0", () => {
    const html = page(cell("01", "01", "全0件") + cell("01", "02", "全3件"), { ...zeroStatus, 清掃待ち: 3 });
    expect(parseMonth(html, { year: 2027, month: 1 })).toEqual([
      { tanggal: "2027-01-01", jumlahKamar: 0 },
      { tanggal: "2027-01-02", jumlahKamar: 3 },
    ]);
  });

  test("sel bulan lain dilewati", () => {
    const html = page(cell("12", "31", "全9件") + cell("01", "01", "全2件"), { ...zeroStatus, 清掃待ち: 2 });
    expect(parseMonth(html, { year: 2027, month: 1 })).toEqual([{ tanggal: "2027-01-01", jumlahKamar: 2 }]);
  });

  test("halaman login: error minta login ulang", () => {
    expect(() => parseMonth("<main>清掃管理者ページ ログイン</main>", { year: 2027, month: 1 })).toThrow(/login/i);
  });

  test("物件 belum dipilih (tanpa kalender): error", () => {
    const html = "<main><div>物件を選択してください</div></main>";
    expect(() => parseMonth(html, { year: 2027, month: 1 })).toThrow(/物件|house/i);
  });

  test("bulan tanpa sel yang cocok: error, bukan array kosong", () => {
    expect(() => parseMonth(jan, { year: 2027, month: 2 })).toThrow(/tidak ada/i);
  });

  test("angka non-numerik: error", () => {
    const bad = jan.replace("全6件", "全x件");
    expect(() => parseMonth(bad, { year: 2027, month: 1 })).toThrow(/全/);
  });

  test("total tidak cocok dengan header: error", () => {
    const bad = jan.replace("全6件", "全7件");
    expect(() => parseMonth(bad, { year: 2027, month: 1 })).toThrow(/279/);
  });

  test("header status tidak ada: error, cek konsistensi tidak boleh dilewati", () => {
    const html = `<main><div class="p-schedule_month">${cell("01", "01", "全1件")}</div></main>`;
    expect(() => parseMonth(html, { year: 2027, month: 1 })).toThrow(/header/i);
  });
});
