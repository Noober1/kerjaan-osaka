# Plan: Pemakaian linen per kamar (handuk faktor f, pillow, sheet, duvet, bath mat, 抜き上げタオル)

**Ringkasan (Indonesia):** Modul TS murni baru `packages/linen/src/roomUsage.ts` + unit test. Dua fungsi: `towelFactor(nights)` dan `roomUsage(input)` (pemakaian satu baris 清掃リスト dari jumlah kasur, 計人数, 泊数). Output record datar per item + flag `usedCapacity`. Input tidak valid → `throw` (pesan Indonesia). Tanpa dependency. Buffer, pembulatan kemasan, agregasi, jendela kebutuhan = task Order (di luar scope).

**Keputusan user:** 計人数 ada tapi 泊数 kosong → throw error; fallback kapasitas (計人数 kosong/0) → selalu f = 2, 泊数 diabaikan; 吹上タオル = 抜き上げタオル (key `nukiageTowel`); 抜き上げタオル default 8 di kedua lokasi (override per panggilan). Branch baru `feat/linen-room-usage`.

## Context
Sumber: TASKS.md (Linen) "Pemakaian per kamar"; aturan di `packages/linen/SPEC.md` ("Aturan pemakaian per kamar", dikonfirmasi user):
- Bath mat selalu 2. Pillow case per kasur: D 4, S 2, SF 1.
- Sheet dan duvet 1 set per kasur: D = double (hijau), S dan SF = single/semi-double (merah/pink).
- f: 泊数 1 → 1; 泊数 >= 2 → 2. Bath towel = 計人数 × f; face towel = 計人数 × f + 1 (toilet).
- Fallback 計人数 kosong/0: kapasitas D 2, S 1, SF 1; f = 2; ditandai "pakai kapasitas".
- 抜き上げタオル 8 per kamar (aslinya 5-8), variabel per lokasi. `高_` diabaikan (sudah di parseRoomType). `OUT→空` dihitung dengan angka booking berikutnya yang dioper caller.
- Dihitung per baris pembersihan, bukan per room-night (連泊 tanpa checkout tidak muncul di 清掃リスト).
Reuse dari `roomType.ts`: `BedKind`, `BedCounts`, `Site`, `parseRoomType`, `roomTypeOf`.

## Files
- `packages/linen/src/roomUsage.test.ts` (baru)
- `packages/linen/src/roomUsage.ts` (baru)
- `packages/linen/src/index.ts` (tambah `export * from "./roomUsage";`)
- `TASKS.md` (baris "Pemakaian per kamar" `- [ ]` → `- ✅` setelah hijau)

## Steps (TDD, PowerShell, dari root repo)
1. `git checkout -b feat/linen-room-usage`
2. Tulis `roomUsage.test.ts`; `bun test packages/linen` → merah (module not found).
3. Tulis `roomUsage.ts`; `bun test packages/linen` → hijau.
4. `index.ts` jadi tiga baris: `export * from "./calendar";`, `export * from "./roomType";`, `export * from "./roomUsage";`
5. `bun test` dan `bun run typecheck` lolos.
6. Manual testing bareng user; commit hanya setelah user bilang hijau; tandai ✅ di commit yang sama.

### `packages/linen/src/roomUsage.ts`
```ts
import type { BedCounts, BedKind, Site } from "./roomType";

/** 抜き上げタオル per kamar per lokasi. SPEC: 8 (aslinya 5-8), bisa diatur per lokasi. */
export const NUKIAGE_PER_ROOM: Record<Site, number> = { shinsaibashi: 8, kuromon: 8 };

const PILLOW_CASE: Record<BedKind, number> = { D: 4, S: 2, SF: 1 };
/** Kapasitas orang per kasur, dipakai kalau 計人数 kosong atau 0. */
const CAPACITY: Record<BedKind, number> = { D: 2, S: 1, SF: 1 };
const BED_KINDS: readonly BedKind[] = ["D", "S", "SF"];

export interface RoomUsageInput {
  site: Site;
  /** Jumlah kasur (hasil checkRoom / roomTypeOf). */
  beds: BedCounts;
  /** 計人数. Untuk OUT→空 = booking berikutnya. Kosong atau 0 → pakai kapasitas ranjang. */
  guests?: number;
  /** 泊数. */
  nights?: number;
  /** Override 抜き上げタオル per kamar. Default NUKIAGE_PER_ROOM[site]. */
  nukiagePerRoom?: number;
}

/** Pemakaian satu kamar untuk satu kali ganti linen (satu baris 清掃リスト). */
export interface RoomUsage {
  bathTowel: number;
  /** Termasuk +1 di toilet. */
  faceTowel: number;
  bathMat: number;
  pillowCase: number;
  /** Hikari シーツ ダブル 緑色 (kasur D). */
  sheetDouble: number;
  /** Hikari シーツ シングル ピンク色 (kasur S + SF). */
  sheetSingle: number;
  /** Hikari デュベ ダブル 緑タグ (kasur D). */
  duvetDouble: number;
  /** Hikari デュベ セミダブル 赤タグ (kasur S + SF). */
  duvetSemiDouble: number;
  nukiageTowel: number;
  /** true kalau 計人数 kosong/0 dan kapasitas ranjang dipakai. Tandai "pakai kapasitas" di tampilan. */
  usedCapacity: boolean;
}

function intAtLeast(v: number, min: number, name: string): number {
  if (!Number.isInteger(v) || v < min) throw new Error(`${name} tidak valid: ${v}`);
  return v;
}

function perBed(beds: BedCounts, weight: Record<BedKind, number>): number {
  return beds.D * weight.D + beds.S * weight.S + beds.SF * weight.SF;
}

/** Faktor handuk dari 泊数: 1 malam → 1, 2 malam atau lebih → 2. */
export function towelFactor(nights: number): 1 | 2 {
  return intAtLeast(nights, 1, "泊数") === 1 ? 1 : 2;
}

export function roomUsage(input: RoomUsageInput): RoomUsage {
  const { site, beds } = input;
  if (!Object.hasOwn(NUKIAGE_PER_ROOM, site)) throw new Error(`Lokasi tidak dikenal: ${site}`);
  for (const k of BED_KINDS) intAtLeast(beds[k], 0, `Jumlah kasur ${k}`);
  const capacity = perBed(beds, CAPACITY);
  if (capacity === 0) throw new Error("Kamar tanpa kasur");

  const guests = input.guests === undefined ? 0 : intAtLeast(input.guests, 0, "計人数");
  const usedCapacity = guests === 0;
  let f: 1 | 2;
  if (usedCapacity) {
    f = 2; // fallback selalu f = 2 (default aman SPEC), 泊数 diabaikan
  } else if (input.nights === undefined) {
    throw new Error(`泊数 kosong padahal 計人数 = ${guests}`);
  } else {
    f = towelFactor(input.nights);
  }
  const people = usedCapacity ? capacity : guests;
  const single = beds.S + beds.SF;

  return {
    bathTowel: people * f,
    faceTowel: people * f + 1,
    bathMat: 2,
    pillowCase: perBed(beds, PILLOW_CASE),
    sheetDouble: beds.D,
    sheetSingle: single,
    duvetDouble: beds.D,
    duvetSemiDouble: single,
    nukiageTowel: intAtLeast(input.nukiagePerRoom ?? NUKIAGE_PER_ROOM[site], 0, "抜き上げタオル per kamar"),
    usedCapacity,
  };
}
```

### `packages/linen/src/roomUsage.test.ts`
```ts
import { describe, expect, test } from "bun:test";
import { type Site, parseRoomType, roomTypeOf } from "./roomType";
import { NUKIAGE_PER_ROOM, roomUsage, towelFactor } from "./roomUsage";

const beds = parseRoomType;

describe("towelFactor", () => {
  test("泊数 1 → 1, 2 atau lebih → 2", () => {
    expect(towelFactor(1)).toBe(1);
    expect(towelFactor(2)).toBe(2);
    expect(towelFactor(7)).toBe(2);
  });
  test("泊数 tidak valid → error", () => {
    for (const n of [0, -1, 1.5, Number.NaN]) expect(() => towelFactor(n)).toThrow(/泊数 tidak valid/);
  });
});

describe("roomUsage: handuk", () => {
  test("contoh SPEC: 4 orang, 2 malam atau lebih = 8 bath + 9 face", () => {
    const u = roomUsage({ site: "kuromon", beds: beds("D2_S1_SF1"), guests: 4, nights: 2 });
    expect([u.bathTowel, u.faceTowel]).toEqual([8, 9]);
    const u5 = roomUsage({ site: "kuromon", beds: beds("D2_S1_SF1"), guests: 4, nights: 5 });
    expect([u5.bathTowel, u5.faceTowel]).toEqual([8, 9]);
  });
  test("contoh SPEC: 4 orang, 1 malam = 4 bath + 5 face", () => {
    const u = roomUsage({ site: "kuromon", beds: beds("D2_S1_SF1"), guests: 4, nights: 1 });
    expect([u.bathTowel, u.faceTowel]).toEqual([4, 5]);
  });
  test("baris nyata Shinsaibashi 801 12/14: 泊数 1, 計人数 2 → タオル 2 (+1 toilet untuk face)", () => {
    const u = roomUsage({ site: "shinsaibashi", beds: roomTypeOf("shinsaibashi", "801"), guests: 2, nights: 1 });
    expect([u.bathTowel, u.faceTowel, u.usedCapacity]).toEqual([2, 3, false]);
  });
});

describe("roomUsage: fallback kapasitas", () => {
  test("contoh SPEC: D2_S1_SF1 tanpa booking = 6 orang, f = 2, ditandai", () => {
    const u = roomUsage({ site: "kuromon", beds: beds("D2_S1_SF1") });
    expect([u.bathTowel, u.faceTowel, u.usedCapacity]).toEqual([12, 13, true]);
  });
  test("計人数 0 sama dengan kosong; 泊数 diabaikan", () => {
    const u = roomUsage({ site: "kuromon", beds: beds("D2_S1_SF1"), guests: 0, nights: 1 });
    expect([u.bathTowel, u.faceTowel, u.usedCapacity]).toEqual([12, 13, true]);
  });
  test("kapasitas per jenis: D2 = 4, S3_SF1 = 4", () => {
    expect(roomUsage({ site: "shinsaibashi", beds: beds("D2") }).bathTowel).toBe(8);
    expect(roomUsage({ site: "shinsaibashi", beds: beds("S3_SF1") }).bathTowel).toBe(8);
  });
});

describe("roomUsage: linen per kasur", () => {
  test("pillow case contoh SPEC: D2 = 8, S3_SF1 = 7", () => {
    expect(roomUsage({ site: "shinsaibashi", beds: beds("D2"), guests: 2, nights: 1 }).pillowCase).toBe(8);
    expect(roomUsage({ site: "shinsaibashi", beds: beds("S3_SF1"), guests: 2, nights: 1 }).pillowCase).toBe(7);
  });
  test("sheet + duvet contoh SPEC: D2_S1 = 2 set double + 1 set single", () => {
    const u = roomUsage({ site: "kuromon", beds: beds("D2_S1"), guests: 3, nights: 1 });
    expect([u.sheetDouble, u.duvetDouble, u.sheetSingle, u.duvetSemiDouble]).toEqual([2, 2, 1, 1]);
  });
  test("SF dihitung single (merah): S3_SF1 = 4 set single", () => {
    const u = roomUsage({ site: "shinsaibashi", beds: beds("S3_SF1"), guests: 4, nights: 1 });
    expect([u.sheetDouble, u.duvetDouble, u.sheetSingle, u.duvetSemiDouble]).toEqual([0, 0, 4, 4]);
  });
  test("bath mat selalu 2", () => {
    expect(roomUsage({ site: "shinsaibashi", beds: beds("D2"), guests: 1, nights: 1 }).bathMat).toBe(2);
    expect(roomUsage({ site: "kuromon", beds: beds("D3_SF1") }).bathMat).toBe(2);
  });
  test("prefix 高_ tidak mengubah hasil", () => {
    const a = roomUsage({ site: "shinsaibashi", beds: beds("高_D2"), guests: 2, nights: 2 });
    const b = roomUsage({ site: "shinsaibashi", beds: beds("D2"), guests: 2, nights: 2 });
    expect(a).toEqual(b);
  });
});

describe("roomUsage: 抜き上げタオル per lokasi", () => {
  test("default 8 di kedua lokasi", () => {
    expect(NUKIAGE_PER_ROOM).toEqual({ shinsaibashi: 8, kuromon: 8 });
    expect(roomUsage({ site: "kuromon", beds: beds("D3") }).nukiageTowel).toBe(8);
  });
  test("override per panggilan", () => {
    expect(roomUsage({ site: "shinsaibashi", beds: beds("D2"), nukiagePerRoom: 5 }).nukiageTowel).toBe(5);
  });
});

test("satu kamar lengkap: Kuromon 1104, 4 orang, 2 malam", () => {
  expect(roomUsage({ site: "kuromon", beds: roomTypeOf("kuromon", "1104"), guests: 4, nights: 2 })).toEqual({
    bathTowel: 8, faceTowel: 9, bathMat: 2, pillowCase: 11,
    sheetDouble: 2, sheetSingle: 2, duvetDouble: 2, duvetSemiDouble: 2,
    nukiageTowel: 8, usedCapacity: false,
  });
});

describe("roomUsage: input tidak valid → error", () => {
  test("計人数 tidak valid", () => {
    for (const g of [-1, 1.5, Number.NaN]) {
      expect(() => roomUsage({ site: "kuromon", beds: beds("D3"), guests: g, nights: 1 })).toThrow(/計人数 tidak valid/);
    }
  });
  test("泊数 kosong padahal 計人数 ada", () => {
    expect(() => roomUsage({ site: "kuromon", beds: beds("D3"), guests: 2 })).toThrow(/泊数 kosong/);
  });
  test("泊数 0 dengan 計人数 ada", () => {
    expect(() => roomUsage({ site: "kuromon", beds: beds("D3"), guests: 2, nights: 0 })).toThrow(/泊数 tidak valid/);
  });
  test("lokasi tidak dikenal", () => {
    expect(() => roomUsage({ site: "namba" as Site, beds: beds("D2") })).toThrow(/Lokasi tidak dikenal/);
    expect(() => roomUsage({ site: "toString" as Site, beds: beds("D2") })).toThrow(/Lokasi tidak dikenal/);
  });
  test("kasur tidak valid atau kosong", () => {
    expect(() => roomUsage({ site: "kuromon", beds: { D: 0, S: 0, SF: 0 } })).toThrow(/Kamar tanpa kasur/);
    expect(() => roomUsage({ site: "kuromon", beds: { D: -1, S: 1, SF: 0 } })).toThrow(/Jumlah kasur D tidak valid/);
  });
  test("抜き上げタオル override tidak valid", () => {
    expect(() => roomUsage({ site: "kuromon", beds: beds("D3"), nukiagePerRoom: -1 })).toThrow(/抜き上げタオル per kamar tidak valid/);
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
bun -e "import {roomUsage, roomTypeOf} from './packages/linen/src/index.ts'; console.log(roomUsage({site: 'shinsaibashi', beds: roomTypeOf('shinsaibashi', '801'), guests: 2, nights: 1}))"
bun -e "import {roomUsage, roomTypeOf} from './packages/linen/src/index.ts'; console.log(roomUsage({site: 'kuromon', beds: roomTypeOf('kuromon', '1104'), guests: 4, nights: 2}))"
bun -e "import {roomUsage, parseRoomType} from './packages/linen/src/index.ts'; console.log(roomUsage({site: 'kuromon', beds: parseRoomType('D2_S1_SF1')}))"
bun -e "import {roomUsage, parseRoomType} from './packages/linen/src/index.ts'; console.log(roomUsage({site: 'shinsaibashi', beds: parseRoomType('高_S3_SF1'), guests: 3, nights: 3, nukiagePerRoom: 5}))"
bun -e "import {roomUsage, parseRoomType} from './packages/linen/src/index.ts'; for (const i of [{guests: 2}, {guests: -1, nights: 1}, {guests: 2, nights: 0}]) { try { roomUsage({site: 'kuromon', beds: parseRoomType('D3'), ...i}) } catch (e) { console.log(e.message) } }"
```
- [ ] Shinsaibashi 801 (2 orang, 1 malam): bath 2, face 3, pillow 8, sheet/duvet double 2, bath mat 2, 抜き上げ 8. Cocok sama yang biasa kamu siapin?
- [ ] Kuromon 1104 (4 orang, 2 malam): bath 8, face 9, pillow 11, double 2 set, single 2 set.
- [ ] `D2_S1_SF1` tanpa booking: bath 12, face 13, `usedCapacity: true`. Masuk akal, atau terlalu banyak?
- [ ] `高_S3_SF1`, 3 orang, 3 malam: bath 6, face 7, pillow 7, single 4 set, 抜き上げ 5.
- [ ] Error muncul: `泊数 kosong padahal 計人数 = 2`, `計人数 tidak valid: -1`, `泊数 tidak valid: 0`.
- [ ] 連泊 yang tidak checkout memang tidak ganti linen dan tidak masuk 清掃リスト?

## Commit message
Tulis ke file UTF-8 tanpa BOM (di scratchpad), lalu `git commit -F <file>`.
```
feat(linen): pemakaian linen per kamar (handuk faktor f, pillow, sheet, duvet, bath mat, 抜き上げタオル)

roomUsage menghitung pemakaian satu baris 清掃リスト dari jumlah kasur,
計人数, dan 泊数. Kalau 計人数 kosong, kapasitas ranjang dipakai dengan
f = 2 dan baris ditandai. 抜き上げタオル default 8 per kamar per lokasi,
bisa di-override. Input tidak valid menjadi error.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
```

## Risks / out of scope
- Belum ada fixture minpakuIN: 計人数/泊数 bisa datang sebagai string/kosong; konversi ke `number | undefined` = tugas scraper.
- 計人数 melebihi kapasitas ranjang tidak dicek.
- 泊数 tidak valid saat fallback tidak memicu error (diabaikan).
- Out of scope: buffer, pembulatan kemasan, agregasi per tanggal/vendor/lokasi, tiga angka (task Order); penyimpanan setelan per lokasi; 回収袋/リネン袋; override manual; mapping kolom 清掃リスト; perbaikan teks `吹上タオル` di SPEC.
