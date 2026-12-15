import { spawn } from "node:child_process";
import { parseArgs } from "node:util";
import { CDP_PORT, DEFAULT_PROFILE_DIR, connectChrome, scrapeMonth } from "./scrapeMonth";

const USAGE = `Pakai:
  bun run scrape -- --chrome                        buka Chrome (port ${CDP_PORT}); login manual, biarkan tetap terbuka
  bun run scrape -- --house 3740 --month 2027-01    cetak JSON jumlah kamar per hari`;

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(1);
}

const { values } = parseArgs({
  options: { house: { type: "string" }, month: { type: "string" }, chrome: { type: "boolean" } },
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

const houseId = Number(values.house);
const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(values.month ?? "");
if (!Number.isInteger(houseId) || houseId <= 0) fail("--house harus angka house_id, contoh 3740.");
if (!match) fail("--month harus format YYYY-MM, contoh 2027-01.");

try {
  const { context, disconnect } = await connectChrome();
  try {
    const rows = await scrapeMonth(context, houseId, { year: Number(match[1]), month: Number(match[2]) });
    console.log(JSON.stringify(rows, null, 2));
  } finally {
    await disconnect();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
