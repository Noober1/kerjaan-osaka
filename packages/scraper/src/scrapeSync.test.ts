import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseDay } from "./parseDay";
import type { ReportInfo } from "./parseReport";
import { buildSyncDay } from "./scrapeSync";

const DATE = "2026-12-16";
const days = parseDay(readFileSync(new URL("./fixtures/day-kuromon-2026-12-16.html", import.meta.url), "utf8"));

describe("buildSyncDay", () => {
  test("warning laporan masuk SyncDay.warnings berformat 'kamar X date: alasan', kamar tetap jadi row tanpa guests", async () => {
    const [first, ...rest] = days;
    const fetchReport = async (id: number): Promise<ReportInfo> =>
      id === first!.reportId
        ? { kamar: first!.kamar, next: null, warning: "次チェックイン tak terbaca" }
        : { kamar: days.find((d) => d.reportId === id)!.kamar, next: null };
    const out = await buildSyncDay("kuromon", DATE, days, fetchReport);
    expect(out.warnings).toEqual([`kamar ${first!.kamar} ${DATE}: 次チェックイン tak terbaca`]);
    expect(out.rows).toHaveLength(rest.length + 1);
    expect(out.rows[0]).toEqual({ site: "kuromon", date: DATE, room: first!.kamar! });
  });

  test("tanpa warning: warnings kosong", async () => {
    const out = await buildSyncDay("kuromon", DATE, days, async (id) => ({ kamar: days.find((d) => d.reportId === id)!.kamar, next: null }));
    expect(out.warnings).toEqual([]);
  });
});
