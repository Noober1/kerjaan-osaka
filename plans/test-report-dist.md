# Test report: packaged dist (apps/web/dist)

Date: 2026-12-16. Run via `dist\start.cmd` with env `DB_FILE` (temp dir), `PANEL_PASSWORD` (test value), `PORT=3200`. start.cmd already honors `PORT`, `DB_FILE`, so `scripts/package.ts` needed no change.

| # | Check | Result |
|---|-------|--------|
| 1 | `bun run package` fresh build | PASS (next build ok, hoisted prod install, `dist ready`) |
| 2 | Server boots from start.cmd on PORT 3200 | PASS ("Ready", listens on 3200) |
| 3 | No auth -> 401 | PASS |
| 4 | Wrong password -> 401 | PASS |
| 5 | Basic auth correct -> 200 | PASS (page ~29 KB) |
| 6 | HTML sections: Sync data button, order tables, override form + "Simpan override", buffer form + "Simpan buffer", manual unassigned forms (`m-<site>`, "Tambah"), holiday form ("Hari libur vendor") | PASS (forms for kuromon + shinsaibashi; ICROSS/Hikari) |
| 7 | Static `/_next/static/chunks/*.js` and `*.css` -> 200 | PASS (all 7 assets) |
| 8 | DB file + migrations created | PASS (tables: `__drizzle_migrations`, buffer_settings, manual_unassigned, overrides, sync_snapshots, vendor_holidays, sqlite_sequence; 1 migration row) |
| 9 | Restart keeps data | PASS (inserted vendor_holidays row, restarted, row still present and rendered in page; migrations not re-applied) |
| 10 | Dist can load scraper deps | PASS (`node_modules/playwright-core` present in dist; import from dist `bun.exe` works; referenced by server chunk) |
| 11 | Env inheritance for MINPAKU_USER/PASS | PASS (dist bun with `--env-file=<root>/.env.local` sees both set; values never printed) |
| 12 | Trigger Sync server action | NOT RUN (manual) |
| 13 | Processes stopped by PID, port 3200 free | PASS |

## Notes
- Sync not triggered: it performs a real login to minpakuIN using the credentials (headless Chrome, `channel: "chrome"`, needs Chrome installed) and needs a Next-Action id; left as manual step.
- Credentials in dist: `start.cmd` loads `dist/.env.local` (KEY=VALUE per line, no quotes). For Sync put `MINPAKU_USER`, `MINPAKU_PASS` (and optional `MINPAKU_HEADLESS=1`) there. README only mentions `PANEL_PASSWORD`; README line 5 mentions Chrome CDP login. Not edited.
- Minor: `start.cmd` `.env.local` loop splits on `=` first token, so values with `=` are kept (tokens=1*), but values with `!`/`%` may be mangled by cmd.
- Default `HOSTNAME=0.0.0.0` binds all interfaces (intended for office LAN; Basic auth over plain HTTP).
- Manual Sync check: create `dist/.env.local` with the three vars, run `start.cmd`, click "Sync data", confirm snapshot appears.

## Bugs found
None in dist. No files in scripts/ or README edited.
