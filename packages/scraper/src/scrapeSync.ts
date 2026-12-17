import type { IsoDate, Site } from "@osaka/linen";
import type { BrowserContext } from "playwright-core";
import { HOUSES } from "./houses";
import type { RoomDay } from "./parseDay";
import { parseReport, type NextStay, type ReportInfo } from "./parseReport";
import { loadHtml, reportUrl, scrapeDay } from "./scrapeMonth";
import { toSyncRows, type SyncDay } from "./toSyncRows";

/** Buka halaman detail satu kamar (/cleaner/report/<id>). */
export async function scrapeReport(context: BrowserContext, reportId: number, date: IsoDate): Promise<ReportInfo> {
  return parseReport(await loadHtml(context, reportUrl(reportId), ".p-cleaning-report"), date);
}

/**
 * Satu hari satu lokasi → SyncRow lengkap dengan guests/nights booking berikutnya.
 * Satu halaman detail per kamar, berurutan (hari biasa 5-14 kamar). Nomor kamar di detail harus sama dengan daftar.
 */
export async function scrapeSyncDay(context: BrowserContext, site: Site, date: IsoDate): Promise<SyncDay> {
  const days = await scrapeDay(context, HOUSES[site], date);
  return buildSyncDay(site, date, days, (reportId) => scrapeReport(context, reportId, date));
}

/** Inti scrapeSyncDay tanpa browser: `fetchReport` disuntik supaya bisa dites. */
export async function buildSyncDay(
  site: Site,
  date: IsoDate,
  days: readonly RoomDay[],
  fetchReport: (reportId: number) => Promise<ReportInfo>,
): Promise<SyncDay> {
  const next = new Map<number, NextStay | null>();
  const warnings: string[] = [];
  for (const day of days) {
    if (day.kamar === null) continue;
    const report = await fetchReport(day.reportId);
    if (report.kamar !== day.kamar) {
      throw new Error(`Laporan ${day.reportId}: kamar ${report.kamar ?? "未定"} tidak sama dengan daftar (${day.kamar}).`);
    }
    next.set(day.reportId, report.next);
    if (report.warning) warnings.push(`kamar ${day.kamar} ${date}: ${report.warning}`);
  }
  return { ...toSyncRows(site, date, days, next), warnings };
}
