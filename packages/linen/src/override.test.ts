import { describe, expect, test } from "bun:test";
import { ICROSS, type IsoDate, needWindow } from "./calendar";
import { vendorOrder } from "./order";
import { type EffectiveRow, type Override, type SyncRow, applyOverrides, createOverride, diffSync, rowKey } from "./override";
import { roomTypeOf } from "./roomType";
import { type RoomUsage, roomUsage } from "./roomUsage";

const S = "shinsaibashi" as const;
const row = (date: IsoDate, room: string, guests?: number, nights?: number): SyncRow => ({ site: S, date, room, guests, nights });
const SYNC: SyncRow[] = [
  row("2026-12-12", "801", 2, 1),
  row("2026-12-13", "801", 2, 1),
  row("2026-12-13", "803", 4, 2),
  row("2026-12-14", "803", 4, 2),
  row("2026-12-15", "801", 2, 1),
];
const at = (rows: EffectiveRow[], date: IsoDate, room: string) =>
  rows.find((r) => r.date === date && r.room === room) as EffectiveRow;
const ov803 = createOverride(SYNC, { site: S, date: "2026-12-13", room: "803", guests: 2 });
const cancel801 = createOverride(SYNC, { site: S, date: "2026-12-15", room: "801", cleaned: false });

describe("rowKey", () => {
  test("lokasi|tanggal|kamar, nomor kamar di-trim", () => {
    expect(rowKey({ site: "kuromon", date: "2026-12-14", room: "801" })).toBe("kuromon|2026-12-14|801");
    expect(rowKey({ site: S, date: "2026-12-14", room: " 801 " })).toBe("shinsaibashi|2026-12-14|801");
  });
  test("kamar, lokasi, tanggal tidak dikenal → error", () => {
    expect(() => rowKey({ site: S, date: "2026-12-14", room: "804" })).toThrow("Nomor kamar tidak dikenal");
    expect(() => rowKey({ site: "umeda" as never, date: "2026-12-14", room: "801" })).toThrow("Lokasi tidak dikenal");
    expect(() => rowKey({ site: S, date: "2026-02-30", room: "801" })).toThrow("Tanggal tidak valid: 2026-02-30");
  });
});

describe("createOverride", () => {
  test("simpan nilai sync sekarang sebagai original", () => {
    expect(ov803).toEqual({ site: S, date: "2026-12-13", room: "803", guests: 2, original: { guests: 4, nights: 2 } });
  });
  test("kamar tidak ada di sync → original null", () => {
    const o = createOverride(SYNC, { site: S, date: "2026-12-15", room: "802", guests: 3, nights: 1 });
    expect(o.original).toBeNull();
  });
});

describe("applyOverrides", () => {
  test("tanpa override: semua baris sync, urut tanggal + kamar, tidak ada diff", () => {
    const rows = applyOverrides([...SYNC].reverse(), []);
    expect(rows.map((r) => rowKey(r))).toEqual(SYNC.map((r) => rowKey(r)));
    expect(rows[2]).toEqual({ ...SYNC[2], cleaned: true, sync: { guests: 4, nights: 2 }, override: null, changed: [], stale: false });
  });
  test("override 計人数: field lain tetap dari sync, nilai sync asli tetap terlihat", () => {
    const r = at(applyOverrides(SYNC, [ov803]), "2026-12-13", "803");
    expect([r.guests, r.nights, r.sync, r.changed, r.stale]).toEqual([2, 2, { guests: 4, nights: 2 }, ["guests"], false]);
    expect(r.override).toEqual(ov803);
  });
  test("override 泊数 saja: 計人数 dari sync", () => {
    const o = createOverride(SYNC, { site: S, date: "2026-12-14", room: "803", nights: 1 });
    const r = at(applyOverrides(SYNC, [o]), "2026-12-14", "803");
    expect([r.guests, r.nights, r.changed]).toEqual([4, 1, ["nights"]]);
  });
  test("cleaned false: baris tetap ada, ditandai", () => {
    const r = at(applyOverrides(SYNC, [cancel801]), "2026-12-15", "801");
    expect([r.cleaned, r.guests, r.changed]).toEqual([false, 2, ["cleaned"]]);
  });
  test("計人数 kosong dan 0 dianggap sama (pakai kapasitas)", () => {
    const sync = [row("2026-12-16", "801")];
    const o = createOverride(sync, { site: S, date: "2026-12-16", room: "801", guests: 0, nights: 1 });
    const r = applyOverrides(sync, [o])[0];
    expect([r.guests, r.changed, r.stale]).toEqual([0, ["nights"], false]);
  });
  test("kamar tambahan (tidak ada di sync)", () => {
    const o = createOverride(SYNC, { site: S, date: "2026-12-15", room: "802", guests: 3, nights: 1 });
    const rows = applyOverrides(SYNC, [o]);
    expect(rows.map((r) => r.room)).toEqual(["801", "801", "803", "803", "801", "802"]);
    const r = at(rows, "2026-12-15", "802");
    expect([r.guests, r.nights, r.cleaned, r.sync, r.changed, r.stale]).toEqual([3, 1, true, null, [], false]);
  });
  test("sync berubah setelah override → stale, override tetap menang", () => {
    const next = SYNC.map((r) => (rowKey(r) === "shinsaibashi|2026-12-13|803" ? { ...r, guests: 3 } : r));
    const r = at(applyOverrides(next, [ov803]), "2026-12-13", "803");
    expect([r.guests, r.sync, r.stale]).toEqual([2, { guests: 3, nights: 2 }, true]);
  });
  test("kamar hilang dari sync setelah override → tetap ada, field kosong dari original, stale", () => {
    const next = SYNC.filter((r) => !(r.date === "2026-12-13" && r.room === "803"));
    const r = at(applyOverrides(next, [ov803]), "2026-12-13", "803");
    expect([r.guests, r.nights, r.sync, r.changed, r.stale]).toEqual([2, 2, null, [], true]);
  });
  test("kamar tambahan lalu muncul di sync → stale", () => {
    const o = createOverride(SYNC, { site: S, date: "2026-12-15", room: "802", guests: 3, nights: 1 });
    const r = at(applyOverrides([...SYNC, row("2026-12-15", "802", 3, 1)], [o]), "2026-12-15", "802");
    expect([r.changed, r.stale]).toEqual([[], true]);
  });
  test("input tidak diubah", () => {
    const syncCopy = structuredClone(SYNC);
    const ovCopy = structuredClone(ov803);
    applyOverrides(SYNC, [ov803, cancel801]);
    expect(SYNC).toEqual(syncCopy);
    expect(ov803).toEqual(ovCopy);
  });
});

describe("applyOverrides → vendorOrder (ICROSS pesan Jumat 12/11)", () => {
  const DAYS: IsoDate[] = ["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15"];
  function usageOf(rows: readonly EffectiveRow[]): Record<IsoDate, RoomUsage[]> {
    const usage: Record<IsoDate, RoomUsage[]> = Object.fromEntries(DAYS.map((d) => [d, []]));
    for (const r of rows) {
      if (r.cleaned) usage[r.date].push(roomUsage({ site: r.site, beds: roomTypeOf(r.site, r.room), guests: r.guests, nights: r.nights }));
    }
    return usage;
  }
  const w = needWindow({ vendor: ICROSS, orderDate: "2026-12-11" });
  test("803 12/13 jadi 2 orang + 801 12/15 batal → stockNeed bath 20 → 16, order [10,20,30] → [0,0,0]", () => {
    const before = vendorOrder({ vendor: ICROSS, window: w, usage: usageOf(applyOverrides(SYNC, [])) });
    expect([before[0].stockNeed, before.map((l) => l.order)]).toEqual([20, [10, 20, 30]]);
    const after = vendorOrder({ vendor: ICROSS, window: w, usage: usageOf(applyOverrides(SYNC, [ov803, cancel801])) });
    expect([after[0].stockNeed, after.map((l) => l.order)]).toEqual([16, [0, 0, 0]]);
  });
});

describe("diffSync", () => {
  test("added / removed / changed, urut", () => {
    const next = [SYNC[1], SYNC[2], { ...SYNC[3], nights: 1 }, SYNC[4], row("2026-12-16", "802", 2, 1)];
    expect(diffSync(SYNC, next)).toEqual({
      added: [row("2026-12-16", "802", 2, 1)],
      removed: [SYNC[0]],
      changed: [{ before: SYNC[3], after: { ...SYNC[3], nights: 1 } }],
    });
  });
  test("sync sama → kosong; 計人数 kosong vs 0 bukan perubahan", () => {
    expect(diffSync(SYNC, SYNC)).toEqual({ added: [], removed: [], changed: [] });
    expect(diffSync([row("2026-12-16", "801")], [row("2026-12-16", "801", 0)]).changed).toEqual([]);
  });
});

describe("input tidak valid → error", () => {
  test("key dobel (termasuk beda spasi)", () => {
    expect(() => applyOverrides([SYNC[0], { ...SYNC[0], room: " 801" }], [])).toThrow("Baris sync dobel: shinsaibashi|2026-12-12|801");
    expect(() => applyOverrides(SYNC, [ov803, ov803])).toThrow("Override dobel: shinsaibashi|2026-12-13|803");
  });
  test("field tidak dikenal (tipe kamar tidak bisa ditimpa)", () => {
    expect(() => applyOverrides(SYNC, [{ ...ov803, roomType: "D2" } as Override])).toThrow("field roomType tidak dikenal");
    expect(() => applyOverrides([{ ...SYNC[0], flow: "OUT→IN" } as SyncRow], [])).toThrow("field flow tidak dikenal");
    expect(() => applyOverrides(SYNC, [{ ...ov803, original: { guests: 4, beds: 2 } } as Override])).toThrow("field beds tidak dikenal");
  });
  test("undefined eksplisit / override kosong / original hilang", () => {
    expect(() => createOverride(SYNC, { site: S, date: "2026-12-13", room: "803", guests: undefined, nights: 1 })).toThrow("guests undefined");
    expect(() => createOverride(SYNC, { site: S, date: "2026-12-13", room: "803" })).toThrow("tidak ada nilai yang ditimpa");
    expect(() => applyOverrides(SYNC, [{ site: S, date: "2026-12-13", room: "803", guests: 2 } as Override])).toThrow("original wajib");
  });
  test("nilai tidak valid", () => {
    for (const g of [-1, 1.5, Number.NaN]) {
      expect(() => createOverride(SYNC, { site: S, date: "2026-12-13", room: "803", guests: g })).toThrow("計人数 tidak valid");
    }
    expect(() => createOverride(SYNC, { site: S, date: "2026-12-13", room: "803", nights: 0 })).toThrow("泊数 tidak valid: 0");
    expect(() => createOverride(SYNC, { site: S, date: "2026-12-13", room: "803", cleaned: "no" as never })).toThrow("cleaned harus boolean");
    expect(() => applyOverrides([row("2026-12-13", "801", 2, 0)], [])).toThrow("泊数 tidak valid: 0");
  });
});
