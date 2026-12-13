# TASKS

## Linen (packages/linen) — lihat packages/linen/SPEC.md
- ✅ Brainstorm linen (vendor, jendela kebutuhan, aturan pemakaian, format order, buffer)
- [ ] Cek minpakuIN: seberapa jauh data ke depan, apakah daftar harian cukup tanpa buka detail tiap kamar, baris tanpa nomor kamar
- [ ] Acceptance test: 3-4 skenario nyata dari user (pesan Jumat, pesan tengah minggu, menjelang 年末年始)
- [ ] Kalender vendor: jadwal 納品, lead time, hari libur manual, jendela kebutuhan (TS murni + unit test)
- [ ] Parser tipe kamar: D/S/SF, prefix 高_, mapping nomor kamar ke tipe, error untuk tipe tidak dikenal (+ unit test)
- [ ] Pemakaian per kamar: handuk (faktor f dari 泊数), pillow, sheet, duvet, bath mat, 抜き上げタオル per lokasi (+ unit test)
- [ ] Order: agregasi per vendor/lokasi, tiga angka, buffer, pembulatan ke kemasan (+ unit test)
- [ ] Scraper minpakuIN (baca saja, jalan lokal atau worker, bukan di Vercel) + snapshot fixture
- [ ] Override manual (key lokasi + tanggal + kamar) dan diff terhadap sync
- [ ] Form order: output siap salin ke sheet Excel, input manual 回収袋 / リネン袋

## Platform
- [ ] Putuskan stack: T3 (Next.js, tRPC, Drizzle, Neon) di apps/web, deploy ke Vercel. Cek dukungan Bun di Vercel dan opsi auth di create-t3-app saat scaffolding
- [ ] Setup apps/web (T3), database dev dan production terpisah (Neon)
- [ ] Panel: tombol sync data, tampilan hasil linen

## Lainnya
- [ ] Brainstorm package shift dan report
