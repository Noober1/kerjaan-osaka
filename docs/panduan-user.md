# Panduan User: Osaka Control Panel (beta)

Untuk staf kantor yang memakai panel pemesanan linen. Hal yang belum pasti ditandai "(cek dengan developer)".

## 1. Apa itu panel ini

Panel menarik data kamar dari minpakuIN, lalu menghitung berapa linen yang perlu dipesan ke **ICROSS** (bath towel, face towel, bath mat) dan **Hikari** (sheet, duvet, pillow case, 抜き上げタオル), per lokasi (**Kuromon**, **Shinsaibashi**).

- Panel **tidak melacak stok**. Stok dihitung dan diisi sendiri oleh kamu.
- Panel **tidak mengirim order** ke vendor. Angka disalin ke Excel, lalu dikirim seperti biasa.
- Selama beta (2-3 hari pertama), Excel manual tetap jalan paralel. Catat selisihnya.

## 2. Membuka panel dan login

1. Panel hanya bisa dibuka dari **PC kantor itu**, alamat: `http://127.0.0.1:3000`
2. PC dimatikan tiap hari. Kalau halaman tidak terbuka, jalankan panel dulu (lihat bagian 10).
3. Browser menampilkan kotak login. Isi **password bersama** (tanya developer). Kolom username boleh diisi apa saja.
4. Panel jalan lewat jendela hitam `start.cmd`. **Jangan tutup jendela hitam itu**: menutupnya mematikan panel. Kecilkan (minimize) saja.

## 3. Rutinitas harian

1. **Nyalakan PC**, pastikan panel jalan (jendela hitam `start.cmd` terbuka).
2. Klik **Sync data** (kanan atas). Tunggu sampai selesai (±2-3 menit). Muncul pesan hijau "Sync selesai".
3. Cek **Tanggal pesan** (kartu "Tanggal 発注"). Default hari ini. Ubah kalau memesan untuk hari lain, lalu klik **Hitung**.
4. Pilih tab lokasi (**kuromon** / **shinsaibashi**). Selesaikan dulu semua pengaturan lain (sync, tanggal, booking manual, override, buffer, hari libur). **Isi stok paling akhir** (lihat catatan di bawah).
5. Hitung stok linen di tempat, isi di kolom **Stok kamu** tiap item. Isi juga jumlah kantong (回収袋 / リネン袋) di baris terakhir tabel. Lalu klik **Hitung**.
6. Baca kolom **PESAN**. Setelah Hitung, klik **Salin** di bawah tabel (jumlah kantong ikut tersalin), lalu tempel (paste) ke sel jumlah item pertama di sheet Excel vendor.
7. Ulangi untuk vendor dan lokasi lain, lalu kirim order seperti biasa.

**Penting:** tiap klik **Sync data**, **Simpan**, **Simpan override**, **Simpan buffer**, **Simpan pengali**, **Tambah**, **hapus**, atau **ubah** memuat ulang halaman dan **mengosongkan "Stok kamu" dan kantong**. Jadi lakukan semua itu dulu, isi stok dan kantong terakhir, baru **Hitung** dan **Salin**.

Sebelum memesan, sebaiknya sync ulang supaya data terbaru. Tanggal dan waktu sync terakhir ada di bawah judul.

## 4. Cara baca tabel order

Kartu tanggal menampilkan per vendor: tanggal **納品**, 納品 berikutnya, dan "stok N hari + pesan N hari".

| Kolom | Arti |
|---|---|
| Stok harus menutup | Linen yang harus sudah ada di tempat sampai pesanan datang |
| Pesan menutup | Kebutuhan sesudah pesanan datang sampai 納品 berikutnya |
| Total | Jumlah dua kolom di atas |
| Stok kamu | Isian kamu: stok yang kamu hitung |
| **PESAN** | Jumlah yang dipesan (rumus: total × (100 + buffer%) / 100, dikurangi stok, dibulatkan ke atas ke kemasan) |

Kolom tiga angka pertama tersembunyi di layar sempit (HP).

Nama item di tabel memakai label Jepang seperti di Excel, mis. 今治バスタオル, 今治フェイスタオル, イクロスバスマット.

**Contoh (angka rekaan).** Bath towel: stok harus menutup 100, total 180.
- Kolom stok **dikosongkan**: panel memakai angka placeholder `kosong = 100`, artinya stok dianggap pas menutup 100. PESAN dihitung dari itu (kira-kira 80, dibulatkan ke kelipatan 10).
- Kamu isi **0**: artinya benar-benar tidak ada stok, PESAN naik menjadi kira-kira 180.

Jadi **kosong tidak sama dengan 0**. Isi 0 hanya kalau stok memang habis.

Kemasan ICROSS: bath towel 10, face towel 20, bath mat 30. Kemasan Hikari: シーツ 10, デュベ 5, ピローケース 20, 抜き上げタオル 20. Pembulatan selalu ke atas.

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

Tambahan persen supaya tidak pas-pasan: pesanan = total × (100 + persen) / 100, baru dikurangi stok. Buka **Buffer (lokasi)**:

- Satu form per vendor: isi persen per item, klik **Simpan buffer (vendor)**. Menyimpan satu vendor tidak mengubah vendor lain.
- Form **Umum**: **pengali** (1-10) yang melipatkan persen buffer. Hanya berlaku kalau kartu tanggal menampilkan stok 3 hari atau lebih (mis. pesan hari Jumat). Kalau buffer 0%, pengali tidak berpengaruh. Klik **Simpan pengali**.
- **Buffer awal 0%.** Jangan diubah sebelum acceptance selesai dan sudah disepakati.

## 8. Hari libur vendor (年末年始 dll.)

Kartu **Hari libur vendor** di bawah: pilih vendor, isi tanggal libur, klik **Tambah**. Hapus dengan ikon tempat sampah. Panel lalu menggeser jendela 納品 melewati hari itu. Jadwal 年末年始 ICROSS dan Hikari belum ada; tanyakan ke vendor lalu input.

## 9. Kalau sync gagal atau lama

- Sync normal ±2-3 menit (±17 detik per hari data, ada bar progres). **Jangan muat ulang atau tutup halaman** saat berjalan.
- Tombol terkunci selama sync. Bar progres tidak muncul = tidak masalah, tunggu pesan hasil.
- Pesan error umum (muncul di kotak merah "Gagal"):
  - "Sesi minpakuIN habis ... MINPAKU_USER/MINPAKU_PASS tidak diisi": login otomatis belum diatur. Hubungi developer.
  - "Auto-login gagal (form login masih tampil; teks form: ...)": login otomatis ke minpakuIN gagal. Kalau teks form menyebut password salah, berarti password minpakuIN berubah: hubungi developer. Jangan coba berkali-kali, akun bisa terkunci.
  - "captcha": login otomatis tidak bisa. Hubungi developer.
  - "Chrome belum jalan di port 9222 ...": Chrome khusus untuk sync belum jalan. Membuka Chrome biasa dan login **tidak membantu**. Hubungi developer.
- Data lama tetap tersimpan; sync gagal tidak menghapus apa pun.
- "Data belum ada untuk: ..." di tabel = tanggal itu belum pernah di-sync. Klik Sync data.

## 10. Kalau panel tidak bisa dibuka

1. Pastikan alamatnya `http://127.0.0.1:3000` dan kamu di PC kantor itu (dari PC lain tidak bisa).
2. PC baru dinyalakan: panel mungkin belum jalan. Jalankan `start.cmd` di folder panel (cek dengan developer apakah auto-start sudah aktif).
3. Tunggu 1 menit, muat ulang. Masih gagal: restart PC, lalu hubungi developer.
4. Halaman bertuliskan "PANEL_PASSWORD belum diisi." = password panel belum diatur di server. Hubungi developer.
5. Layar merah bertuliskan error database/data: foto layar, kirim ke developer.

## 11. FAQ singkat

- **Bisa dari HP/PC lain?** Tidak di beta.
- **Stok disimpan?** Tidak di database; isian hanya ada di alamat halaman (URL). Buka panel dari awal = isi ulang. Klik Hitung setiap selesai mengisi. Isian stok dan kantong **hilang** setiap kali klik Sync data, Simpan, Tambah, hapus, atau ubah: isi stok paling akhir.
- **Mode gelap?** Tombol Gelap / Terang / Sistem di header.
- **Salin gagal?** Pilih teks di kotak "Siap salin" lalu salin manual.
- **Angka beda dengan Excel?** Catat tanggal, vendor, item, kedua angka; laporkan untuk acceptance.

## 12. Siapa dihubungi

- Developer / pendukung teknis: _(isi nama dan kontak)_
- Pemilik password panel: _(isi)_
- Kontak ICROSS / Hikari: ada di Excel pemesanan, bukan di panel.
