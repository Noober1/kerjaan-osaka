# Osaka Control Panel

Monorepo untuk semua pekerjaan Osaka: pemesanan linen, shift kerja, laporan.

## Struktur
- `packages/linen`: kalkulasi kebutuhan pemesanan linen. Spec: `packages/linen/SPEC.md`
- `packages/shift`: jadwal shift
- `packages/report`: laporan
- `apps/`: panel kontrol (rencana: T3 Stack, deploy ke Vercel)

## Stack
- Sekarang: Bun workspaces + TypeScript (strict).
- Rencana: app T3 (Next.js, tRPC, Drizzle) di `apps/web`, database Postgres via Neon (Vercel Marketplace). Detail ditentukan saat scaffolding.
- Scraper minpakuIN berjalan di luar Vercel (lokal atau worker) dan menulis hasil ke database.

## Perintah
- `bun install`
- `bun test`
- `bun run typecheck`

## Catatan
Logika bisnis (jadwal vendor, pemakaian per kamar, order) ditulis sebagai TypeScript murni di `packages/*` dengan unit test.
