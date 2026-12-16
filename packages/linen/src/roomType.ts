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

/** Nama jenis kasur di minpakuIN → kode. */
const JP_KIND: Record<string, BedKind> = { ダブル: "D", シングル: "S", ソファベッド: "SF" };
const SEGMENT = /^(D|SF|S|ダブル|シングル|ソファベッド)([1-9]\d*)$/;
const ROOM_NUMBER = /^[1-9]\d{2,3}$/;

/**
 * "D2_S1_SF1" → { D: 2, S: 1, SF: 1 }. Nama Jepang dari minpakuIN juga diterima
 * ("ダブル2_シングル1_ソファベッド1"). Prefix "高_" diabaikan (tidak mengubah jenis linen).
 * Kode yang tidak dikenal → error, tidak pernah dihitung 0.
 */
export function parseRoomType(raw: string): BedCounts {
  const code = raw.trim().replace(/^高_/, "");
  const out: BedCounts = { D: 0, S: 0, SF: 0 };
  for (const seg of code.split("_")) {
    const m = SEGMENT.exec(seg);
    const kind = m ? (JP_KIND[m[1]!] ?? (m[1] as BedKind)) : undefined;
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
