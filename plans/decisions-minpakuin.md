# Keputusan: cek minpakuIN (offline)

Dibuat agent tanpa akses situs live, dari kode `packages/scraper/src`, fixture, dan TASKS.md.
Tanda **[belum diverifikasi live]** = tidak bisa dipastikan dari repo, cek saat user ada.

## 1. Seberapa jauh data ke depan
- Bukti: sweep live Des 2026 sampai Jan 2027 (TASKS.md: 122 hari, lalu 124 hari) berhasil, jumlah baris = angka 月. Fixture bulanan: `kuromon-2026-12.html`, `kuromon-2027-01.html`. Booking `unassigned` terlihat sampai 29 Jan 2027, jadi data minimal ~6 minggu ke depan ada.
- Tampilan 月 bisa diminta bulan mana pun lewat `date=YYYY-MM-01`; batas atas sebenarnya (berapa bulan) **[belum diverifikasi live]**.
- Keputusan: horizon sync default = 14 hari dari hari ini (cukup untuk pesan Jumat ICROSS + jendela Hikari). Maksimum yang diizinkan = 35 hari. Lebih dari itu hanya lewat flag eksplisit.
- Data jauh bisa berubah (lihat SPEC linen): hanya H+1 dianggap pasti. Simpan hasil sync dengan timestamp dan tampilkan diff.

## 2. Apakah daftar harian (日) cukup tanpa buka detail kamar
- Dari `parseDay`, daftar 日 sudah memuat: nomor, tipe, status, 泊数 ke/total, 大人/小人, jam CO/CI, reportId.
- Tapi `大人/小人` dan `泊数` di daftar = tamu yang CHECK-OUT. Aturan linen butuh 計人数/泊数 booking BERIKUTNYA (SPEC linen, `toSyncRows`). Sumbernya hanya blok 次チェックイン情報 di `/cleaner/report/<id>`.
- Kesimpulan: daftar 日 cukup untuk jumlah kamar, tipe, dan bath mat/pillow/sheet/duvet. Halaman detail DIPERLUKAN hanya untuk handuk (guests/nights).
- Keputusan: sync dua tingkat. Tingkat 1 (murah, semua horizon): daftar 日 per hari. Tingkat 2 (mahal): detail kamar hanya untuk hari yang masuk jendela order aktif (maks sekitar 7 hari ke depan) dan hanya kalau user menekan sync. Di luar itu, handuk dihitung dengan fallback kapasitas dan ditandai "perkiraan".

## 3. Perkiraan jumlah request per sync
Rumus: per lokasi, 1 request per hari (daftar 日) + 1 request per kamar ber-nomor (detail). Hari biasa 5-14 kamar (kode `scrapeSyncDay`; fixture 9 dan 14 baris); live 16-18 Des: 59 kamar untuk 2 hotel x 3 hari, sekitar 10 kamar/hari/hotel.
- Satu hari, dua hotel, penuh: 2 + sekitar 20 = sekitar 22 request.
- Horizon 7 hari, penuh: 14 daftar + sekitar 140 detail = sekitar 155 request.
- Horizon 14 hari, penuh: 28 + sekitar 280 = sekitar 310 request.
- Hanya tingkat 1, 14 hari: 28 request. Hanya jumlah kamar per bulan: 2 request/bulan/hotel.
- Setiap `loadHtml` membuka tab baru dan menunggu `networkidle` (timeout 20 d): perkiraan 2-5 d per request **[belum diverifikasi live]**, jadi 155 request sekitar 5-13 menit bila berurutan.

## 4. Baris tanpa nomor kamar (unassigned)
- Kode: `parseDay` memberi `kamar: null`, `tipe: null`; `toSyncRows` memasukkannya ke `unassigned`, bukan SyncRow; `scrapeSyncDay` melewati detail-nya.
- Fixture `report-unassigned.html`: halaman detail menampilkan 部屋番号 `未定`, 人数 4人 (booking itu sendiri), 利用期間 12/22-12/25, dan TIDAK ada blok 次チェックイン情報.
- Keputusan: unassigned tidak dihitung otomatis di linen (tipe kasur tidak diketahui, jadi sheet/duvet/pillow tidak bisa dihitung). Panel menampilkan daftarnya (lokasi, tanggal, jumlah orang, jam) dengan peringatan, dan user mengisi nomor kamar manual lewat override (task TASKS.md sudah ada). Hitungan handuk tetap tertunda sampai kamar diisi.
- Catatan: jumlah baris unassigned ikut dalam total header 月, jadi cek total di parser tetap benar.
- Usul: tampilkan 人数 dari halaman detail unassigned sebagai petunjuk ke user. Belum diimplementasi.

## 5. Kasus belum teruji: tanpa blok 次チェックイン情報
- Kode: `parseReport` mengembalikan `next: null` bila blok tidak ada; `toSyncRows` lalu menghasilkan SyncRow tanpa `guests`/`nights`; linen `roomUsage` jatuh ke kapasitas ranjang (D=2, S=1, SF=1, f=2) dan ditandai "pakai kapasitas" (SPEC linen).
- Unit test ada (`parseReport.test.ts` "tanpa blok 次チェックイン: next null", `toSyncRows.test.ts` null di peta), tapi HTML-nya sintetis (blok dibuang dari fixture), bukan halaman nyata. Live 16-18 Des: semua 59 kamar punya booking berikutnya, jadi kasus ini belum pernah terlihat di situs.
- Risiko: halaman bisa memuat blok tapi kosong, atau teks berbeda (misal "なし"), sehingga `parseNext` melempar error "tanpa 利用期間" dan seluruh sync gagal.
- Keputusan: ubah (nanti, saat implementasi) agar blok ada-tapi-tak-terbaca menjadi `next: null` + peringatan per kamar, bukan menghentikan sync. Tambah fixture saat kasus nyata ditemukan. **[belum diverifikasi live]** bentuk HTML-nya.

## 6. Rate limiting dan batas horizon (rekomendasi)
- Tetap berurutan (tanpa paralel), seperti sekarang.
- Jeda acak 1-3 d antar request, dan jangan lebih dari sekitar 1 request/detik rata-rata. Angka ini keputusan agent, bukan batas resmi situs (kebijakan minpakuIN/hotelsmart tentang otomatisasi **[belum diverifikasi]**; ini akun milik user sendiri, baca saja).
- Berhenti total pada error login/struktur (sudah: error keras), jangan retry otomatis lebih dari 1x per halaman.
- Sync hanya dipicu tombol manual (sudah di SPEC), bukan jadwal.
- Cache hasil per (lokasi, tanggal, reportId) dengan timestamp; sync ulang hanya untuk hari dalam jendela order aktif dan hari yang diminta user. Hari lampau tidak di-scrape ulang.
- Batas horizon: default 14 hari, maks 35 hari; tampilan 月 boleh untuk melihat gambaran jauh dengan harga 2 request/bulan/hotel.

## 7. Implementasi §5 dan §6 (feat/scraper-tolerant-sync)
- §5 jadi kode: blok 次チェックイン yang ada tapi tak terbaca (利用期間/人数 hilang, tanggal tak valid) tidak lagi melempar. `parseReport` mengembalikan `next: null` + `warning`; `scrapeSyncDay` mengumpulkannya ke `SyncDay.warnings` (string "kamar X YYYY-MM-DD: alasan"). Kamar itu jatuh ke kapasitas ranjang. Blok yang memang tidak ada tetap `next: null` tanpa warning. Halaman login / bukan halaman laporan / 部屋番号 hilang tetap melempar.
- §6 sebagian: jeda antar pemuatan halaman via `MINPAKU_DELAY_MS` (default 1000 ms, 0 mematikan, nilai tak valid jatuh ke default), diterapkan di `loadHtml` (jeda dihitung dari akhir load sebelumnya, load pertama tanpa jeda). Jeda acak 1-3 d dan cache belum dikerjakan.
