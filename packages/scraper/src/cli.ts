import { spawn } from "node:child_process";
import { parseArgs } from "node:util";
import type { Site } from "@osaka/linen";
import { HOUSES } from "./houses";
import { CDP_PORT, DEFAULT_PROFILE_DIR, connectChrome, isRealDate, scrapeDay, scrapeMonth } from "./scrapeMonth";
import { scrapeSyncDay } from "./scrapeSync";

const USAGE = `Pakai:
  bun run scrape -- --chrome                              buka Chrome (port ${CDP_PORT}); login manual, biarkan tetap terbuka
  bun run scrape -- --site kuromon --month 2027-01        jumlah kamar per hari (tampilan 月)
  bun run scrape -- --site shinsaibashi --date 2026-12-16 daftar kamar hari itu (tampilan 日)
  bun run scrape -- --site kuromon --date 2026-12-16 --sync   SyncRow lengkap (guests/nights dari halaman detail)
  (ganti --site dengan --house <house_id> kalau perlu)  site: ${Object.keys(HOUSES).join(", ")}`;

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    site: { type: "string" },
    house: { type: "string" },
    month: { type: "string" },
    date: { type: "string" },
    chrome: { type: "boolean" },
    sync: { type: "boolean" },
  },
});

if (values.chrome) {
  // "start" memakai App Paths Windows, jadi tidak perlu path chrome.exe.
  spawn(
    "cmd",
    ["/c", "start", "", "chrome", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${DEFAULT_PROFILE_DIR}`, "https://connect.hotelsmart.jp/cleaner/"],
    { detached: true, stdio: "ignore" },
  ).unref();
  console.error("Chrome dibuka. Login lalu biarkan jendelanya terbuka selama scraping.");
  process.exit(0);
}

function resolveHouse(): number {
  if (values.site !== undefined) {
    const id = Object.hasOwn(HOUSES, values.site) ? HOUSES[values.site as keyof typeof HOUSES] : undefined;
    if (id === undefined) fail(`--site tidak dikenal: "${values.site}".`);
    return id;
  }
  const id = Number(values.house);
  if (!Number.isInteger(id) || id <= 0) fail("Beri --site <nama> atau --house <house_id>.");
  return id;
}

const houseId = resolveHouse();
const month = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(values.month ?? "");
const date = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(values.date ?? "")?.[0];
if (values.date !== undefined && (!date || !isRealDate(date))) fail(`--date bukan tanggal nyata: "${values.date}".`);
if (!month === !date) fail("Beri tepat satu: --month YYYY-MM atau --date YYYY-MM-DD.");
if (values.sync && (!date || values.site === undefined)) fail("--sync butuh --site dan --date.");
const site = values.site as Site | undefined;

try {
  const { context, disconnect } = await connectChrome();
  try {
    const result = values.sync
      ? await scrapeSyncDay(context, site!, date!)
      : date
        ? await scrapeDay(context, houseId, date)
        : await scrapeMonth(context, houseId, { year: Number(month![1]), month: Number(month![2]) });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await disconnect();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
