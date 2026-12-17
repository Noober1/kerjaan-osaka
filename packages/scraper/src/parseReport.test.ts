import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseReport } from "./parseReport";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const sameDay = fixture("report-kuromon-503-next-same-day.html");
const later = fixture("report-kuromon-1102-next-later.html");
const unassigned = fixture("report-unassigned.html");

describe("parseReport", () => {
  test("kamar 503: booking berikutnya check-in hari itu, 3 malam, 5 orang", () => {
    expect(parseReport(sameDay, "2026-12-16")).toEqual({
      kamar: "503",
      next: { checkIn: "2026-12-16", checkOut: "2026-12-19", nights: 3, guests: 5 },
    });
  });

  test("kamar 1102: check-in berikutnya baru 18 Des (hari ini OUT→空), 5 malam, 4 orang", () => {
    expect(parseReport(later, "2026-12-16")).toEqual({
      kamar: "1102",
      next: { checkIn: "2026-12-18", checkOut: "2026-12-23", nights: 5, guests: 4 },
    });
  });

  test("booking belum ditetapkan ke kamar (未定): kamar null, tanpa booking berikutnya", () => {
    expect(parseReport(unassigned, "2026-12-25")).toEqual({ kamar: null, next: null });
  });

  test("kamar ada tapi tanpa blok 次チェックイン: next null", () => {
    const html = sameDay.replace(/<h3 class="mt_30px">次チェックイン情報<\/h3>.*?<\/section>/s, "</section>");
    expect(html).not.toContain("次チェックイン");
    expect(parseReport(html, "2026-12-16")).toEqual({ kamar: "503", next: null });
  });

  test("spasi non-breaking di 利用期間 (halaman asli) terbaca sama", () => {
    const html = sameDay.replace("12/16 16:00 ~ 12/19 10:00", "12/16 16:00 ~ 12/19 10:00");
    expect(html).toContain(" ");
    expect(parseReport(html, "2026-12-16").next).toMatchObject({ checkIn: "2026-12-16", nights: 3, guests: 5 });
  });

  test("lewat pergantian tahun: check-out 1/2 setelah check-in 12/30", () => {
    const html = sameDay.replace("12/16 16:00 ~ 12/19 10:00", "12/30 16:00 ~ 1/2 10:00");
    expect(parseReport(html, "2026-12-30").next).toEqual({
      checkIn: "2026-12-30",
      checkOut: "2027-01-02",
      nights: 3,
      guests: 5,
    });
  });

  test("check-in di tahun berikutnya dari tanggal pembersihan (1/2 setelah 12/31)", () => {
    const html = sameDay.replace("12/16 16:00 ~ 12/19 10:00", "1/2 16:00 ~ 1/5 10:00");
    expect(parseReport(html, "2026-12-31").next).toMatchObject({ checkIn: "2027-01-02", checkOut: "2027-01-05", nights: 3 });
  });

  test("halaman login: error minta login ulang", () => {
    expect(() => parseReport("<main>清掃管理者ページ ログイン</main>", "2026-12-16")).toThrow(/login/i);
  });

  test("bukan halaman laporan: error", () => {
    expect(() => parseReport("<main>lain</main>", "2026-12-16")).toThrow(/laporan/i);
  });

  test("blok 次チェックイン ada tapi 人数 hilang: next null + warning, bukan 0 dan bukan throw", () => {
    const html = sameDay.replace(/(次チェックイン情報.*?)<td class="c-table_item">人数<\/td>/s, '$1<td class="c-table_item">x</td>');
    const r = parseReport(html, "2026-12-16");
    expect(r).toMatchObject({ kamar: "503", next: null });
    expect(r.warning).toMatch(/人数/);
  });

  test("blok 次チェックイン ada tapi 利用期間 rusak: next null + warning", () => {
    const html = sameDay.replace("12/16 16:00 ~ 12/19 10:00", "belum ditentukan");
    const r = parseReport(html, "2026-12-16");
    expect(r).toMatchObject({ kamar: "503", next: null });
    expect(r.warning).toMatch(/利用期間/);
  });

  test("blok 次チェックイン kosong (tanpa tabel): next null + warning", () => {
    const html = sameDay.replace(/(次チェックイン情報<\/h3>).*?<\/section>/s, "$1</section>");
    expect(parseReport(html, "2026-12-16").warning).toBeTruthy();
  });

  test("tanpa blok sama sekali: next null TANPA warning", () => {
    const html = sameDay.replace(/<h3 class="mt_30px">次チェックイン情報<\/h3>.*?<\/section>/s, "</section>");
    expect(parseReport(html, "2026-12-16").warning).toBeUndefined();
  });
});
