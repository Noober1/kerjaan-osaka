# UI test report (apps/web, dev server :3100, temp DB, PANEL_PASSWORD unset)

Method: real browser (Browser pane), forms driven via DOM events, DB checked with bun:sqlite. Seeded 12 snapshots
(Kuromon 503, Shinsaibashi 801 for 2026-12-17..21; two snapshots on 12-21 for diff; unassigned on kuromon 12-17;
duplicate on shinsaibashi 12-18). orderDate 2026-12-16. "Sync data" NOT clicked, only confirmed rendered.

| Feature | Result |
|---|---|
| Window/plan header (ICROSS 納品 12-18, Hikari 12-20) | PASS |
| Vendor holiday add (ICROSS 12-18 -> delivery moves to 12-21, window 5+1, "Data belum ada 12-22" shown) | PASS |
| Vendor holiday delete (DB row removed) | PASS |
| Manual unassigned: valid add (501 + type) | PASS |
| Manual: wrong type (503 "ダブル2") -> error "tidak cocok dengan tabel (D3_SF1)" | PASS |
| Manual: guests without nights -> "泊数 wajib..." | PASS |
| Manual: unknown room 999, nights 0, guests -1, guests 1.5 | PASS (errors, nothing saved) |
| Manual: upsert same site/date/room (no duplicate row) | PASS |
| Manual: collision with sync room -> warning, sync wins | PASS |
| Manual: usage reflected in order (hand-checked: bath 12-17 = 2+8+10) | PASS |
| Manual: delete button | FAIL -> FIXED (see below) |
| Override: empty / unknown room / nights 0 / guests 100 -> errors | PASS |
| Override create with snapshot (original {2,1} stored), order recalculated (bath stock 4 -> 14) | PASS |
| Override edit via "ubah" (form prefilled, upsert same row), cleaned=false excludes room (bath stock 2) | PASS |
| Override without snapshot (date 12-30): saved, original null, "(kamar tidak ada di sync)" | PASS |
| Override stale warning after newer sync changes the row | PASS |
| Override delete button | FAIL -> FIXED (same root cause) |
| Buffer per site: Kuromon bath 50%, face 20%, Hikari sheetDouble 50%, pillow 10%, nukiage 25%, mult 2 -> ICROSS 20/20/30, Hikari 30/40/40 (hand-computed, matches; multiplier only on 3+ stock-day Hikari window) | PASS |
| Buffer invalid (2000, -5, mult 0.5, mult 11) -> errors; Shinsaibashi unaffected | PASS |
| Stock/bag inputs + Hitung; TSV textarea "30\n20\n30\n7" matches table (read-only textarea, no copy button) | PASS |
| Invalid stock (-1, 2.5) / bag 1.5 -> error per section | PASS |
| Duplicates warning, unassigned warning | PASS |
| Sync diff (+/-/~ lists and counts, two snapshots) | PASS |
| Sync data button renders (not clicked) | PASS |

## Failure fixed
Delete buttons for manual entries and overrides (`<button formAction={fn} name="id" value=...>` inside the GET form)
did nothing: React drops the submitter name/value for function formActions, so `id` was missing and
`Number("")` = 0 deleted no row, silently. Fix: each row gets its own hidden `<form id="dm-N"|"do-N">` outside the
GET form (`DeleteForm` in src/app/page.tsx), button uses `form=`. Actions now validate the id with `parseRowId`
(src/lib/inputs.ts, unit-tested in inputs.test.ts) and show an error instead of silently doing nothing.
Verified in browser: 3 manual + 2 override rows deleted, DB empty.

## Observations (not fixed)
- addHoliday does not validate `vendor` server-side (crafted POST could insert an unknown vendor).
- Manual entries for dates without a snapshot are listed but have no effect until synced.
- Invalid `?orderDate=` shows only an error, no date form to recover.
- `next dev` generated apps/web/AGENTS.md (removed).
