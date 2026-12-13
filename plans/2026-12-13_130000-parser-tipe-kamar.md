# Plan: Parser tipe kamar (D/S/SF, prefix 高_, nomor kamar → tipe)

**Ringkasan (Indonesia):** Satu modul TS murni baru `packages/linen/src/roomType.ts` + unit test. Tiga fungsi: `parseRoomType` (kode → jumlah kasur `{D,S,SF}`), `roomTypeOf` (lokasi + nomor kamar → jumlah kasur, dari tabel SPEC), `checkRoom` (validasi silang kolom tipe di daftar dengan tabel). Input tak dikenal selalu `throw` (pesan Indonesia), tidak pernah dihitung 0. Tanpa dependency.

**Keputusan user:** mismatch daftar vs tabel → throw error; format ketat (huruf besar ASCII, urutan segmen bebas, trim pinggir); lantai tidak divalidasi; branch baru `feat/linen-room-type`. Default: `Site = "shinsaibashi" | "kuromon"`; baris "Konfirmasi tabel nomor kamar" di SPEC.md tidak disentuh.

## Context
Sumber: TASKS.md (Linen) "Parser tipe kamar". Aturan dari `packages/linen/SPEC.md`:
- Kode contoh `D2_S1_SF1`: D = double, S = single, SF = single sofabed; angka = jumlah kasur.
- Prefix `高_` tidak mengubah jenis linen → diabaikan, tidak ada flag di output.
- Tipe dari dua digit terakhir nomor kamar. Kuromon: 01 `D2_S1`, 02 `D3`, 03 `D3_SF1`, 04 `D2_S1_SF1`. Shinsaibashi: 01 `D2`, 02 `D2`, 03 `S3_SF1`.
- Tipe tak dikenal harus error terlihat, bukan 0.
Konvensi dari `calendar.ts`: fungsi murni, JSDoc Indonesia, `throw new Error` Indonesia, test `bun:test` dengan regex pesan.

## Files
- `packages/linen/src/roomType.test.ts` (baru)
- `packages/linen/src/roomType.ts` (baru)
- `packages/linen/src/index.ts` (tambah `export * from "./roomType";`)
- `TASKS.md` (baris Parser tipe kamar `- [ ]` → `- ✅` setelah hijau)

## Steps (TDD, PowerShell)
1. `git checkout -b feat/linen-room-type`
2. Tulis `roomType.test.ts`; `bun test packages/linen` → merah (module not found).
3. Tulis `roomType.ts`; `bun test packages/linen` → hijau.
4. `index.ts` jadi:
   ```ts
   export * from "./calendar";
   export * from "./roomType";
   ```
5. `bun test` dan `bun run typecheck` lolos.
6. Manual testing bareng user; commit hanya setelah user bilang hijau; tandai ✅.

### `packages/linen/src/roomType.ts`
```ts
/** Jenis kasur: D = double, S = single, SF = single sofabed. */
export type BedKind = "D" | "S" | "SF";

/** Jumlah kasur per jenis. Jenis yang tidak ada di kode = 0. */
export type BedCounts = Record<BedKind, number>;

export type Site = "shinsaibashi" | "kuromon";

/** Tipe kamar per dua digit terakhir nomor kamar. Layout sama di semua lantai (SPEC). */
const ROOM_TYPES: Record<Site, Record<string, string>> = {
  kuromon: { "01": "D2_S1", "02": "D3", "03": "D3_SF1", "04": "D2_S1_SF1" },
  shinsaibashi: { "01": "D2", "02": "D2", "03": "S3_SF1" },
};

const SEGMENT = /^(D|SF|S)([1-9]\d*)$/;
const ROOM_NUMBER = /^[1-9]\d{2,3}$/;

/**
 * "D2_S1_SF1" → { D: 2, S: 1, SF: 1 }. Prefix "高_" diabaikan (tidak mengubah jenis linen).
 * Kode yang tidak dikenal → error, tidak pernah dihitung 0.
 */
export function parseRoomType(raw: string): BedCounts {
  const code = raw.trim().replace(/^高_/, "");
  const out: BedCounts = { D: 0, S: 0, SF: 0 };
  for (const seg of code.split("_")) {
    const m = SEGMENT.exec(seg);
    const kind = m?.[1] as BedKind | undefined;
    if (!m || !kind || out[kind] > 0) throw new Error(`Tipe kamar tidak dikenal: "${raw}"`);
    out[kind] = Number(m[2]);
  }
  return out;
}

function codeOf(site: Site, roomNumber: string): string {
  if (!Object.hasOwn(ROOM_TYPES, site)) throw new Error(`Lokasi tidak dikenal: ${site}`);
  const no = roomNumber.trim();
  // shortcut: lantai tidak divalidasi, cuma 2 digit terakhir; tambah cek lantai kalau ada nomor kamar palsu di data
  const code = ROOM_NUMBER.test(no) ? ROOM_TYPES[site][no.slice(-2)] : undefined;
  if (!code) throw new Error(`Nomor kamar tidak dikenal di ${site}: "${roomNumber}"`);
  return code;
}

/** Jumlah kasur menurut tabel nomor kamar. */
export function roomTypeOf(site: Site, roomNumber: string): BedCounts {
  return parseRoomType(codeOf(site, roomNumber));
}

/** Validasi silang kolom tipe di daftar dengan tabel nomor kamar. Beda → error. */
export function checkRoom(site: Site, roomNumber: string, rawType: string): BedCounts {
  const listed = parseRoomType(rawType);
  const expected = roomTypeOf(site, roomNumber);
  if (listed.D !== expected.D || listed.S !== expected.S || listed.SF !== expected.SF) {
    throw new Error(
      `Tipe kamar ${site} ${roomNumber} di daftar "${rawType}" tidak cocok dengan tabel (${codeOf(site, roomNumber)})`,
    );
  }
  return listed;
}
```

### `packages/linen/src/roomType.test.ts`
```ts
import { describe, expect, test } from "bun:test";
import { type Site, checkRoom, parseRoomType, roomTypeOf } from "./roomType";

describe("parseRoomType", () => {
  test("contoh SPEC", () => {
    expect(parseRoomType("D2")).toEqual({ D: 2, S: 0, SF: 0 });
    expect(parseRoomType("D3")).toEqual({ D: 3, S: 0, SF: 0 });
    expect(parseRoomType("D2_S1")).toEqual({ D: 2, S: 1, SF: 0 });
    expect(parseRoomType("D3_SF1")).toEqual({ D: 3, S: 0, SF: 1 });
    expect(parseRoomType("D2_S1_SF1")).toEqual({ D: 2, S: 1, SF: 1 });
  });
  test("S3_SF1: SF tidak terbaca sebagai S + F1", () => {
    expect(parseRoomType("S3_SF1")).toEqual({ D: 0, S: 3, SF: 1 });
  });
  test("prefix 高_ diabaikan", () => {
    expect(parseRoomType("高_D2")).toEqual({ D: 2, S: 0, SF: 0 });
    expect(parseRoomType("高_D2_S1_SF1")).toEqual({ D: 2, S: 1, SF: 1 });
  });
  test("spasi di pinggir di-trim, urutan segmen bebas", () => {
    expect(parseRoomType(" D2_S1 ")).toEqual({ D: 2, S: 1, SF: 0 });
    expect(parseRoomType("S1_D2")).toEqual({ D: 2, S: 1, SF: 0 });
  });
  test("tipe tidak dikenal → error, bukan 0", () => {
    const bad = [
      "", "高_", "D", "SF", "D0", "D01", "X2", "d2", "Ｄ２", "高＿D2",
      "D2_", "D2__S1", "D2-S1", "D2 S1", "D1_D1", "高_高_D2", "D2_高_S1",
    ];
    for (const b of bad) expect(() => parseRoomType(b)).toThrow(/Tipe kamar tidak dikenal/);
  });
});

describe("roomTypeOf", () => {
  test("Kuromon: semua baris tabel, lantai berapa pun", () => {
    expect(roomTypeOf("kuromon", "201")).toEqual(parseRoomType("D2_S1"));
    expect(roomTypeOf("kuromon", "1202")).toEqual(parseRoomType("D3"));
    expect(roomTypeOf("kuromon", "503")).toEqual(parseRoomType("D3_SF1"));
    expect(roomTypeOf("kuromon", "1104")).toEqual(parseRoomType("D2_S1_SF1"));
  });
  test("Shinsaibashi: semua baris tabel (801 = baris nyata 12/14 di SPEC)", () => {
    expect(roomTypeOf("shinsaibashi", "801")).toEqual(parseRoomType("D2"));
    expect(roomTypeOf("shinsaibashi", "1402")).toEqual(parseRoomType("D2"));
    expect(roomTypeOf("shinsaibashi", "303")).toEqual(parseRoomType("S3_SF1"));
  });
  test("nomor kamar tidak dikenal → error", () => {
    expect(() => roomTypeOf("shinsaibashi", "804")).toThrow(/Nomor kamar tidak dikenal/); // Shinsaibashi cuma 01-03
    for (const n of ["805", "800", "80", "12345", "0801", "801号室", "abc", ""]) {
      expect(() => roomTypeOf("kuromon", n)).toThrow(/Nomor kamar tidak dikenal/);
    }
  });
  test("lokasi tidak dikenal → error", () => {
    expect(() => roomTypeOf("namba" as Site, "801")).toThrow(/Lokasi tidak dikenal/);
    expect(() => roomTypeOf("toString" as Site, "801")).toThrow(/Lokasi tidak dikenal/);
  });
});

describe("checkRoom", () => {
  test("cocok (prefix 高_ tidak bikin beda)", () => {
    expect(checkRoom("shinsaibashi", "801", "高_D2")).toEqual({ D: 2, S: 0, SF: 0 });
    expect(checkRoom("kuromon", "1104", "D2_S1_SF1")).toEqual({ D: 2, S: 1, SF: 1 });
  });
  test("beda dengan tabel → error", () => {
    expect(() => checkRoom("kuromon", "801", "D2")).toThrow(/tidak cocok dengan tabel \(D2_S1\)/);
  });
  test("tipe di daftar rusak → error parse", () => {
    expect(() => checkRoom("kuromon", "801", "D2_X1")).toThrow(/Tipe kamar tidak dikenal/);
  });
});
```

## Verification
```powershell
bun test packages/linen
bun test
bun run typecheck
```

## Manual testing (untuk user, PowerShell, dari root repo)
`高` ditulis `高` supaya tidak rusak oleh code page PowerShell 5.1.
```powershell
bun -e "import {parseRoomType} from './packages/linen/src/roomType.ts'; console.log(parseRoomType('高_D2_S1'))"
bun -e "import {roomTypeOf} from './packages/linen/src/roomType.ts'; console.log(roomTypeOf('shinsaibashi', '801'), roomTypeOf('kuromon', '1104'))"
bun -e "import {checkRoom} from './packages/linen/src/roomType.ts'; try { checkRoom('kuromon', '801', 'D2') } catch (e) { console.log(e.message) }"
bun -e "import {parseRoomType} from './packages/linen/src/roomType.ts'; for (const t of ['D2_X1', 'd2', '高_']) { try { parseRoomType(t) } catch (e) { console.log(e.message) } }"
```
- [ ] `高_D2_S1` → `{ D: 2, S: 1, SF: 0 }`; prefix 高_ memang cuma tanda?
- [ ] Shinsaibashi 801 = D2, Kuromon 1104 = D2_S1_SF1. Cocok sama kamar asli?
- [ ] Coba beberapa nomor kamar yang kamu hafal di dua lokasi; tipenya benar semua?
- [ ] Kuromon 801 tapi daftar bilang `D2` → error "tidak cocok dengan tabel (D2_S1)". Oke?
- [ ] Kode aneh (`D2_X1`, `d2`, `高_` saja) → error, bukan 0.
- [ ] Ada tipe lain di 清掃リスト selain D/S/SF dan 高_ (lowercase, fullwidth, prefix lain)? Kalau ada, parser dilonggarkan.

## Commit message
Tulis file UTF-8 tanpa BOM lalu `git commit -F` (here-string lewat pipe membuat BOM).
```
feat(linen): parser tipe kamar (D/S/SF, prefix 高_, nomor kamar ke tipe)

parseRoomType, roomTypeOf, dan checkRoom untuk Shinsaibashi dan Kuromon.
Tipe atau nomor kamar tidak dikenal menjadi error, bukan dihitung 0.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
```

## Risks / out of scope
- Format nyata minpakuIN belum ada fixture; parser ketat bisa menolak data asli. Longgarkan (NFKC + uppercase) kalau terjadi.
- Lantai tidak divalidasi; `9901` lolos kalau suffix ada di tabel.
- `checkRoom` throw di baris pertama yang salah; caller try/catch per baris.
- Out of scope: pemakaian per kamar (pillow, handuk, sheet, duvet), mapping nama lokasi Jepang → `Site` (scraper), override, UI, penyimpanan, edit SPEC.md baris "Konfirmasi tabel".
