# Beta deployment: panel linen di PC kantor

Tugas rinci: TASKS.md bagian "Deployment beta".

## Scope
- Panel apps/web (folder `dist/` dari `bun run package`) jalan di satu PC kantor, dipakai beberapa user nyata.
- Fitur: sync minpakuIN, order linen ICROSS/Hikari per lokasi, override, input manual unassigned, buffer, hari libur vendor, salin ke Excel.
- Order nyata dikirim ke vendor oleh user dari angka panel, setelah periode acceptance (Excel manual tetap acuan selama 2-3 hari pertama).
- Di luar scope: shift dan report (SPEC draft, belum disambungkan), kirim order otomatis ke vendor (FAX/Mail), multi-user auth, sync terjadwal.

## Asumsi (dari repo)
- Satu shared password (`PANEL_PASSWORD`, HTTP Basic). Tanpa itu server 503.
- Default listen `127.0.0.1:3000`; LAN opt-in lewat `HOSTNAME`, tapi Basic auth lewat HTTP polos tidak aman tanpa TLS/VPN.
- Sync memakai Chrome terpasang (`channel: "chrome"`), headless dengan `MINPAKU_USER`/`MINPAKU_PASS`, profil di folder home akun Windows.
- DB SQLite `dist/data/osaka.db`, migrasi otomatis dan hanya maju. Backup = salin file saat idle.
- Build `dist/` butuh internet di mesin dev; `bun.exe` disalin dari mesin build.

## Belum terverifikasi (harus di PC kantor)
- `start.cmd` dan parsing `.env.local` di PC target.
- Sync dari dist dan auto-login live (selector login ditebak).
- Kamar tanpa booking berikutnya: bentuk HTML nyata belum pernah terlihat; bila beda, `parseReport` melempar dan seluruh sync gagal.
- Durasi sync (~2.5 menit perkiraan), rate limit/captcha, horizon data.
- Kompatibilitas CPU bun.exe, auto-start, firewall.

## Keputusan user (wawancara 16 Des 2026)
- Akses: hanya dari PC kantor itu (127.0.0.1); tanpa LAN/TLS/VPN di beta.
- User: 1-3 orang, satu password bersama.
- Backup DB: folder lain di PC yang sama (risiko: disk rusak = backup hilang).
- Shift/report: ditunda sampai setelah beta.
- PC kantor dimatikan tiap hari: auto-start saat boot wajib, sync manual tiap pagi.
- Buffer awal 0%, diisi setelah acceptance.
- Acceptance: panel dan Excel manual jalan paralel 2-3 hari, selisih dicatat.
- Panduan user: bahasa Indonesia.
- Akses otomatis minpakuIN: user menyatakan aman (akun milik sendiri).
- Jadwal 年末年始 vendor: belum ada, tugas user menanyakan ke ICROSS dan Hikari.

## Masih terbuka
- Spesifikasi PC kantor, akun Windows, Chrome terpasang atau belum (belum dijawab).
- Cut-off 発注 pasti per vendor.
- Hari acceptance dan siapa yang menyiapkan Excel pembanding.
- Batas login gagal sebelum akun minpakuIN terkunci.

## Exit criteria beta
- Install, auto-start setelah reboot, dan restart setelah crash teruji di PC kantor.
- Sync dari panel sukses minimal 5 hari kerja berturut-turut tanpa intervensi developer; tanpa lockout/captcha.
- Acceptance 2-3 hari: angka PESAN panel sama dengan order Excel manual, atau setiap selisih dijelaskan dan disetujui user.
- Minimal 1 order nyata per vendor dikirim dari angka panel tanpa koreksi besar.
- Backup harian berjalan dan restore pernah diuji; prosedur update + rollback pernah dijalankan sekali.
- Log server/sync bisa dibaca user/dev setelah error.
- Panduan user ada dan user beta bisa sync + pesan tanpa bantuan.
- Tidak ada bug terbuka berat (data hilang, angka order salah).

## Temuan review 2026-12-17 yang butuh keputusan user
- Pengali jendela panjang (`LONG_WINDOW_DAYS` di `packages/linen/src/order.ts:106`) diukur dari `stockDays.length >= 3`. Hikari sudah kena: order Rabu (mis. 2026-12-16) 納品 Minggu dengan `stockDays` 3, dan order 2026-12-26 lintas akhir tahun dengan `stockDays` 9 (diverifikasi lewat `needWindow`). Pertanyaan untuk user: apakah mengukur `stockDays` (bukan `orderDays` atau total) memang aturan yang dimaksud? SPEC (sekitar baris 48) tidak menyebut rentang mana.
- Mayor TypeScript tidak sama: root `^5` (5.9.3) vs `apps/web` `^7.0.2`. Samakan nanti.
- Auto-start berjalan saat logon, bukan saat boot (PC harus login dulu).
