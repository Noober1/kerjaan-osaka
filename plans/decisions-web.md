# Keputusan apps/web (dibuat tanpa user, silakan koreksi)

- Stack: Next.js 16 (App Router) + Drizzle + Neon (postgres) + Vercel. Scaffold manual (create-t3-app interaktif). (SUPERSEDED: lihat bagian SQLite lokal di bawah)
- tRPC DITUNDA: server action + server component cukup untuk satu panel (YAGNI). Tambah tRPC kalau perlu API untuk klien lain.
- Tailwind tidak dipakai: satu `globals.css` polos.
- Bun di Vercel: didukung (Bun runtime beta; Next.js termasuk). Perlu `bun.lock` ter-commit dan `"bunVersion"` di `vercel.json` kalau mau runtime Bun; install pakai Bun terdeteksi dari bun.lock. Default Node runtime juga jalan. Belum diuji deploy. Sumber: vercel.com/docs/functions/runtimes/bun. (SUPERSEDED: lihat bagian SQLite lokal di bawah)
- Auth: tanpa library. Satu shared secret `PANEL_PASSWORD` lewat HTTP Basic di `src/proxy.ts` (Next 16 mengganti `middleware`). Kosong: terbuka di dev, 503 di production. Ganti ke Auth.js/Clerk kalau perlu multi-user.
- DB dev/prod dipisah lewat `DATABASE_URL` (Neon branch/project berbeda). Akses DB lazy (`db()`), build tidak butuh DB. Migrasi: `bun run db:generate` lalu `db:migrate` (folder `drizzle/` belum dibuat, user jalankan). (SUPERSEDED: lihat bagian SQLite lokal di bawah)
- Skema: `sync_snapshots` (tiap sync = baris baru; terbaru vs sebelumnya per lokasi+tanggal = diff), `overrides`, `manual_unassigned`, `vendor_holidays`, `buffer_settings` (pct per item + pengali jendela panjang per lokasi).
- Sync: server action memanggil `scrapeSyncDay` untuk semua tanggal jendela dua vendor, dua lokasi. Hanya jalan di PC lokal (Chrome CDP login minpakuIN). Di Vercel (`process.env.VERCEL`) tampil error jelas. Serial, bisa lama. (Catatan Vercel di sini superseded: server jalan di PC kantor.)
- Input manual `unassigned`: kamar wajib (divalidasi tabel nomor kamar), tipe opsional (divalidasi silang), 計人数/泊数. Digabung ke SyncRow oleh `mergeUnassigned`. Kalau kamar sudah ada di sync: baris sync menang, bentrok ditampilkan.
- `duplicates` ditampilkan sebagai peringatan; hanya baris pertama dipakai (perilaku toSyncRows).
- Override dari DB ikut dihitung di order (cleaned=false mengeluarkan kamar), tapi UI untuk membuat override BELUM ada. UI buffer juga belum (baca dari DB, isi lewat SQL).
- Stok & kantong: input di form GET (query string), tombol Hitung. Tidak disimpan di DB.
- Hari libur vendor: form kecil di panel.
- Root: `apps/web` dikeluarkan dari `tsconfig.json` root (butuh jsx/dom); `bun run typecheck` root menjalankan juga typecheck apps/web.
- TASKS.md tidak diubah.

## Ganti DB: Neon -> SQLite lokal (16 Des 2026, atas permintaan user)
- Server jalan di PC kantor, bukan Vercel. Drizzle `sqlite-core` + `bun:sqlite`, file `DB_FILE` (default `data/osaka.db`, di .gitignore).
- jsonb -> text mode json, timestamp -> integer mode timestamp, boolean -> integer mode boolean.
- Migrasi dibuat `drizzle-kit generate`, dijalankan otomatis saat `db()` pertama (folder `drizzle/`, bisa diubah lewat `MIGRATIONS_DIR`).
- Next harus jalan di runtime Bun (`bun --bun next ...`) karena `bun:sqlite`. Catatan Vercel di atas tidak berlaku lagi.
- Binary tunggal belum dikerjakan: `bun build --compile` + Next tidak resmi; opsi: `output: "standalone"` dijalankan Bun.

## Override manual + buffer UI (16 Des 2026, diputuskan tanpa user)
- Override: satu form per lokasi (site+tanggal+kamar; 計人数, 泊数, centang "batal bersihkan"). Simpan = upsert; "ubah" hanya mengisi form (`?editO=`). Kosong = pakai nilai sync. cleaned hanya bisa false (tidak ada "paksa dibersihkan").
- `original` diambil dari snapshot sync terbaru site+tanggal lewat `createOverride` (kamar tidak ada di sync = null). Setiap simpan ulang, `original` di-snapshot ulang (sama dengan konfirmasi ulang terhadap sync sekarang). Daftar override tampil nilai sync -> nilai override, dan peringatan "sync berubah sejak dikoreksi" (stale).
- Validasi di `lib/inputs.ts` (dipanggil server action): lokasi, tanggal, kamar via tabel kamar; 計人数 0-99 bulat, 泊数 1-99 bulat; buffer 0-1000 %; pengali 1-10.
- Bug ditemukan: baris `buffer_settings` berisi item kedua vendor, tapi `vendorOrder` menolak item vendor lain. `buildOrder` sekarang menyaring buffer per vendor (`bufferForVendor`). Buffer sebelumnya sudah diteruskan ke perhitungan order (pct + pengali), jadi tidak ada perubahan lain.
- Buffer: form `<details>` per lokasi; kosong/0 = tidak disimpan. Pengali hanya berlaku jendela stok >= LONG_WINDOW_DAYS (3).
- Tidak ada perubahan skema; tidak perlu migrasi baru.

## UI: Tailwind v4 + shadcn/ui (2026-12-16)
- Tailwind v4 via `@tailwindcss/postcss` (postcss.config.mjs), theme CSS variables in `src/app/globals.css`; `components.json` + `@/*` path alias in tsconfig. `shadcn add` generated `src/components/ui/*` (button, input, label, card, table, badge, alert, separator, textarea); its `cn` import was replaced with `src/lib/utils.ts` (clsx + tailwind-merge). Select/checkbox/collapsible dropped: native `<select>`, `<input type=checkbox>`, `<details>` keep `form=`/`name` semantics intact.
- Per-site Cards stacked (not tabs): tabs would unmount inputs of the GET form and lose stock values. Vendor tables single column; on phone the sync-need/pesan-need/total columns are hidden (sm:) leaving Item, Stok kamu (placeholder `kosong = N`), PESAN. (SUPERSEDED oleh keputusan Tabs di bawah.)
- Form wiring unchanged: one GET form, `form=` targets, `DeleteForm` per row, all field names. Only new client component: `CopyButton` (navigator.clipboard).
- `bun run package` unchanged and works (standalone serves CSS, Basic auth 401/200 verified).
- Site Cards moved into shadcn Tabs (src/components/site-tabs.tsx, forceMount + data-[state=inactive]:hidden so the GET form still submits both sites' stock inputs). Active tab: ?tab= (hidden input in GET form) + sessionStorage for action redirects, default kuromon. Order tables first; manual input, overrides, buffer are collapsed <details> (manual/override auto-open when unassigned exists / editing).
- Sync progress: `SyncButton` (client, useFormStatus) disables while pending (no double submit), shows elapsed seconds and k/N bar. Progress = `GET /api/sync-progress` (read-only, behind the proxy): no `after` returns max snapshot id as baseline, `?after=<id>` counts newer rows (id baseline avoids browser/server clock skew). Final state still via ?ok/?error alert.
- Tab kept across redirects without touching forms: `back()` in actions.ts reads `?tab=` from the Referer (`tabFromReferer`, unit tested); SiteTabs mirrors the active tab (also restored from sessionStorage) into the address bar. `back()` is now async, call sites `return back(...)`.
- Dark mode: dark is default; Gelap/Terang/Sistem toggle (src/components/theme-toggle.tsx) persisted in localStorage 	heme, applied as dark class on <html> by an inline script in layout.tsx (no flash). globals.css has a .dark token set; status colors (alert/diff badges) use dark: variants in page.tsx.
- Buffer per vendor: tiap lokasi punya satu form per vendor (ICROSS, Hikari) + form "Umum" untuk pengali jendela panjang (skema DB tetap: satu pengali per lokasi, dipakai semua vendor di linen). `saveBuffer` membaca baris tersimpan lalu `mergeBuffer` hanya mengganti item vendor yang disimpan (atau pengali), jadi simpan satu vendor tidak menghapus vendor lain. Field `vendor` baru di form ("ICROSS"|"Hikari"|"umum"); id form `b-<site>-<scope>`.
