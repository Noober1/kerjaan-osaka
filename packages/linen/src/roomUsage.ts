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
