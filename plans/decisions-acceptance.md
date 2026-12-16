# Keputusan acceptance test linen

File: `packages/linen/src/acceptance.test.ts` (10 test, 4 skenario). Tidak ada file non-test diubah.

- T2 default = hari 納品 berikutnya setelah T (bukan input user). ICROSS Jumat -> T Senin, T2 Selasa, jadi pesan menutup Selasa saja.
- Jendela panjang = stockDays >= 3 (LONG_WINDOW_DAYS). Pesan Rabu ICROSS (stok 2 hari) sengaja diberi pengali 2 untuk membuktikan pengali tidak dipakai.
- Rumus pesan dipakai sesuai kode: total x (100 + buffer% x pengali)/100 - stok, ke atas per kemasan. Stok tidak diisi = stockNeed, jadi pesan = orderNeed (+ buffer).
- Libur 年末年始 (skenario 3) diasumsikan 12-29 s/d 01-03 untuk kedua vendor; angka ini murni asumsi test, bukan jadwal asli vendor.
- Hari libur tetap dihitung sebagai hari pemakaian (hanya memblokir 納品), jadi jendela Hikari jadi 9 hari.
- Skenario 3: pemakaian dibuat sederhana (801 + 802 tiap hari, 803 hanya 12-31 dan 01-01).
- Kamar `OUT→空` tanpa 計人数 diuji lewat 802 12-18 (kapasitas 4 orang, f=2).
- Override dipakai lewat `applyOverrides`; baris `cleaned=false` difilter di helper test (sesuai doc override.ts: caller yang memfilter).
- Kantong (回収袋/リネン袋) = input manual, tidak dibulatkan.

## Bug

Tidak ada ditemukan; semua angka hitung tangan cocok dengan kode.
