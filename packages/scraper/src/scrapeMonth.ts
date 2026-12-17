import { homedir } from "node:os";
import { join } from "node:path";
import { chromium, type BrowserContext } from "playwright-core";
import type { IsoDate } from "@osaka/linen";
import { isLoginPage, loginIfNeeded, launchHeadless } from "./login";
import { parseDay, type RoomDay } from "./parseDay";
import { parseMonth, type DayCount, type MonthRef } from "./parseMonth";

const BASE_URL = "https://connect.hotelsmart.jp/cleaner/";
const PAGE_TIMEOUT_MS = 20_000;

// Profil Chrome (cookie login) disimpan di luar repo.
export const DEFAULT_PROFILE_DIR = process.env.MINPAKU_PROFILE ?? join(homedir(), ".osaka-control-panel", "minpaku-profile");

/** Jeda minimum antar pemuatan halaman (ms). MINPAKU_DELAY_MS, default 1000, 0 = tanpa jeda. */
export const DEFAULT_DELAY_MS = 1000;

export function parseDelayMs(raw: string | undefined): number {
  const n = raw === undefined || raw.trim() === "" ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_DELAY_MS;
}

/** Sisa waktu tunggu supaya jarak antar load >= delayMs. `lastAt` null = belum pernah load. */
export function remainingDelay(lastAt: number | null, now: number, delayMs: number): number {
  return lastAt === null ? 0 : Math.max(0, lastAt + delayMs - now);
}

let lastLoadAt: number | null = null;

export const CDP_PORT = Number(process.env.MINPAKU_CDP_PORT ?? 9222);

// Sesi minpakuIN = session cookie: hilang kalau Chrome ditutup. Jadi scraper menyambung ke Chrome
// yang dibiarkan terbuka (bun run scrape -- --chrome), bukan meluncurkan Chrome sendiri.
export async function connectChrome(port = CDP_PORT): Promise<{ context: BrowserContext; disconnect: () => Promise<void> }> {
  if (process.env.MINPAKU_HEADLESS === "1") return launchHeadless();
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => {
    throw new Error(`Chrome belum jalan di port ${port}. Jalankan: bun run scrape -- --chrome (lalu login).`);
  });
  const context = browser.contexts()[0];
  if (!context) throw new Error("Chrome tersambung tapi tidak punya konteks browser.");
  return { context, disconnect: () => browser.close() };
}

export function monthUrl(houseId: number, { year, month }: MonthRef): string {
  const date = `${year}-${String(month).padStart(2, "0")}-01`;
  return `${BASE_URL}?date=${date}&type=month&house_id=${houseId}`;
}

export function dayUrl(houseId: number, date: IsoDate): string {
  return `${BASE_URL}?date=${date}&type=day&house_id=${houseId}`;
}

export function reportUrl(reportId: number): string {
  return `${BASE_URL}report/${reportId}`;
}

/** Tanggal kalender nyata (tolak 2026-02-31): round-trip lewat Date UTC. */
export function isRealDate(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Halaman login yang terbaca sebagai hari kosong = data salah diam-diam, jadi gagal keras. */
export function assertNotLoginPage(html: string, url: string): void {
  if (isLoginPage(html)) throw new Error(`Masih di halaman login setelah buka ${url}. Login manual atau cek MINPAKU_USER/MINPAKU_PASS.`);
}

/**
 * readySelector wajib muncul kecuali required=false. Tampilan 日 tanpa kamar sah tidak punya `.status-item`
 * (tak ada container yang pasti ada di fixture), jadi untuk itu cukup pastikan bukan halaman login.
 */
export async function loadHtml(context: BrowserContext, url: string, readySelector: string, required = true): Promise<string> {
  const wait = remainingDelay(lastLoadAt, Date.now(), parseDelayMs(process.env.MINPAKU_DELAY_MS));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: PAGE_TIMEOUT_MS });
    if (await page.locator('input[type="password"]').count()) {
      await loginIfNeeded(page);
      await page.goto(url, { waitUntil: "networkidle", timeout: PAGE_TIMEOUT_MS });
    }
    const found = await page.waitForSelector(readySelector, { timeout: PAGE_TIMEOUT_MS }).then(() => true, () => false);
    const html = await page.content();
    assertNotLoginPage(html, url);
    if (!found && required) throw new Error(`Elemen "${readySelector}" tidak muncul dalam ${PAGE_TIMEOUT_MS}ms di ${url}.`);
    return html;
  } finally {
    lastLoadAt = Date.now();
    await page.close().catch(() => undefined); // jangan sampai error close menutupi error asli
  }
}

/** Buka tampilan 月 satu hotel dan parse jumlah kamar per hari. Gagal keras kalau login habis. */
export async function scrapeMonth(context: BrowserContext, houseId: number, ref: MonthRef): Promise<DayCount[]> {
  return parseMonth(await loadHtml(context, monthUrl(houseId, ref), ".day-cell"), ref);
}

/** Buka tampilan 日 satu hotel dan parse daftar kamar (nomor, tipe, tamu, malam, jam). */
export async function scrapeDay(context: BrowserContext, houseId: number, date: IsoDate): Promise<RoomDay[]> {
  return parseDay(await loadHtml(context, dayUrl(houseId, date), ".status-item", false));
}
