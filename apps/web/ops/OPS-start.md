# Operasi: start, log, autostart

Semua path relatif terhadap folder `dist/` (hasil `bun run package`). Script ops disalin ke `dist/ops/`.

## Log
- `data/logs/server.log` berisi stdout+stderr server (append).
- Rotasi dilakukan saat `start.cmd` dijalankan: jika `server.log` > 5 MB, jadi `server.log.1` (lama bergeser ke `.2`, `.3`; `.3` dihapus). Maksimal 3 file lama.
- Rotasi tidak terjadi saat server sedang jalan terus; restart (reboot/logon/task restart) memicunya.
- Lihat log live: `Get-Content data\logs\server.log -Wait -Tail 50`

## Pasang autostart (jalan saat logon, restart jika mati)
Jalankan PowerShell sebagai user yang akan login (tidak perlu admin):
```powershell
cd dist\ops
.\install-autostart.ps1 -WhatIf     # dry-run, cetak perintah, tidak mengubah apa pun
.\install-autostart.ps1             # daftarkan task "OsakaControlPanel"
Start-ScheduledTask -TaskName OsakaControlPanel   # opsional, start sekarang
```
Task: trigger saat logon user ini, jendela hidden, tanpa batas waktu, restart otomatis (tiap 1 menit, sampai 999x) bila gagal/mati.
Override `PORT`/`HOSTNAME`/`DB_FILE` lewat `.env.local` di folder `dist/`.

## Copot
```powershell
.\uninstall-autostart.ps1 -WhatIf
.\uninstall-autostart.ps1
```

## Checklist tes reboot
1. Jalankan `install-autostart.ps1`, pastikan `Get-ScheduledTask OsakaControlPanel` ada.
2. Restart PC, login.
3. Tunggu ~30 detik, buka `http://127.0.0.1:3000` (atau PORT Anda): halaman login muncul.
4. Cek `data\logs\server.log` terisi log startup baru.
5. Tes restart: `Stop-Process -Name bun -Force`, tunggu ~1 menit, panel hidup lagi.
6. Catatan: task jalan saat logon, bukan saat boot. Aktifkan auto-login Windows jika PC tidak dilogin manual.
