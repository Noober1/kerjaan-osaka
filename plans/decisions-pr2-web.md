# PR #2 web review fixes

- start.cmd default `HOSTNAME=127.0.0.1`; LAN is opt-in via env, README warns Basic auth over HTTP needs TLS.
- Auth moved to `src/lib/basic-auth.ts` (`checkBasicAuth`): UTF-8 decode, try/catch -> 401, sha256 + `timingSafeEqual`.
- addUnassigned/addHoliday/deleteHoliday validate site, real calendar date (`isRealIsoDate`, rejects 2026-02-30) and vendor name; errors via `back({error})`.
- saveOverride now rejects when no sync snapshot exists ("Sync dulu"). This reverses the old behaviour in plans/test-report-ui.md ("Override without snapshot: saved, original null"); no automated test covered it. `overrideView` still handles `original: null` rows (legacy data).
- sync-button: checks `r.ok` and numeric `maxId`; on failure shows "Progres tidak tersedia" and logs via console.warn (no silent catch).
- Removed dead `process.env.VERCEL` branch in syncData.
