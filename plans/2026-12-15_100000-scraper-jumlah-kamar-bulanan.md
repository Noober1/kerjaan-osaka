# Scraper minpakuIN: jumlah kamar per hari per bulan

## Tujuan
Ambil, per lokasi dan per bulan, jumlah kamar yang dibersihkan tiap hari (angka "全N件" di tampilan 月), simpan sebagai data terstruktur.

## Temuan (dicek 15 Des 2026, login lewat Chrome, hotel 難波黒門)
- Host: `https://connect.hotelsmart.jp`. Tanpa login, redirect ke `/cleaner/login?redirect=...`.
- URL tampilan 月: `/cleaner/?date=YYYY-MM-DD&type=month&house_id=<id>`. 難波黒門 = `house_id=3740`. House_id 心斎橋 belum diambil.
- `house_id` kosong: halaman minta pilih 物件 (tidak ada kalender). Opsi dropdown: 全ての物件, エスリードホテル大阪心斎橋, エスリードホテル難波黒門.
- Tiap sel tanggal berisi `MM/DD` dan `全N件`. Hari di luar bulan tidak punya sel isi.
- Data ke depan ada: Jan 2027 (satu bulan ke depan) memuat 31 hari. Jumlah semua 全N件 Jan 2027 = 279 = angka "CO予定" di header. Jadi 全N件 = jumlah kamar yang dibersihkan (CO) per hari, bukan kamar kosong.
- Halaman memuat data lewat `POST /cleaner/manager-api/schedule-reports` (body belum dilihat). Awal: parse DOM, bukan API.
- Header bulan: 空室, 連泊, CO予定, CO済, 清掃待ち dst. 空室 selalu 0 saat dicek; dipakai hanya sebagai cek konsistensi, bukan output.

## Keputusan
- Playwright dengan persistent profile (login manual sekali, profil di luar git). Tidak ada password di repo.
- Output murni: `{ tanggal, jumlahKamar }[]` per lokasi.
- Parser memisahkan fungsi murni (HTML ke baris) dari I/O browser, jadi unit test pakai fixture, tanpa jaringan.

## Struktur
`packages/scraper` (baru):
- `src/parseMonth.ts`: `parseMonth(html, { year, month }) -> DayCount[]`. Murni.
- `src/parseMonth.test.ts`: dari fixture.
- `src/fixtures/kuromon-2027-01.html`: snapshot DOM kalender (tanpa data sensitif).
- `src/scrapeMonth.ts`: buka URL, tunggu kalender, ambil HTML, panggil parser. Tipis, tidak di-unit-test.
- `src/cli.ts`: `bun run scrape -- --house 3740 --month 2027-01`, cetak JSON.

## Tipe
```ts
type DayCount = { tanggal: IsoDate; jumlahKamar: number };
```
Pakai `IsoDate` yang sudah ada di linen.

## Test (unit, dari fixture)
1. Jan 2027: 31 baris, hari 01 = 6, hari 02 = 14, hari 26 = 3.
2. Jumlah semua = 279 (Des 2026 = 293). Cek total memakai 清掃待ち+清掃中+確認待ち+清掃済 di header (bukan CO予定 saja: Des 293 = CO予定 148 + CO済 141 + 連泊 4). Parser error kalau beda.
3. Sel tanpa `全N件` (hari di luar bulan) dilewati.
4. Bulan tanpa data, atau halaman login/pilih 物件: error jelas, bukan array kosong.
5. Angka non-numerik: error.

## Risiko
- Selector belum diketahui sampai fixture diambil (langkah pertama implementasi).
- Sesi login habis: scraper harus gagal dengan pesan "login ulang", bukan hasil kosong.
- 全N件 bisa memasukkan booking cancel jika toggle キャンセル hidup; dicek saat ambil fixture (toggle default mati).
- Belum dicek: batas seberapa jauh data ke depan, dan bulan lampau.

## Di luar scope
Penyimpanan ke database, daftar harian per kamar, halaman detail kamar, sync dan diff.
