# TASKS

## Linen (packages/linen) — lihat packages/linen/SPEC.md
- ✅ Brainstorm linen (vendor, jendela kebutuhan, aturan pemakaian, format order, buffer)
- ✅ (offline, belum verifikasi live; lihat plans/decisions-minpakuin.md) Cek minpakuIN: seberapa jauh data ke depan, apakah daftar harian cukup tanpa buka detail tiap kamar, baris tanpa nomor kamar
- ✅ (plans/decisions-acceptance.md) Acceptance test: 3-4 skenario nyata dari user (pesan Jumat, pesan tengah minggu, menjelang 年末年始)
- ✅ Kalender vendor: jadwal 納品, lead time, hari libur manual, jendela kebutuhan (TS murni + unit test)
- ✅ Parser tipe kamar: D/S/SF, prefix 高_, mapping nomor kamar ke tipe, error untuk tipe tidak dikenal (+ unit test)
- ✅ Pemakaian per kamar: handuk (faktor f dari 泊数), pillow, sheet, duvet, bath mat, 抜き上げタオル per lokasi (+ unit test)
- ✅ Order: agregasi per vendor/lokasi, tiga angka, buffer, pembulatan ke kemasan (+ unit test)
- ✅ Scraper minpakuIN: jumlah kamar dibersihkan per hari per bulan (packages/scraper, baca saja, lokal, sambung ke Chrome lewat CDP karena sesi = session cookie) + fixture
- ✅ Scraper daftar harian per kamar (tampilan 日, kedua hotel: kuromon 3740, shinsaibashi 3485): nomor, tipe mentah, status, 泊数 ke/total, 大人/小人, jam CO/CI. Sweep live Des 2026–Jan 2027: 122 hari, jumlah baris = angka 月
- ✅ Sambungkan scraper ke linen: parseRoomType menerima ダブル/シングル/ソファベッド, `toSyncRows` (RoomDay ke SyncRow, tipe divalidasi dengan tabel nomor kamar; baris tanpa kamar ke `unassigned`, entri ganda ke `duplicates`). Sweep live 124 hari: semua tipe cocok tabel. `guests`/`nights` sengaja kosong sampai halaman detail di-scrape
- ✅ (UI di apps/web, belum diuji end-to-end dengan DB) Input manual untuk baris `unassigned` (booking tanpa nomor kamar, contoh Shinsaibashi 25 Des 2026 dan 29 Jan 2027) dan tampilkan `duplicates` (803 Shinsaibashi 22 Des 2026) di panel
- ✅ 計人数/泊数 dari halaman detail /cleaner/report/<id> (次チェックイン情報): `parseReport`, `scrapeSyncDay` (CLI `--sync`) mengisi `guests`/`nights` di SyncRow, termasuk OUT→空 (check-in berikutnya di hari lain). Live 16–18 Des 2026, 59 kamar kedua hotel: semua punya booking berikutnya. Belum teruji: kamar tanpa booking berikutnya (blok 次チェックイン tidak ada → kosong → kapasitas ranjang)
- ✅ Override manual (key lokasi + tanggal + kamar) dan diff terhadap sync
- ✅ Form order: output siap salin ke sheet Excel, input manual 回収袋 / リネン袋

## Platform
- ✅ (plans/decisions-web.md) Putuskan stack: T3 (Next.js, tRPC, Drizzle, Neon) di apps/web, deploy ke Vercel. Cek dukungan Bun di Vercel dan opsi auth di create-t3-app saat scaffolding
- ✅ Setup apps/web, DB SQLite lokal (data/osaka.db, migrasi otomatis; lihat apps/web/README.md)
- ✅ (belum diuji end-to-end; UI override/buffer belum ada) Panel: tombol sync data, tampilan hasil linen

## Lainnya
- ✅ (draft asumsi: packages/shift/SPEC.md, packages/report/SPEC.md) Brainstorm package shift dan report
