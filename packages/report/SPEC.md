# Report: spec (hasil brainstorm)

Status: draft brainstorm agent. Semua yang bertanda "asumsi" adalah keputusan agent, belum dikonfirmasi user.

## Lingkup

Package ini menghasilkan ringkasan laporan operasional dari data yang sudah ada di sistem: jumlah kamar dibersihkan dan riwayat order linen, per lokasi (Shinsaibashi dan Kuromon). Laporan bersifat baca saja: tidak mengubah data sumber.

- Asumsi — keputusan agent, belum dikonfirmasi user: dua jenis laporan awal, harian dan bulanan. Laporan lain (biaya, kinerja staf) ditunda.
- Asumsi — keputusan agent, belum dikonfirmasi user: pembaca laporan adalah user sendiri dan mungkin pihak manajemen; format salin-ke-sheet/teks lebih penting daripada tampilan rumit.
- Logika ditulis sebagai TypeScript murni dengan unit test.

## Input

- Jumlah kamar dibersihkan per hari per lokasi (`DayCount` dari scraper, tampilan 月) dan rincian per kamar (`RoomDay`, tampilan 日: tipe, status 清掃, 泊数, 大人/小人).
- Status bersih per kamar (清掃待ち, 清掃中, 確認待ち, 清掃済) untuk membedakan yang sudah selesai dari yang masih terjadwal.
- Riwayat order linen dari `@osaka/linen`: vendor, lokasi, tanggal 発注 dan 納品, jumlah per item (setelah buffer dan pembulatan kemasan), input manual 回収袋/リネン袋.
- Override manual dan baris `unassigned`/`duplicates` sebagai catatan kualitas data.
- Rentang tanggal dan lokasi dipilih user.

## Aturan

- Hanya satu sumber kebenaran per angka: jumlah kamar dari scraper, jumlah order dari riwayat order tersimpan. Laporan tidak menghitung ulang rumus linen.
- Angka harus bisa ditelusuri: tampilkan waktu sync terakhir dan versi data yang dipakai.
- Hari yang belum lewat ditandai "terjadwal", bukan "selesai". Hanya 清掃済 yang dihitung selesai.
- Booking tanpa nomor kamar dan entri ganda dilaporkan terpisah sebagai catatan, tidak ikut ditambahkan diam-diam ke total.
- Data tidak lengkap (sync belum pernah jalan untuk hari itu) ditulis sebagai "tidak ada data", bukan nol.
- Asumsi — keputusan agent, belum dikonfirmasi user: bulan laporan mengikuti kalender (tanggal 1 sampai akhir bulan), bukan periode tagihan.

## Output

- Harian per lokasi: jumlah kamar, rincian tipe kamar, jumlah selesai vs belum, catatan data (unassigned, duplikat).
- Bulanan per lokasi: total kamar, rata-rata dan puncak per hari, daftar order linen (tanggal, vendor, item) beserta total per item.
- Format teks/tabel siap salin ke sheet atau chat; ekspor berkas (CSV/Excel) ditunda sampai diminta.

## Pertanyaan terbuka

- Siapa pembaca laporan dan format apa yang sudah dipakai (Excel, Chatwork)?
- Apakah laporan memerlukan data keuangan (biaya linen per order, harga vendor)? Harga tidak ada di repo.
- Apakah perlu pembanding antar bulan atau hanya ringkasan satu periode?
- Apakah kinerja staf (kamar per orang) masuk laporan? Itu bergantung pada package shift dan data penugasan yang belum ada.
- Seberapa lama riwayat order disimpan, dan di mana (database Neon di apps/web belum disiapkan)?

## Keputusan implementasi

Semua poin di bawah adalah keputusan agent, belum dikonfirmasi user.

- `rooms` harian = kamar bernomor tanpa duplikat; baris tanpa nomor (`unassigned`) dan nomor ganda (`duplicates`) dilaporkan terpisah. Akibatnya angka bisa lebih kecil dari header 月 (yang menghitung unassigned).
- Tanggal > `today` = `scheduled` (selesai selalu 0); tanggal <= today = `past`. Hanya `清掃済` selesai. Baris tipe null dihitung di grup `(unassigned)`.
- Data tidak ada (`rows` undefined / hari tanpa `DayCount`) = `no-data` / `missingDays`, tidak pernah nol. Rata-rata dihitung atas hari yang punya data.
- Order bulanan difilter per lokasi dan `orderDate` (bukan 納品) di bulan kalender. `OrderRecord` dibuat di package ini (jumlah final); tidak ada harga/biaya, tidak ada perbandingan antar bulan, tidak ada kinerja staf.
- `DataSource` (syncedAt, version) diisi pemanggil; hanya diteruskan ke keluaran. Format keluaran: teks TSV.
