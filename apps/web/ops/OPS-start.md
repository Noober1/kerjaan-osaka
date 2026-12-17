# Operasi: start, log, autostart

Semua path relatif terhadap folder `dist/` (hasil `bun run package`). Script ops disalin ke `dist/ops/`.

## Log
- `data/logs/server.log` berisi stdout+stderr server (append).
- Rotasi dilakukan saat `start.cmd` dijalankan: jika `server.log` > 5 MB, jadi `server.log.1` (lama bergeser ke `.2`, `.3`; `.3` dihapus). Maksimal 3 file lama.
- Rotasi tidak terjadi saat server sedang jalan terus; setiap (re)start loop di `start.cmd` memicunya.
- Lihat log live: `Get-Content data\logs\server.log -Wait -Tail 50`

## Pasang autostart (jalan saat logon, restart jika mati)
Jalankan PowerShell sebagai user yang akan login (tidak perlu admin):
```powershell
cd dist\ops
powershell -ExecutionPolicy Bypass -File .\install-autostart.ps1 -WhatIf   # dry-run, tidak mengubah apa pun
powershell -ExecutionPolicy Bypass -File .\install-autostart.ps1           # daftarkan task "OsakaControlPanel" (jangan ganti nama; script ops hanya mengenal nama ini atau env OSAKA_TASK_NAME)
Start-ScheduledTask -TaskName OsakaControlPanel   # opsional, start sekarang
```
Task: trigger saat logon user ini, tanpa batas waktu, dijalankan lewat `conhost.exe --headless` (tanpa jendela). Restart bila server mati ditangani loop di `start.cmd` (tunggu 60 detik, lalu jalan lagi), bukan oleh Task Scheduler (setting restart-on-failure ada tapi tidak diandalkan).
Jika jendela cmd tetap terlihat, JANGAN ditutup: menutupnya mematikan server.
Override `PORT`/`HOSTNAME`/`DB_FILE` lewat `.env.local` di folder `dist/`.

## Copot
```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall-autostart.ps1 -WhatIf
powershell -ExecutionPolicy Bypass -File .\uninstall-autostart.ps1
```

## Checklist tes reboot
1. Jalankan `install-autostart.ps1`, pastikan `Get-ScheduledTask OsakaControlPanel` ada.
2. Restart PC, login.
3. Tunggu ~30 detik, buka `http://127.0.0.1:3000` (atau PORT Anda): halaman login muncul.
4. Cek `data\logs\server.log` terisi log startup baru.
5. Tes restart: matikan hanya proses di port 3000: `Get-NetTCPConnection -LocalPort 3000 -State Listen | % { Stop-Process -Id $_.OwningProcess -Force }`, tunggu ~1 menit (loop `start.cmd` menjalankan ulang), panel hidup lagi.
6. Catatan: task jalan saat logon, bukan saat boot. Aktifkan auto-login Windows jika PC tidak dilogin manual.
