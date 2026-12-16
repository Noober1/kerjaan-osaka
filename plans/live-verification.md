# Verifikasi live minpakuIN (belum dijalankan)

Status: Chrome dengan remote debugging TIDAK terjangkau (`http://127.0.0.1:9222/json/version` gagal; `MINPAKU_CDP_PORT` tidak di-set). Agent tidak login atau mengetik kredensial. Jalankan langkah di bawah sendiri, lalu minta agent lanjut.

## Langkah user (PowerShell)

```powershell
cd D:\project\osaka-control-panel\packages\scraper
bun run scrape -- --chrome        # buka Chrome port 9222, profil ~/.osaka-control-panel/minpaku-profile
```
Di Chrome itu: login manual ke connect.hotelsmart.jp/cleaner/, biarkan jendela terbuka. Cek:

```powershell
curl.exe -s http://127.0.0.1:9222/json/version     # harus keluar JSON
```

Perintah pengukuran (ganti tanggal; `Measure-Command` untuk waktu):

```powershell
Measure-Command { bun run scrape -- --site kuromon --date 2026-12-16 --sync | Out-File out-kuromon.json }
Measure-Command { bun run scrape -- --site shinsaibashi --date 2026-12-16 --sync | Out-File out-shin.json }
bun run scrape -- --site kuromon --month 2027-06      # tes batas horizon
```
Jangan commit `out-*.json` (berisi data tamu).

## Checklist

- [ ] Kamar OUT→空 tanpa booking berikutnya: cari di daftar 日 (baris status 空 setelah OUT, tanpa check-in). Buka detail-nya; simpan HTML tersanitasi (hapus nama tamu/kontak) sebagai fixture `packages/scraper/src/fixtures/report-no-next.html` + tes di `parseReport.test.ts`. Catat: blok 次チェックイン情報 hilang, kosong, atau berteks lain (mis. なし)? Apakah `parseNext` melempar "tanpa 利用期間" (lihat decisions-minpakuin.md bagian 5)?
- [ ] Horizon: `--month` untuk 3, 6, 12 bulan ke depan. Catat bulan terjauh yang masih mengembalikan data dan bentuk respons di luar batas (kosong, redirect, error). Cocokkan dengan default 14 hari / maks 35 hari.
- [ ] Waktu request: catat detik per halaman detail dan per daftar 日 (perkiraan 2-5 d, belum terverifikasi). Hitung total satu hari dua hotel (~22 request) dan 7 hari (~155).
- [ ] Rate limit: tidak ada captcha, 429, atau logout setelah sweep 7 hari berurutan.
- [ ] Baris unassigned (部屋番号 未定) di luar fixture yang ada: bentuk sama?
- [ ] Jalankan `bun test` setelah fixture baru ditambah.

## Hasil (isi setelah dijalankan)

| Item | Hasil |
|---|---|
| Kamar tanpa next | |
| Horizon maks | |
| Detik/request | |

## Auto-login headless (belum diuji live)
- Set env `MINPAKU_HEADLESS=1`, `MINPAKU_USER`, `MINPAKU_PASS` (di `.env.local`, jangan di-commit). `connectChrome` lalu meluncurkan Chrome headless sendiri (profil `~/.osaka-control-panel/minpaku-headless-profile`) dan login otomatis saat halaman menampilkan form password.
- Tanpa `MINPAKU_HEADLESS`, tetap menyambung ke Chrome manual via CDP; kalau sesi habis dan user/pass diisi, login otomatis juga dicoba.
- Selector form login ditebak generik (input teks pertama + `input[type=password]`, kirim dengan Enter). Captcha/2FA/gagal = error jelas, tanpa retry (hindari lockout). Verifikasi sekali dengan `bun run scrape -- --site kuromon --date <tanggal> --sync`.
