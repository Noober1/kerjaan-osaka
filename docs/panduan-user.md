# Panduan User: Osaka Control Panel (beta)

Untuk staf kantor yang memakai panel pemesanan linen. Hal yang belum pasti ditandai "(cek dengan developer)".

## 1. Apa itu panel ini

Panel menarik data kamar dari minpakuIN, lalu menghitung berapa linen yang perlu dipesan ke **ICROSS** (bath towel, face towel, bath mat) dan **Hikari** (sheet, duvet, pillow case, 抜き上げタオル), per lokasi (**Kuromon**, **Shinsaibashi**).

- Panel **tidak melacak stok**. Stok dihitung dan diisi sendiri oleh kamu.
- Panel **tidak mengirim order** ke vendor. Angka disalin ke Excel, lalu dikirim seperti biasa.
- Selama beta (2-3 hari pertama), Excel manual tetap jalan paralel. Catat selisihnya.

## 2. Membuka panel dan login

1. Panel hanya bisa dibuka dari **PC kantor itu**, alamat: `http://localhost:3000`
2. PC dimatikan tiap hari. Kalau halaman tidak terbuka, jalankan panel dulu (lihat bagian 9).
3. Browser menampilkan kotak login. Isi **password bersama** (tanya developer). Kolom username boleh diisi apa saja.

## 3. Rutinitas harian

1. **Nyalakan PC**, pastikan panel jalan dan Chrome sudah login ke minpakuIN.
2. Klik **Sync data** (kanan atas). Tunggu sampai selesai (±2-3 menit). Muncul pesan hijau "Sync selesai".
3. Cek **Tanggal pesan** (kartu "Tanggal 発注"). Default hari ini. Ubah kalau memesan untuk hari lain, lalu klik **Hitung**.
4. Pilih tab lokasi (**kuromon** / **shinsaibashi**). Hitung stok linen di tempat, isi di kolom **Stok kamu** tiap item, klik **Hitung**.
5. Baca kolom **PESAN**. Klik **Salin** di bawah tabel, lalu tempel (paste) ke sel jumlah item pertama di sheet Excel vendor.
6. Ulangi untuk vendor dan lokasi lain. Isi kantong (回収袋 / リネン袋) manual kalau perlu, lalu kirim order seperti biasa.

Sebelum memesan, sebaiknya sync ulang supaya data terbaru. Tanggal dan waktu sync terakhir ada di bawah judul.

## 4. Cara baca tabel order

Kartu tanggal menampilkan per vendor: tanggal **納品**, 納品 berikutnya, dan "stok N hari + pesan N hari".

| Kolom | Arti |
|---|---|
| Stok harus menutup | Linen yang harus sudah ada di tempat sampai pesanan datang |
| Pesan menutup | Kebutuhan sesudah pesanan datang sampai 納品 berikutnya |
| Total | Jumlah dua kolom di atas |
| Stok kamu | Isian kamu: stok yang kamu hitung |
| **PESAN** | Jumlah yang dipesan (sudah dikurangi stok, buffer, dibulatkan ke kemasan) |

Kolom tiga angka pertama tersembunyi di layar sempit (HP).

**Contoh (angka rekaan).** Bath towel: stok harus menutup 100, total 180.
- Kolom stok **dikosongkan**: panel memakai angka placeholder `kosong = 100`, artinya stok dianggap pas menutup 100. PESAN dihitung dari itu (kira-kira 80, dibulatkan ke kelipatan 10).
- Kamu isi **0**: artinya benar-benar tidak ada stok, PESAN naik menjadi kira-kira 180.

Jadi **kosong tidak sama dengan 0**. Isi 0 hanya kalau stok memang habis.

Kemasan: bath towel 10, face towel 20, bath mat 30. Pembulatan selalu ke atas.

Peringatan "N kamar pakai kapasitas ranjang" artinya kamar tanpa booking berikutnya; linen dihitung dari kapasitas tipe kamar.

## 5. Booking tanpa nomor kamar dan entri ganda

- Di tiap lokasi ada bagian **Booking tanpa nomor kamar / input manual**. Terbuka otomatis kalau ada booking tanpa kamar (peringatan kuning).
- Isi **Tanggal**, **Kamar** (wajib), Tipe (opsional), **計人数**, **泊数**, klik **Simpan**. Hapus lewat tombol "hapus".
- Kalau kamar yang sama ternyata ada di sync, data sync yang dipakai dan muncul peringatan bentrok.
- **Entri ganda** (kamar tercatat dua kali di sync): hanya baris pertama yang dipakai. Cek peringatannya.

## 6. Override (koreksi manual)

Dipakai kalau info kamar berubah (mis. dari grup Chatwork) dan belum masuk minpakuIN. Buka **Override manual** di lokasi terkait:

- Isi tanggal, kamar, lalu 計人数 dan/atau 泊数 baru. Kolom kosong = pakai nilai sync.
- Centang **batal bersihkan** kalau kamar itu tidak dibersihkan (dikeluarkan dari hitungan).
- Klik **Simpan override**. Tombol "ubah" mengisi form, "hapus" membatalkan override.
- Wajib sync dulu; kalau belum ada data sync, simpan ditolak.
- Label "sync berubah sejak dikoreksi" berarti data minpakuIN berubah setelah kamu koreksi. Cek ulang override-nya.

## 7. Buffer

Tambahan persen supaya tidak pas-pasan. Buka **Buffer (lokasi)**:

- Satu form per vendor: isi persen per item, klik **Simpan buffer (vendor)**. Menyimpan satu vendor tidak mengubah vendor lain.
- Form **Umum**: pengali untuk jendela 3 hari atau lebih (mis. pesan hari Jumat), 1-10.
- **Buffer awal 0%.** Jangan diubah sebelum acceptance selesai dan sudah disepakati.

## 8. Hari libur vendor (年末年始 dll.)

Kartu **Hari libur vendor** di bawah: pilih vendor, isi tanggal libur, klik **Tambah**. Hapus dengan ikon tempat sampah. Panel lalu menggeser jendela 納品 melewati hari itu. Jadwal 年末年始 ICROSS dan Hikari belum ada; tanyakan ke vendor lalu input.

## 9. Kalau sync gagal atau lama

- Sync normal ±2-3 menit (±17 detik per hari data, ada bar progres). **Jangan muat ulang atau tutup halaman** saat berjalan.
- Tombol terkunci selama sync. Bar progres tidak muncul = tidak masalah, tunggu pesan hasil.
- Pesan error umum (muncul di kotak merah "Gagal"):
  - "Sesi minpakuIN habis ... MINPAKU_USER/MINPAKU_PASS tidak diisi" atau "Auto-login gagal": login minpakuIN di Chrome secara manual, lalu sync lagi. Kalau berulang, hubungi developer (jangan coba login berkali-kali, akun bisa terkunci).
  - "ID atau password salah": password minpakuIN berubah. Hubungi developer.
  - "captcha": login otomatis tidak bisa. Login manual di Chrome.
  - Error soal Chrome (tidak terbuka / belum login): buka Chrome biasa, login minpakuIN, ulangi.
- Data lama tetap tersimpan; sync gagal tidak menghapus apa pun.
- "Data belum ada untuk: ..." di tabel = tanggal itu belum pernah di-sync. Klik Sync data.

## 10. Kalau panel tidak bisa dibuka

1. Pastikan alamatnya `http://localhost:3000` dan kamu di PC kantor itu (dari PC lain tidak bisa).
2. PC baru dinyalakan: panel mungkin belum jalan. Jalankan `start.cmd` di folder panel (cek dengan developer apakah auto-start sudah aktif).
3. Tunggu 1 menit, muat ulang. Masih gagal: restart PC, lalu hubungi developer.
4. Tampilan 503 = password panel belum diatur di server (developer).
5. Layar merah bertuliskan error database/data: foto layar, kirim ke developer.

## 11. FAQ singkat

- **Bisa dari HP/PC lain?** Tidak di beta.
- **Stok disimpan?** Tidak di database; isian hanya ada di alamat halaman (URL). Buka panel dari awal = isi ulang. Klik Hitung setiap selesai mengisi.
- **Mode gelap?** Tombol Gelap / Terang / Sistem di header.
- **Salin gagal?** Pilih teks di kotak "Siap salin" lalu salin manual.
- **Angka beda dengan Excel?** Catat tanggal, vendor, item, kedua angka; laporkan untuk acceptance.

## 12. Siapa dihubungi

- Developer / pendukung teknis: _(isi nama dan kontak)_
- Pemilik password panel: _(isi)_
- Kontak ICROSS / Hikari: ada di Excel pemesanan, bukan di panel.
