import { homedir } from "node:os";
import { join } from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright-core";

const LOGIN_TIMEOUT_MS = 20_000;
export const HEADLESS_PROFILE_DIR = process.env.MINPAKU_HEADLESS_PROFILE ?? join(homedir(), ".osaka-control-panel", "minpaku-headless-profile");

export const isLoginPage = (html: string): boolean => /type=["']?password/i.test(html);

export function credentials(): { user: string; pass: string } | undefined {
  const user = process.env.MINPAKU_USER;
  const pass = process.env.MINPAKU_PASS;
  return user && pass ? { user, pass } : undefined;
}

/** Kalau halaman saat ini form login: isi dari env lalu kirim. Captcha/2FA/gagal = error jelas, tanpa retry. */
export async function loginIfNeeded(page: Page): Promise<void> {
  const password = page.locator('input[type="password"]').first();
  if ((await password.count()) === 0) return;
  const creds = credentials();
  if (!creds) throw new Error("Sesi minpakuIN habis dan MINPAKU_USER/MINPAKU_PASS tidak diisi. Login manual atau isi env.");
  if ((await page.locator("iframe[src*='captcha' i], .g-recaptcha, .h-captcha").count()) > 0) {
    throw new Error("Halaman login memakai captcha: auto-login tidak bisa. Login manual (bun run scrape -- --chrome).");
  }
  await page.locator('input[name="email"], input[type="email"]').first().fill(creds.user);
  await password.fill(creds.pass);
  await page.locator('form button[type="submit"]').first().click();
  // SPA: form hilang kalau login sukses (redirect/render ulang). Kalau tidak hilang, ambil teks error dari form.
  const gone = await password.waitFor({ state: "detached", timeout: LOGIN_TIMEOUT_MS }).then(() => true, () => false);
  if (!gone) {
    const shown = ((await page.locator("form").first().innerText().catch(() => "")) || "").replace(/\s+/g, " ").slice(0, 200);
    throw new Error(`Auto-login gagal (form login masih tampil; teks form: "${shown}"). Cek MINPAKU_USER/MINPAKU_PASS atau login manual.`);
  }
  await page.waitForLoadState("networkidle", { timeout: LOGIN_TIMEOUT_MS }).catch(() => undefined);
}

/** Chrome headless sendiri (profil terpisah dari Chrome manual). Login otomatis terjadi di loadHtml. */
export async function launchHeadless(): Promise<{ context: BrowserContext; disconnect: () => Promise<void> }> {
  if (!credentials()) throw new Error("Mode headless butuh MINPAKU_USER dan MINPAKU_PASS.");
  const context = await chromium.launchPersistentContext(HEADLESS_PROFILE_DIR, { headless: true, channel: "chrome" });
  return { context, disconnect: () => context.close() };
}
