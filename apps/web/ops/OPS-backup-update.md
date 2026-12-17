# Backup, restore, update, rollback

Semua perintah dijalankan di PowerShell. Script ada di `dist\ops\` (`dist` = hasil `bun run package`). Backup dan restore boleh dari folder `dist`. **Update dan rollback jalankan dari folder induk `dist`** (`cd ..`), karena PowerShell yang sedang berada di dalam `dist` mengunci folder itu dan rename gagal.
Kalau PowerShell menolak menjalankan script, awali dengan `powershell -ExecutionPolicy Bypass -File ...` seperti contoh di bawah.

## Peringatan penting

Backup disimpan di folder lain **di PC yang sama**. Kalau disk PC rusak, data dan backup hilang bersamaan.
**Salin folder backup ke luar PC secara berkala** (flashdisk, NAS, atau cloud), misalnya seminggu sekali.

## 1. Backup

Backup memakai `VACUUM INTO` (snapshot konsisten), jadi aman walau panel sedang jalan. Hasil: `osaka-YYYYMMDD-HHmmss.db`.

```powershell
powershell -ExecutionPolicy Bypass -File ops\backup.ps1
```

- Folder tujuan: `-BackupDir D:\backup-osaka`, atau tulis `BACKUP_DIR=D:\backup-osaka` di `.env.local`. Bila tidak diisi: `data\backups` (satu disk dan satu folder dengan DB, kurang aman; sebaiknya isi dengan folder lain).
- Jumlah salinan terbaru yang disimpan: `-Keep 14` (default 14) atau `BACKUP_KEEP=14` di `.env.local`. Yang lebih lama dihapus otomatis. `BACKUP_KEEP` di bawah 1 ditolak; `-Keep 0` (atau tanpa `-Keep`) berarti pakai `BACKUP_KEEP`/default 14.
- `.env.local` mengalahkan environment proses (sama seperti `start.cmd`). Path relatif (`DB_FILE`, `BACKUP_DIR`) dihitung dari folder `dist`.
- `-Daily`: lewati bila backup hari ini sudah ada.
- Gagal = pesan `BACKUP FAILED` dan kode keluar 1.

### Jadwal otomatis

PC dimatikan tiap hari, jadi jadwal pakai dua pemicu: saat logon dan setiap hari jam 12:00. Dobel di hari yang sama tidak masalah (`-Daily`).

Cek dulu (tidak mengubah apa pun):

```powershell
powershell -ExecutionPolicy Bypass -File ops\install-backup-task.ps1 -DryRun -BackupDir D:\backup-osaka
```

Daftarkan (jalankan sebagai akun Windows yang menjalankan panel, tanpa admin):

```powershell
powershell -ExecutionPolicy Bypass -File ops\install-backup-task.ps1 -BackupDir D:\backup-osaka -Keep 14
```

Task bernama `OsakaPanelBackup`. Menjalankan ulang script menggantikan task lama. Hapus: `Unregister-ScheduledTask -TaskName OsakaPanelBackup -Confirm:$false`.
Jangan lupa cek berkala bahwa file baru muncul di folder backup.

## 2. Restore

1. Pilih file backup, misalnya `D:\backup-osaka\osaka-20261217-120001.db`.
2. Jalankan:

```powershell
powershell -ExecutionPolicy Bypass -File ops\restore.ps1 -Backup D:\backup-osaka\osaka-20261217-120001.db
```

- Menolak jalan bila panel masih hidup (cek port). Hentikan panel dulu (bila auto-start aktif tidak ada jendela: `Stop-ScheduledTask OsakaControlPanel`; bila manual, tutup jendela `start.cmd`), atau tambah `-Force` agar script mematikannya (task dihentikan dan loop `start.cmd` ikut dimatikan).
- DB saat ini disimpan dulu sebagai `data\osaka.db.before-restore-<waktu>` (tidak pernah ditimpa; hapus manual bila sudah tidak perlu). File `osaka.db-journal` sisa panel yang dimatikan paksa diproses SQLite lebih dulu lalu dibuang.
- File hasil restore dicek dengan `PRAGMA integrity_check`. Bila gagal, DB sebelumnya dikembalikan otomatis.
- Panel tidak dinyalakan lagi (setelah `-Force`, panel tetap mati karena loop `start.cmd` ikut dimatikan). Nyalakan dengan `Start-ScheduledTask OsakaControlPanel` (auto-start) atau `start.cmd`.
- Uji restore minimal sekali sebelum beta (syarat exit beta).

## 3. Update ke versi baru

1. Di mesin build: `bun run package` (butuh internet), lalu kompres folder `dist` jadi zip, atau bawa foldernya. Salin ke PC kantor.
2. Di PC kantor, dari **folder induk** `dist` (bukan dari dalam `dist`):

```powershell
cd ..
powershell -ExecutionPolicy Bypass -File dist\ops\update.ps1 -New C:\Users\...\dist-baru.zip
```

`-New` boleh folder atau `.zip`. Script berjalan berurutan:

1. Menyiapkan versi baru di `dist.new` (cek `start.cmd` dan `server.js` ada).
2. Backup DB ke `BACKUP_DIR` (env atau `.env.local`; `update.ps1` tidak punya `-BackupDir`). Gagal = update dibatalkan, belum ada yang berubah.
3. Mematikan panel.
4. Menyalin `data\` dan `.env.local` lama ke versi baru (disalin, bukan dipindah).
5. Dist lama jadi `dist.prev`, dist baru menempati `dist`, lalu panel dinyalakan.

Bila ada langkah gagal setelah panel dimatikan, dist lama dikembalikan dan dinyalakan lagi. Bila panel baru gagal start, dist baru disimpan sebagai `dist.failed-<waktu>` untuk diperiksa. `-NoStart` = jangan nyalakan panel.
Migrasi DB jalan otomatis saat panel pertama kali memakai DB, dan hanya maju. Setelah update, cek panel di browser dan coba sync.

Catatan: mematikan panel = `Stop-ScheduledTask OsakaControlPanel` + mematikan loop `cmd.exe` induk + `bun.exe`, jadi loop restart `start.cmd` tidak menyalakan panel lama lagi dan folder tidak terkunci. Menyalakan panel memakai `Start-ScheduledTask` bila task ada, selain itu `conhost --headless` (tanpa jendela).

## 4. Rollback

Dipakai bila versi baru bermasalah. Migrasi hanya maju, jadi versi lama tidak boleh memakai DB hasil migrasi baru; rollback mengembalikan **kode dan DB** ke kondisi sebelum update.

```powershell
cd ..
powershell -ExecutionPolicy Bypass -File dist\ops\rollback.ps1
```

Rollback menolak jalan bila `DB_FILE` berada di luar folder `dist` (DB itu tidak ikut kembali bersama kode); pakai `restore.ps1` dengan file backup.

1. Mematikan panel.
2. Dist saat ini jadi `dist.failed-<waktu>`, `dist.prev` kembali jadi `dist` (isi `data\` di dalamnya = DB sebelum update), panel dinyalakan.
3. Data yang diinput **setelah** update tetap ada di `dist.failed-<waktu>\data` (tidak digabung). Ambil manual bila perlu.

Rollback hanya bisa satu langkah (satu `dist.prev`). Update berikutnya menimpa `dist.prev` lama. Bila perlu kembali lebih jauh, pakai file backup dan `restore.ps1`.
Backup yang dibuat sebelum update juga ada di folder backup (file terbaru sebelum waktu update).

## Ringkasan

| Perlu | Perintah |
|---|---|
| Backup manual | `ops\backup.ps1` |
| Jadwal backup | `ops\install-backup-task.ps1` (`-DryRun` untuk cek) |
| Kembalikan DB | `ops\restore.ps1 -Backup <file>` |
| Update | `ops\update.ps1 -New <folder atau zip>` |
| Batalkan update | `ops\rollback.ps1` |
