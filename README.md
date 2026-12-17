# Osaka Control Panel

Monorepo untuk semua pekerjaan Osaka: pemesanan linen, shift kerja, laporan.

## Struktur
- `packages/linen`: kalkulasi kebutuhan pemesanan linen. Spec: `packages/linen/SPEC.md`
- `packages/shift`: jadwal shift
- `packages/report`: laporan
- `packages/scraper`: scraper minpakuIN (baca saja, lokal)
- `apps/web`: panel kontrol (Next.js), jalan di PC kantor. Lihat `apps/web/README.md`

## Stack
- Sekarang: Bun workspaces + TypeScript (strict).
- Panel: Next.js + Drizzle + `bun:sqlite` di `apps/web` (DB lokal `data/osaka.db`), deploy lokal di PC kantor. Detail di `apps/web/README.md`.
- Scraper minpakuIN dijalankan dari panel di PC yang sama (Chrome login lokal).
- `@osaka/shift` dan `@osaka/report` belum disambungkan ke panel.

## Perintah
- `bun install`
- `bun test`
- `bun run typecheck`
- `bun run scrape`: jalankan scraper (`packages/scraper/src/cli.ts`)
- `bun run order`: hitung order dari CLI (`packages/scraper/src/orderCli.ts`)

## Catatan
Logika bisnis (jadwal vendor, pemakaian per kamar, order) ditulis sebagai TypeScript murni di `packages/*` dengan unit test.
