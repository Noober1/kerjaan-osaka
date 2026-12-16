import type { IsoDate } from "@osaka/linen";

/** Booking berikutnya untuk kamar itu (blok 次チェックイン情報). Sumber 計人数 dan 泊数 di 清掃リスト. */
export interface NextStay {
  checkIn: IsoDate;
  checkOut: IsoDate;
  nights: number;
  guests: number;
}

export interface ReportInfo {
  /** Nomor kamar setelah NFKC. null = 未定 (booking belum ditetapkan ke kamar). */
  kamar: string | null;
  /** null = tidak ada booking berikutnya yang sudah masuk. */
  next: NextStay | null;
  /** Ada bila blok 次チェックイン ada tapi tak terbaca: next null, kamar ini jatuh ke kapasitas ranjang. */
  warning?: string;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

function isoDate(year: number, month: number, day: number): IsoDate {
  const t = new Date(Date.UTC(year, month - 1, day));
  if (t.getUTCFullYear() !== year || t.getUTCMonth() !== month - 1 || t.getUTCDate() !== day) {
    throw new Error(`Tanggal tidak valid di 利用期間: ${month}/${day}.`);
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Tanggal M/D pertama pada atau setelah `from` (situs menulis tanggal tanpa tahun). */
function onOrAfter(from: IsoDate, month: number, day: number): IsoDate {
  const year = Number(from.slice(0, 4));
  const sameYear = isoDate(year, month, day);
  return sameYear >= from ? sameYear : isoDate(year + 1, month, day);
}

const dayNumber = (d: IsoDate): number => Date.parse(`${d}T00:00:00Z`) / 86_400_000;

function parseNext(section: string, cleaningDate: IsoDate): NextStay {
  const period = /利用期間<\/td>\s*<td[^>]*>\s*(\d{1,2})\/(\d{1,2})\s+\d{1,2}:\d{2}\s*~\s*(\d{1,2})\/(\d{1,2})\s+\d{1,2}:\d{2}\s*</.exec(section);
  if (!period) throw new Error("次チェックイン情報 tanpa 利用期間 yang terbaca, struktur halaman berubah.");
  const guests = /人数<\/td>(?:\s*<[^>]*>)*\s*(\d+)\s*</.exec(section)?.[1];
  if (guests === undefined) throw new Error("次チェックイン情報 tanpa 人数 yang terbaca, struktur halaman berubah.");

  const checkIn = onOrAfter(cleaningDate, Number(period[1]), Number(period[2]));
  const checkOut = onOrAfter(checkIn, Number(period[3]), Number(period[4]));
  const nights = dayNumber(checkOut) - dayNumber(checkIn);
  if (nights < 1) throw new Error(`利用期間 ${checkIn} ~ ${checkOut} tidak punya malam.`);
  return { checkIn, checkOut, nights, guests: Number(guests) };
}

/** HTML /cleaner/report/<id> → nomor kamar dan booking berikutnya. `cleaningDate` dipakai untuk menebak tahun. */
export function parseReport(html: string, cleaningDate: IsoDate): ReportInfo {
  if (!html.includes("p-cleaning-report")) {
    if (html.includes("ログイン")) throw new Error("Sesi minpakuIN habis: halaman login. Login ulang di Chrome.");
    throw new Error("Bukan halaman laporan kamar (/cleaner/report/<id>).");
  }

  const room = /部屋番号\s*\(タイプ\)<\/td>\s*<td[^>]*>\s*([^<]*?)\s*</.exec(html)?.[1];
  if (room === undefined) throw new Error("Halaman laporan tanpa 部屋番号, struktur halaman berubah.");
  const kamar = room.startsWith("未定") ? null : (/^ROOM #(\S+)/.exec(room)?.[1]?.normalize("NFKC") ?? undefined);
  if (kamar === undefined) throw new Error(`Nomor kamar tidak terbaca dari "${room}".`);

  const at = html.indexOf("次チェックイン情報");
  if (at === -1) return { kamar, next: null };
  try {
    return { kamar, next: parseNext(html.slice(at), cleaningDate) };
  } catch (e) {
    // Blok ada tapi bentuknya tak dikenal: degradasi per kamar (kapasitas ranjang), jangan gagalkan seluruh sync.
    return { kamar, next: null, warning: e instanceof Error ? e.message : String(e) };
  }
}
