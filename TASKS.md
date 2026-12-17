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

## Deployment beta (lihat plans/beta-deployment.md; urut dependensi, [blocker] = wajib sebelum beta)
- ✅ (plans/test-report-dist.md) Paket `bun run package`: bun.exe + server standalone + migrasi + start.cmd; 401/200, DB + migrasi terbentuk, data tetap setelah restart (di PC dev, bukan PC kantor)
- [ ] [blocker] (konfirmasi user) Data PC kantor: versi Windows, CPU x64 (bun.exe disalin dari mesin build, AVX2/baseline belum dicek), disk ≥1 GB, akun Windows yang menjalankan panel, Chrome sudah terpasang
- [ ] [blocker] Install pertama: salin `dist/`, buat `dist/.env.local` (PANEL_PASSWORD, MINPAKU_USER, MINPAKU_PASS, MINPAKU_HEADLESS=1), jalankan `start.cmd` di PC kantor dan cek 401/200 (parsing `.env.local` belum pernah diuji di sana; hindari `!`/`%`/kutip di nilai)
- [ ] [blocker] Chrome di PC kantor: mode headless memakai `channel: "chrome"` (Chrome wajib terpasang); klik "Sync data" dari dist sekali, pastikan snapshot masuk (belum pernah diuji, test-report-dist #12)
- [ ] [blocker] Verifikasi auto-login live sekali (selector di packages/scraper/src/login.ts ditebak: email + password + submit; tanpa retry). Gagal = catat teks error, pakai Chrome manual `--chrome` sebagai cadangan
- [ ] [blocker] Live check plans/live-verification.md: kamar OUT→空 tanpa booking berikutnya (blok 次チェックイン beda bentuk = `parseReport` melempar dan seluruh sync gagal, decisions-minpakuin §5), unassigned live, detik/request, horizon
- [ ] Ukur durasi sync penuh di PC kantor (perkiraan ~2.5 menit) dan cek tidak ada 429/captcha/logout; jeda antar request (decisions-minpakuin §6) belum diimplementasi, putuskan perlu atau tidak — jeda MINPAKU_DELAY_MS sudah ada (PR #8); ukur durasi + cek 429 di PC kantor belum
- ✅ Keputusan akses: hanya dari PC kantor itu (`127.0.0.1`, default), 1-3 user dengan satu `PANEL_PASSWORD`. Tidak perlu TLS/VPN/firewall; LAN/luar kantor di luar beta
- [ ] [blocker] Auto-start saat boot/logon + restart kalau mati (PC kantor dimatikan tiap hari, jadi wajib): Task Scheduler menjalankan `start.cmd` sebagai akun yang sama (profil headless di `~/.osaka-control-panel`); uji reboot. Panel baru siap beberapa detik setelah nyala, sync dijalankan manual tiap pagi — skrip siap (PR #6: install-autostart.ps1, start.cmd loop); uji reboot + cek tanpa jendela di PC kantor belum
- [x] Logging: `start.cmd` hanya ke konsol; arahkan stdout/stderr ke file di `dist/data/logs/` (dengan batas ukuran) agar error sync/server bisa dilihat setelah jendela tertutup — PR #6
- [ ] [blocker] Backup DB: salinan harian `data/osaka.db` saat idle (atau `VACUUM INTO`) ke folder lain di PC yang sama (keputusan user), simpan N hari; uji restore sekali. Risiko diterima: disk PC rusak = backup ikut hilang; salin manual berkala ke luar PC — skrip siap (PR #7); uji restore di PC kantor belum
- [ ] [blocker] Prosedur update + rollback: backup DB dulu, simpan dist lama sebagai `dist.prev`, ganti dist, salin `data/` + `.env.local`. Migrasi otomatis hanya maju: rollback = dist lama + DB backup. Tulis di apps/web/README.md — skrip siap (PR #7: update.ps1, rollback.ps1); uji di PC kantor belum
- ✅ Keputusan buffer: 0% untuk semua item di awal beta (angka panel = hitungan murni, mudah dibandingkan); isi buffer setelah acceptance
- [ ] [blocker] (tugas user) Tanyakan jadwal libur 年末年始 asli ke ICROSS dan Hikari (acceptance memakai asumsi 12-29 s/d 01-03), lalu input di panel sebelum order nyata yang melewati akhir tahun
- [ ] [blocker] Acceptance data nyata, jalan paralel saat beta: 2-3 hari panel dan Excel manual dipakai bersamaan, bandingkan angka PESAN per vendor/lokasi/item; catat selisih dan sebabnya. Selama periode ini Excel manual tetap jadi acuan
- [x] Panduan user singkat (bahasa Indonesia): login, sync, cek unassigned/duplicates, override, buffer, hari libur, salin ke Excel, apa yang dilakukan bila sync/login gagal — PR #9 (placeholder kontak developer & password masih diisi manual)
- [ ] Onboarding user beta: sesi bersama, kanal lapor masalah (konfirmasi user)
- ✅ Akses otomatis minpakuIN: user menyatakan aman (akun milik sendiri)
- [ ] Risiko diterima: lockout akun bila login gagal berulang (auto-login tanpa retry), sync lama (jangan muat ulang halaman saat sync), PC mati = panel mati
- ✅ Keputusan: shift dan report ditunda dari beta (SPEC masih draft asumsi, belum disambungkan ke panel)
- [ ] Evaluasi exit beta terhadap kriteria di plans/beta-deployment.md, putuskan lanjut/rilis

## Lainnya
- ✅ (draft asumsi: packages/shift/SPEC.md, packages/report/SPEC.md) Brainstorm package shift dan report
