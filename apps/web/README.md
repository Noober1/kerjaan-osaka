# @osaka/web

Next.js panel, jalan lokal di PC kantor dengan SQLite (bun:sqlite). Wajib dijalankan lewat Bun (`bun --bun`), bukan Node.

## Setup
1. `bun install` di root.
2. Di `apps/web`: `cp .env.example .env.local`, isi `PANEL_PASSWORD`. Untuk "Sync data" isi juga `MINPAKU_USER`, `MINPAKU_PASS`, `MINPAKU_HEADLESS=1` (lihat `.env.example`).
3. `bun run dev` (atau `bun run build && bun run start`). DB dibuat otomatis di `data/osaka.db` dan migrasi jalan saat pertama dipakai.
4. Ubah schema: edit `src/db/schema.ts`, lalu `bun run db:generate` dan commit folder `drizzle/`.
5. Hanya bila `MINPAKU_HEADLESS` tidak diisi: "Sync data" butuh Chrome login minpakuIN (`bun run scrape -- --chrome` di packages/scraper). Chrome harus di PC yang sama.
6. Backup = salin file `data/osaka.db`.

Decisions: `plans/decisions-web.md`.

## Deploy ke PC kantor (folder mandiri)
- **Build** (di mesin dev, perlu internet): `bun run package` di `apps/web` -> folder `apps/web/dist` (berisi `bun.exe`, server Next, migrasi, `start.cmd`). Salin seluruh folder ke PC kantor.
- **Jalankan**: buat `dist/.env.local` berisi `PANEL_PASSWORD=...` (wajib; tanpa itu server menjawab 503) dan `MINPAKU_USER=...`, `MINPAKU_PASS=...`, `MINPAKU_HEADLESS=1` (wajib di install pertama, tanpa itu "Sync data" gagal). Hindari `!`, `%`, dan tanda kutip di nilai (parsing `.cmd`), lalu klik `start.cmd`. Default port 3000 (`PORT`), DB di `dist/data/osaka.db` (`DB_FILE`). Default hanya listen di `127.0.0.1` (PC itu sendiri): buka `http://127.0.0.1:3000`, user bebas, password = PANEL_PASSWORD.
- **Akses LAN (opsional)**: set `HOSTNAME=0.0.0.0` sebelum `start.cmd`. Basic auth lewat HTTP polos tidak terenkripsi (password terlihat di jaringan), jadi JANGAN buka ke LAN tanpa TLS (reverse proxy HTTPS / VPN).
- **Update**: build ulang, ganti folder `dist` lama dengan yang baru tapi pertahankan folder `data/` (dan `.env.local`). Migrasi otomatis.
- **Backup**: salin `data/osaka.db` (hentikan server dulu, atau salin saat idle).
- Detail keputusan dan yang belum diuji: `plans/decisions-deploy.md`.
