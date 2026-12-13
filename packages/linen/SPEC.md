# Linen: spec (hasil brainstorm)

Status: draft. Rumus ditandai "usulan" belum dikonfirmasi user.

## Lingkup

Tool memprediksi **kebutuhan linen untuk dipesan**, per lokasi, per vendor, per item. Tool TIDAK melacak stok. User menghitung stok sendiri lalu mengurangkannya dari hasil prediksi.

Lokasi: Shinsaibashi (心斎橋) dan Kuromon (黒門). Hitungan, buffer, dan pesanan dipisah per lokasi. Stok tidak digabung.

## Vendor

| | Hikari (光新星) | ICROSS |
|---|---|---|
| Barang | sheet, duvet, pillow case, 吹上タオル | bath towel, face towel, bath mat |
| 納品 | Selasa, Kamis, Minggu (pagi, jam 7-10) | Senin-Jumat (sore) |
| Lead time | minimal 2 hari sampai 納品 | minimal 2 hari sampai 納品 |
| Pesan sebelum | 20:00, 2 hari sebelum 納品 (dikonfirmasi user; teks di Excel Hikari "AM 9:00 hari sebelumnya" tidak dipakai) | sekitar 20:00 (belum dipastikan vendor) |

- Lead time itu minimal. Bisa lebih dari 2 hari kalau melewati akhir pekan (ICROSS: pesan Jumat, datang Senin).
- Contoh ICROSS: Senin→Rabu, Selasa→Kamis, Rabu→Jumat, Jumat→Senin.
- Contoh Hikari: Selasa→Kamis, Kamis→Minggu. Hari 発注 Hikari lain secara teori boleh (mis. Jumat untuk Minggu) tapi tidak dipakai user. Hari 発注 dibuat bisa diatur.
- ICROSS bisa dipesan untuk 納品 hari kerja mana pun (Senin-Jumat).
- Hari libur (vendor tutup, libur nasional, 年末年始): diinput manual oleh user. Perhitungan jendela melewati hari libur itu.
- Kotor diambil saat 納品, kadang tidak semuanya. Tool tidak melacak linen kotor.

## Jendela kebutuhan

Pesanan dibuat sekitar 20:00, setelah pembersihan hari itu selesai. **Hari 発注 tidak dihitung.** Berlaku untuk kedua vendor.

Misal 発注 di hari D, 納品 di hari T, 納品 berikutnya T2:

| | stok yang ada harus menutup | pesan menutup | total prediksi |
|---|---|---|---|
| ICROSS (sore) | D+1 sampai T (inklusif) | T+1 sampai T2 (inklusif) | D+1 sampai T2 |
| Hikari (pagi) | D+1 sampai T-1 | T sampai T2-1 | D+1 sampai T2-1 |

- ICROSS: barang yang datang sore belum terpakai di hari T. Contoh pesan Jumat, 納品 Senin: stok harus cukup untuk Sabtu, Minggu, Senin.
- Hikari: barang datang pagi, terpakai di hari T. Contoh pesan Selasa, 納品 Kamis: stok harus cukup untuk Rabu. Pesanan menutup Kamis, Jumat, Sabtu (納品 berikutnya Minggu).
- Tool menampilkan tiga angka per item: kebutuhan "stok harus menutup", kebutuhan "pesan menutup", dan total. User membandingkan stok yang dia hitung dengan angka pertama, dan jumlah pesan = total dikurangi stok (usulan, perlu konfirmasi).
- T2 untuk ICROSS tergantung kapan user pesan lagi (ICROSS bisa tiap hari kerja). Input: tanggal 納品 berikutnya, bisa diatur user.

## Buffer

Pesan pas berisiko: data kamar berubah mendadak, pengiriman telat (Hikari jam 7-10 dengan CO 10:00 hampir tanpa margin), linen rusak atau di laundry. Karena itu jumlah pesan memakai buffer.

- Buffer persen per item (bath towel, face towel, bath mat, sheet, duvet, pillow case, 吹上タオル), per lokasi. Dapat diatur, bukan angka tetap di kode.
- Pengali tambahan untuk jendela panjang (3 hari atau lebih, contoh pesan Jumat). Dapat diatur.
- Pembulatan ke atas per kemasan vendor, kalau ada ukuran paket.
- Default 0. Disarankan user mengisinya sebelum dipakai memesan.

## Input

- 清掃リスト (lihat Sumber data): jumlah kamar, tipe, dan `計人数` per hari per lokasi. Data untuk besok dianggap pasti.
- Data hari berikutnya dari minpakuIN bisa berubah. Sync ulang sebelum memesan, tampilkan selisih terhadap sync sebelumnya.
- Koreksi manual: info kamar sering berubah dan infonya datang lewat grup Chatwork. Koreksi manual menimpa data hasil sync, per lokasi + tanggal + kamar. Simpan juga nilai asli hasil sync.
- Tombol "sync data" di panel menarik data sendiri (bukan jadwal otomatis).
- Daftar hari libur vendor diinput manual.
- Tampilkan waktu sync terakhir dan versi daftar ("ver12-13 16:15:31").

## Aturan pemakaian per kamar (dikonfirmasi user)

Kode tipe kamar (contoh `D2_S1_SF1`): prefix D = double, S = single, SF = single sofabed. Angka = jumlah kasur tipe itu.

- Bath mat: selalu 2 per kamar. Kolom `マット&洗剤` di 清掃リスト bukan jumlah bath mat.
- Pillow case per kasur: D = 4, S = 2, SF = 1. Contoh `D2` = 8, `S3_SF1` = 7.
- Sheet + duvet: 1 set per kasur, sesuai jenisnya. Contoh `D2_S1` = 2 set double + 1 set single.
- Pemetaan Hikari berdasarkan warna: double = hijau (sheet double 緑色, duvet double 緑タグ). Single (S dan SF) = merah (sheet single ピンク色, duvet semi-double 赤タグ).
- Faktor handuk `f` berasal dari jumlah malam (`泊数`): `泊数` = 1 maka `f` = 1, `泊数` >= 2 maka `f` = 2. Handuk digantung di depan kamar sesuai jumlah orang.
- Bath towel = `計人数` x `f`. Face towel = `計人数` x `f` + 1 (1 tambahan dipasang di toilet). Contoh 4 orang, 2 malam atau lebih = 8 bath + 9 face. 4 orang, 1 malam = 4 bath + 5 face.
- Kolom `タオル&歯ブラシ` di 清掃リスト = `計人数` x `f`, per jenis, belum termasuk +1 toilet. Ini menjelaskan baris 801 Shinsaibashi di 12/14 (`泊数` 1, `計人数` 2, タオル 2).
- Prefix `高_` (contoh `高_D2`): tidak mengubah jenis linen. Abaikan prefix ini saat parsing. (Dugaan: lantai tinggi.)
- Semua kamar diganti linennya penuh, termasuk `OUT→空` (tidak ada check-in hari itu).
- Baris `OUT→空`: `計人数` dan `泊数` adalah data booking berikutnya yang sudah masuk untuk kamar itu (bukan untuk tanggal tersebut). Handuk tetap dihitung dari `計人数` itu.
- Kalau tidak ada booking berikutnya (`計人数` kosong atau 0), pakai kapasitas tipe ranjang: D = 2 orang, S = 1, SF = 1. Contoh `D2_S1_SF1` = 2x2 + 1 + 1 = 6 orang, handuk 6 x `f` (`泊数` tidak ada saat fallback, jadi `f` = 2 sebagai default aman). Tandai baris itu sebagai "pakai kapasitas" di tampilan.

- 抜き上げタオル (Hikari, bath towel setengah, dipakai sebagai lap): 8 lembar per kamar. Nilainya variabel per lokasi karena pemakaian beda (tamu Kuromon lebih boros). Aslinya 5-8 per kamar.

### Nomor kamar ke tipe (dikonfirmasi user)

Layout sama di semua lantai. Tipe ditentukan dua digit terakhir nomor kamar.

| Kuromon (12 lantai) | | Shinsaibashi (14 lantai) | |
|---|---|---|---|
| 01 | D2_S1 | 01 | D2 |
| 02 | D3 | 02 | D2 |
| 03 | D3_SF1 | 03 | S3_SF1 |
| 04 | D2_S1_SF1 | | |

Dipakai untuk validasi silang dengan kolom tipe di daftar. Tipe tidak dikenal harus menjadi error yang terlihat, bukan dihitung 0.

## Format pemesanan (dari Excel user)

File: `リネン発注【キャリアフィットグループ様】.xlsx`. Satu sheet per vendor per lokasi. Sheet yang dipakai: `ICROSS KUROMON`, `ICROSS SHINSAIBASHI`, `HIKARI SHINSEI SHINSAIBASHI`, `HIKARI SHINSEI KUROMON`. Sheet lain (nama Jepang, `DATA`, `連絡先CC連絡先`) arsip atau pendukung. Kontak vendor ada di Excel, tidak disalin ke repo.

**Aturan umum:** jumlah pesan dibulatkan ke atas ke kelipatan satuan kemasan (結束数 atau ロット).

ICROSS (注文書, 納品分 = tanggal 納品, 発注担当者 per lokasi):

| Item | Satuan kemasan |
|---|---|
| 今治バスタオル (bath towel) | 10 枚 |
| 今治フェイスタオル (face towel) | 20 枚 |
| イクロスバスマット (bath mat) | 30 枚 |
| 回収袋 (kantong pengambilan) | belum diketahui |

Hikari (発注書, 納品日, 発注年月日, 発注者, 納品場所 per lokasi):

| Item | 備考1 | ロット |
|---|---|---|
| シーツ シングル | ピンク色 | 10 枚 |
| シーツ ダブル | 緑色 | 10 枚 |
| デュベ セミダブル | 赤タグ | 5 枚 |
| デュベ ダブル | 緑タグ | 5 枚 |
| ピローケース | 白 | 20 枚 |
| 抜き上げタオル | 雑巾 | 20 枚 |
| リネン袋 | | belum diketahui |

- 回収袋 (ICROSS) dan リネン袋 (Hikari) tidak dihitung otomatis. Keduanya kolom input manual di form order (default kosong, diisi user per order), tetap dibulatkan ke kemasan kalau ada.
- Hikari meminta barang dipilah tiga jenis (sheet, duvet, pillow) saat pengambilan.
- Output tool: angka per item (sudah dibulatkan ke kemasan) per vendor per lokasi, siap disalin ke sheet di atas. Pengisian otomatis ke Excel atau pengiriman FAX/Mail belum diputuskan.

## Sumber data

清掃リスト per lokasi per hari (judul contoh: "12/14(月) 大阪心斎橋 清掃リスト ver12-13 16:15:31"). Kolom: 1日の流れ (OUT→IN / OUT→空), 部屋番号, 部屋タイプ, CO泊数, CO時間, CI時間, 計人数, 泊数, タオル&歯ブラシ, マット&洗剤, 備考.

Dari mana data hari H+2 dan seterusnya: belum diketahui. Pesan Jumat ICROSS butuh data sampai Selasa atau lebih. Perlu dibedakan data pasti dan perkiraan.

## Pertanyaan terbuka

- Data hari jauh (H+2 sampai H+7): minpakuIN punya (dicek 13 Des untuk Kuromon). Tampilan 月 memuat jumlah kamar per hari sampai akhir bulan. Tampilan harian tanggal depan (contoh 16 Des, 14 kamar) memuat tiap kamar dengan nomor, tipe, jumlah orang, `泊数`, CO/CI. Halaman detail kamar (`/cleaner/report/<id>`) memuat "次チェックイン情報" (periode dan jumlah orang booking berikutnya), sumber `計人数` dan `泊数` untuk handuk. Belum dicek: apakah daftar harian saja cukup tanpa membuka detail tiap kamar, jumlah request, dan batas seberapa jauh data ada.
- Konfirmasi tabel nomor kamar ke tipe di atas.
- Apakah jumlah yang diantar sama dengan yang dipesan walau yang kotor tidak semuanya diambil?
- Cut-off 発注 yang pasti per vendor.
- Jadwal tutup vendor akhir tahun (年末年始).
- Cara kirim order ke vendor (draft order yang di-approve manusia, plus log).
- 3-4 skenario berangka dari user sebagai acceptance test (pesan Jumat, Kamis, menjelang 年末年始).
