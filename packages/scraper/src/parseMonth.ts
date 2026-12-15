import type { IsoDate } from "@osaka/linen";

export interface DayCount {
  tanggal: IsoDate;
  jumlahKamar: number;
}

export interface MonthRef {
  year: number;
  month: number;
}

// Empat status ini menjumlah semua pekerjaan bersih bulan itu; dipakai sebagai cek total.
const CLEANING_LABELS = ["清掃待ち", "清掃中", "確認待ち", "清掃済"] as const;

const pad2 = (n: number): string => String(n).padStart(2, "0");

function headerCounts(html: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const m of html.matchAll(/<div class="status-item">[\s\S]*?<\/span>([^<]+)<b>(\d+)<\/b>/g)) {
    counts.set(m[1]!.trim(), Number(m[2]));
  }
  return counts;
}

/** Jumlah pekerjaan bersih menurut header status (tampilan 日 maupun 月). */
export function expectedTotal(html: string): number {
  const counts = headerCounts(html);
  const missing = CLEANING_LABELS.filter((l) => !counts.has(l));
  if (missing.length > 0) {
    throw new Error(`Header status tidak ada: ${missing.join(", ")}. Tidak bisa cek total bulan.`);
  }
  return CLEANING_LABELS.reduce((sum, l) => sum + counts.get(l)!, 0);
}

/** HTML tampilan 月 minpakuIN → jumlah kamar yang dibersihkan per hari. Total harus cocok dengan header. */
export function parseMonth(html: string, { year, month }: MonthRef): DayCount[] {
  if (!html.includes("p-schedule_month")) {
    if (html.includes("ログイン")) throw new Error("Sesi minpakuIN habis: halaman login. Login ulang di profil browser.");
    throw new Error("Kalender 月 tidak ada: pilih 物件 (house_id) dulu.");
  }

  const mm = pad2(month);
  const rows: DayCount[] = [];
  for (const chunk of html.split(/class="day-cell(?: [^"]*)?"/).slice(1)) {
    const cellMonth = /class="day-month">(\d{2})\//.exec(chunk)?.[1];
    const day = /class="day-date">(\d{2})</.exec(chunk)?.[1];
    if (!cellMonth || !day) throw new Error("Sel tanggal tanpa bulan/hari, struktur halaman berubah.");
    if (cellMonth !== mm) continue;

    const text = /class="stat-total(?: [^"]*)?">([^<]*)</.exec(chunk)?.[1];
    const count = text === undefined ? undefined : /^全(\d+)件$/.exec(text.trim())?.[1];
    if (count === undefined) throw new Error(`Angka 全N件 tidak valid untuk ${mm}/${day}: "${text ?? "tidak ada"}"`);
    rows.push({ tanggal: `${year}-${mm}-${day}`, jumlahKamar: Number(count) });
  }

  if (rows.length === 0) throw new Error(`Tidak ada sel tanggal untuk ${year}-${mm}.`);

  const expected = expectedTotal(html);
  const total = rows.reduce((sum, r) => sum + r.jumlahKamar, 0);
  if (total !== expected) throw new Error(`Total ${total} tidak cocok dengan header ${expected} (${year}-${mm}).`);
  return rows;
}
