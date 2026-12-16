# @osaka/web

Next.js panel, jalan lokal di PC kantor dengan SQLite (bun:sqlite). Wajib dijalankan lewat Bun (`bun --bun`), bukan Node.

## Setup
1. `bun install` di root.
2. Di `apps/web`: `cp .env.example .env.local`, isi `PANEL_PASSWORD`.
3. `bun run dev` (atau `bun run build && bun run start`). DB dibuat otomatis di `data/osaka.db` dan migrasi jalan saat pertama dipakai.
4. Ubah schema: edit `src/db/schema.ts`, lalu `bun run db:generate` dan commit folder `drizzle/`.
5. "Sync data" butuh Chrome login minpakuIN (`bun run scrape -- --chrome` di packages/scraper). Chrome harus di PC yang sama.
6. Backup = salin file `data/osaka.db`.

Decisions: `plans/decisions-web.md`.
