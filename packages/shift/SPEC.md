# Shift: spec (hasil brainstorm)

Status: draft brainstorm agent. Semua yang bertanda "asumsi" adalah keputusan agent, belum dikonfirmasi user.

## Lingkup

Package ini membantu menyusun jadwal shift staf pembersih per lokasi (Shinsaibashi dan Kuromon) berdasarkan beban kerja harian: jumlah kamar yang dibersihkan per hari dari scraper minpakuIN (tampilan 月 dan 日). Package TIDAK mengurus gaji, absensi, atau komunikasi ke staf.

- Asumsi — keputusan agent, belum dikonfirmasi user: yang dijadwalkan staf pembersih (清掃員). Apakah resepsionis/staf lain ikut belum diketahui.
- Asumsi — keputusan agent, belum dikonfirmasi user: tool hanya menyarankan jumlah staf dan draf jadwal; manusia yang menetapkan. Tidak ada penjadwalan otomatis tanpa persetujuan.
- Logika bisnis ditulis sebagai TypeScript murni dengan unit test (seperti linen).

## Input

- Jumlah kamar per hari per lokasi (`DayCount`, dari `parseMonth`) dan daftar kamar per hari (`RoomDay`, dari `parseDay`): tipe kamar, jam CO dan jam CI. Jam CO/CI menentukan jendela kerja bersih.
- Daftar staf: nama, lokasi yang bisa ditangani, hari tersedia, hari libur/izin. Diinput manual.
- Kapasitas kerja: berapa kamar per orang per shift. Belum diketahui angkanya, diinput user sebagai pengaturan, bukan konstanta di kode.
- Waktu bersih per tipe kamar (opsional). Asumsi — keputusan agent, belum dikonfirmasi user: tipe dengan banyak kasur butuh waktu lebih lama; apakah itu benar belum diketahui.
- Booking `unassigned` (tanpa nomor kamar) tetap dihitung sebagai beban, karena jumlah kamar di header 月 sudah mencakupnya.

## Aturan

- Beban per hari per lokasi = jumlah kamar dibersihkan. Staf yang dibutuhkan = beban dibagi kapasitas per orang, dibulatkan ke atas, minimum sesuai pengaturan.
- Tidak boleh menjadwalkan staf di hari libur/izinnya atau di lokasi yang tidak dia tangani.
- Hari dengan beban nol tidak butuh staf; hari beban tinggi (menjelang 年末年始) memicu peringatan bila staf tersedia kurang dari kebutuhan.
- Data hari jauh bisa berubah. Tandai hari yang sumber datanya perkiraan dan hitung ulang setelah sync ulang; tampilkan selisih terhadap jadwal sebelumnya.
- Override manual (tambah/kurangi staf pada hari tertentu) menimpa saran otomatis dan tetap tercatat.
- Asumsi — keputusan agent, belum dikonfirmasi user: satu orang bisa diatur ke beberapa lokasi dalam satu hari hanya kalau diizinkan eksplisit; default tidak.

## Output

- Per hari per lokasi: beban (kamar), staf dibutuhkan, staf terjadwal, selisih, dan peringatan.
- Draf jadwal mingguan/bulanan (tabel hari x staf) yang bisa disalin ke sheet atau grup chat, bukan dikirim otomatis.
- Daftar hari kekurangan staf dan hari dengan perubahan sejak sync terakhir.

## Pertanyaan terbuka

- Siapa yang dijadwalkan (staf tetap, paruh waktu, vendor luar)? Berapa lokasi per orang?
- Kapasitas kamar per orang per shift dan apakah berbeda per tipe kamar atau per lokasi.
- Jam shift: tetap (contoh mengikuti jendela CO-CI) atau fleksibel?
- Aturan kerja: maksimum hari berturut-turut, hari libur wajib, batas jam. Belum diketahui, jangan ditebak di kode.
- Siapa yang mengubah jadwal dan bagaimana staf diberi tahu (di luar lingkup awal)?
- Apakah ada sumber jadwal yang sudah ada (Excel/Chatwork) yang harus ditiru formatnya?

## Keputusan implementasi

Semua poin di bawah adalah keputusan agent, belum dikonfirmasi user.

- `capacityPerStaff` wajib diisi pemanggil (error kalau <= 0). `minStaffOnWorkDay` default 0, `highLoadRooms` default undefined (peringatan beban tinggi mati). Tidak ada angka di kode.
- Staf dibutuhkan = ceil(kamar / kapasitas), beban 0 → 0, selain itu minimal `minStaffOnWorkDay`. Kapasitas tidak dibedakan per tipe kamar/lokasi; waktu bersih per tipe belum diimplementasi.
- Draf jadwal greedy: per tanggal, per lokasi sesuai urutan input, ambil staf tersedia dengan penugasan paling sedikit. Tanpa aturan hari berturut-turut/jam kerja. Satu orang satu lokasi per hari kecuali `multiSite: true`.
- Override = delta jumlah staf dibutuhkan per tanggal+lokasi (bukan memilih nama staf); tercatat di `DayPlan.override`.
- "Perkiraan" = tanggal >= `estimatedFrom` (parameter). Peringatan: `shortage`, `estimated`, `highLoad`.
- Selisih sync dihitung `diffPlans(prev, next)` pada draf (kamar, kebutuhan, nama staf).
- Format keluaran: TSV tanggal x staf, sel = kode lokasi.
