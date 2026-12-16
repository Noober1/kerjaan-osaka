# Decisions: deploy ke PC kantor

## Pilihan
- **Next `output: "standalone"` + `bun.exe` disalin ke folder `dist/`** (`bun run package` di apps/web). Satu folder, tanpa install Bun/Node di PC target.
- Ditolak: `bun build --compile` membungkus Next. Next 16 memuat modul/manifest secara dinamis dari `.next/`; tidak ada jalur resmi, rapuh. Tidak dicoba.
- `node_modules` hasil trace standalone dibuang dan diganti `bun install --production --linker hoisted` (next, react, react-dom, drizzle-orm, playwright-core). Alasan: node_modules terisolasi Bun membuat trace Next kehilangan `@swc/helpers` (server crash). Konsekuensi: **build butuh internet** dan folder besar (~485 MB, mayoritas binary SWC/next).
- `cpSync(..., dereference: true)`: symlink di standalone gagal (EPERM) di Windows tanpa admin/dev mode.
- `src/db/index.ts`: komentar `/*turbopackIgnore: true*/` pada `resolve(process.env...)` agar Turbopack tidak men-trace seluruh proyek (termasuk dist/data sendiri).
- Migrasi: folder `drizzle/` disalin ke `dist/apps/web/drizzle`; `start.cmd` set `MIGRATIONS_DIR`. DB default `dist/data/osaka.db`.
- Update = bangun ulang dist, salin folder `data/` lama (atau cukup `osaka.db`) ke dist baru. Migrasi jalan otomatis saat DB pertama dipakai.

## Terverifikasi (Windows 11, Bun 1.4.0)
- `bun run package` sukses; `dist/bun.exe --bun apps/web/server.js` dengan `PANEL_PASSWORD=pw`, `DB_FILE` temp, cwd berbeda: `/` 401 tanpa auth, 200 dengan Basic auth; CSS statis 200; file DB + migrasi terbentuk.
- Tanpa PANEL_PASSWORD: 503 (by design di production).

## Belum terverifikasi
- `start.cmd` tidak dijalankan (parsing `.env.local` sederhana: baris `KEY=VALUE`, tanpa kutip/komentar).
- Fitur "Sync data" (scraper + Chrome CDP + playwright-core dari dist) tidak diuji.
- Jalan sebagai service/auto-start (belum; pakai Task Scheduler atau shortcut Startup) dan firewall port 3000.
- PC target beda arsitektur/CPU tanpa AVX2: bun.exe disalin dari mesin build (baseline tidak dicek).
- Bukan satu file exe; satu folder.
