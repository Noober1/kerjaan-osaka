# Keputusan apps/web (dibuat tanpa user, silakan koreksi)

- Stack: Next.js 16 (App Router) + Drizzle + Neon (postgres) + Vercel. Scaffold manual (create-t3-app interaktif).
- tRPC DITUNDA: server action + server component cukup untuk satu panel (YAGNI). Tambah tRPC kalau perlu API untuk klien lain.
- Tailwind tidak dipakai: satu `globals.css` polos.
- Bun di Vercel: didukung (Bun runtime beta; Next.js termasuk). Perlu `bun.lock` ter-commit dan `"bunVersion"` di `vercel.json` kalau mau runtime Bun; install pakai Bun terdeteksi dari bun.lock. Default Node runtime juga jalan. Belum diuji deploy. Sumber: vercel.com/docs/functions/runtimes/bun.
- Auth: tanpa library. Satu shared secret `PANEL_PASSWORD` lewat HTTP Basic di `src/proxy.ts` (Next 16 mengganti `middleware`). Kosong: terbuka di dev, 503 di production. Ganti ke Auth.js/Clerk kalau perlu multi-user.
- DB dev/prod dipisah lewat `DATABASE_URL` (Neon branch/project berbeda). Akses DB lazy (`db()`), build tidak butuh DB. Migrasi: `bun run db:generate` lalu `db:migrate` (folder `drizzle/` belum dibuat, user jalankan).
- Skema: `sync_snapshots` (tiap sync = baris baru; terbaru vs sebelumnya per lokasi+tanggal = diff), `overrides`, `manual_unassigned`, `vendor_holidays`, `buffer_settings` (pct per item + pengali jendela panjang per lokasi).
- Sync: server action memanggil `scrapeSyncDay` untuk semua tanggal jendela dua vendor, dua lokasi. Hanya jalan di PC lokal (Chrome CDP login minpakuIN). Di Vercel (`process.env.VERCEL`) tampil error jelas. Serial, bisa lama.
- Input manual `unassigned`: kamar wajib (divalidasi tabel nomor kamar), tipe opsional (divalidasi silang), 計人数/泊数. Digabung ke SyncRow oleh `mergeUnassigned`. Kalau kamar sudah ada di sync: baris sync menang, bentrok ditampilkan.
- `duplicates` ditampilkan sebagai peringatan; hanya baris pertama dipakai (perilaku toSyncRows).
- Override dari DB ikut dihitung di order (cleaned=false mengeluarkan kamar), tapi UI untuk membuat override BELUM ada. UI buffer juga belum (baca dari DB, isi lewat SQL).
- Stok & kantong: input di form GET (query string), tombol Hitung. Tidak disimpan di DB.
- Hari libur vendor: form kecil di panel.
- Root: `apps/web` dikeluarkan dari `tsconfig.json` root (butuh jsx/dom); `bun run typecheck` root menjalankan juga typecheck apps/web.
- TASKS.md tidak diubah.

## Ganti DB: Neon -> SQLite lokal (16 Des 2026, atas permintaan user)
- Server jalan di PC kantor, bukan Vercel. Drizzle `sqlite-core` + `bun:sqlite`, file `DB_FILE` (default `data/osaka.db`, di .gitignore).
- jsonb -> text mode json, timestamp -> integer mode timestamp, boolean -> integer mode boolean.
- Migrasi dibuat `drizzle-kit generate`, dijalankan otomatis saat `db()` pertama (folder `drizzle/`, bisa diubah lewat `MIGRATIONS_DIR`).
- Next harus jalan di runtime Bun (`bun --bun next ...`) karena `bun:sqlite`. Catatan Vercel di atas tidak berlaku lagi.
- Binary tunggal belum dikerjakan: `bun build --compile` + Next tidak resmi; opsi: `output: "standalone"` dijalankan Bun.
