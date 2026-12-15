import { expectedTotal } from "./parseMonth";

/** Satu baris tampilan 日: satu kamar yang dibersihkan hari itu. Nilai teks dibiarkan mentah. */
export interface RoomDay {
  /** Nomor kamar setelah NFKC, contoh "503". null = booking belum ditetapkan ke kamar. */
  kamar: string | null;
  /** Tipe kamar mentah dari situs, contoh "ダブル3_ソファベッド1". null kalau kamar belum ditetapkan. */
  tipe: string | null;
  /** 客室状況: CO予定, CO済, ... */
  statusKamar: string;
  /** 清掃状況: 清掃待ち, ... */
  statusBersih: string;
  /** 泊数 "ke/total": malamKe dari malamTotal. */
  malamKe: number;
  malamTotal: number;
  /** 大人 / 小人. */
  dewasa: number;
  anak: number;
  /** "HH:MM", null kalau situs menulis "-". */
  jamCO: string | null;
  jamCI: string | null;
  /** ID halaman /cleaner/report/<id> (detail kamar). */
  reportId: number;
}

const text = (row: string, re: RegExp): string | undefined => re.exec(row)?.[1]?.trim();

function parseRow(row: string): RoomDay {
  // Elemen nomor kamar selalu ada; isinya kosong untuk booking yang belum ditetapkan ke kamar.
  const cell = /class="room-number[^"]*">([^<]*)</.exec(row);
  if (!cell) throw new Error("Baris tanpa elemen nomor kamar, struktur halaman berubah.");
  const kamar = /ROOM #(.+)/.exec(cell[1]!)?.[1]?.trim().normalize("NFKC") || null;
  const need = <T>(value: T | undefined, what: string): T => {
    if (value === undefined) throw new Error(`Baris kamar ${kamar ?? "(tanpa nomor)"} tanpa ${what}, struktur halaman berubah.`);
    return value;
  };

  const stay = /<span>\s*(\d+)\s*\/\s*(\d+)泊\s*<\/span>/.exec(row);
  const people = /大人(\d+)\s*\/\s*小人(\d+)/.exec(row);
  const time = (label: string): string | null =>
    /(\d{1,2}:\d{2})/.exec(row.match(new RegExp(`<span>\\s*${label} [^<]*</span>`))?.[0] ?? "")?.[1] ?? null;

  return {
    kamar,
    tipe: need(text(row, /class="room-type">([^<]*)</), "tipe") || null,
    statusKamar: need(text(row, /guest-status [^"]*">\s*([^<]+?)\s*</), "status kamar"),
    statusBersih: need(text(row, /cleaning-status [^"]*">\s*([^<]+?)\s*</), "status bersih"),
    malamKe: Number(need(stay?.[1], "泊数")),
    malamTotal: Number(need(stay?.[2], "泊数")),
    dewasa: Number(need(people?.[1], "大人")),
    anak: Number(need(people?.[2], "小人")),
    jamCO: time("CO"),
    jamCI: time("C/I"),
    reportId: Number(need(text(row, /\/cleaner\/report\/(\d+)/), "link detail")),
  };
}

/** HTML tampilan 日 minpakuIN → satu baris per kamar. Jumlah baris harus cocok dengan header. */
export function parseDay(html: string): RoomDay[] {
  if (!html.includes("status-item") && html.includes("ログイン")) {
    throw new Error("Sesi minpakuIN habis: halaman login. Login ulang di Chrome.");
  }
  const expected = expectedTotal(html);
  const rows = html.split(/<tr class="row-[^"]*">/).slice(1).map(parseRow);
  if (rows.length !== expected) {
    throw new Error(`Jumlah baris ${rows.length} tidak cocok dengan header ${expected}. Pilih 物件 dulu?`);
  }
  return rows;
}
