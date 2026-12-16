import { describe, expect, test } from "bun:test";
import { HIKARI, ICROSS, type SyncRow } from "@osaka/linen";
import { buildOrder, latestSync, mergeUnassigned, planOrder } from "./pipeline";

const row = (room: string, extra: Partial<SyncRow> = {}): SyncRow => ({
  site: "shinsaibashi",
  date: "2026-12-25",
  room,
  ...extra,
});

describe("mergeUnassigned", () => {
  test("adds manual rows and keeps input intact", () => {
    const rows = [row("801")];
    const r = mergeUnassigned(rows, [{ site: "shinsaibashi", date: "2026-12-25", room: "1001", guests: 3, nights: 2 }]);
    expect(r.rows).toEqual([row("801"), row("1001", { guests: 3, nights: 2 })]);
    expect(rows).toHaveLength(1);
    expect(r.conflicts).toEqual([]);
  });

  test("room already in sync is reported, sync row wins", () => {
    const m = { site: "shinsaibashi" as const, date: "2026-12-25", room: "801", guests: 5, nights: 1 };
    const r = mergeUnassigned([row("801", { guests: 2, nights: 1 })], [m]);
    expect(r.rows).toEqual([row("801", { guests: 2, nights: 1 })]);
    expect(r.conflicts).toEqual([m]);
  });

  test("unknown room or mismatching type throws", () => {
    const base = { site: "shinsaibashi" as const, date: "2026-12-25" };
    expect(() => mergeUnassigned([], [{ ...base, room: "899" }])).toThrow();
    expect(() => mergeUnassigned([], [{ ...base, room: "801", type: "S3_SF1" }])).toThrow();
    expect(mergeUnassigned([], [{ ...base, room: "801", type: "ダブル2" }]).rows).toHaveLength(1);
  });
});

describe("latestSync", () => {
  const t = (n: number) => new Date(2026, 11, 16, 10, n);
  const snaps = [
    { site: "shinsaibashi", date: "2026-12-25", rows: [row("801", { guests: 2, nights: 1 })], syncedAt: t(0) },
    { site: "shinsaibashi", date: "2026-12-25", rows: [row("801", { guests: 3, nights: 1 }), row("802")], syncedAt: t(5) },
    { site: "kuromon", date: "2026-12-25", rows: [], syncedAt: t(9) },
  ];

  test("latest per date and diff vs previous", () => {
    const s = latestSync(snaps, "shinsaibashi");
    expect(s.byDate["2026-12-25"]).toHaveLength(2);
    expect(s.syncedAt).toEqual(t(5));
    expect(s.diff.added.map((r) => r.room)).toEqual(["802"]);
    expect(s.diff.changed).toHaveLength(1);
    expect(s.diff.removed).toEqual([]);
  });

  test("single snapshot has empty diff; unknown site has no data", () => {
    expect(latestSync(snaps, "kuromon").diff).toEqual({ added: [], removed: [], changed: [] });
    expect(latestSync([], "kuromon").syncedAt).toBeNull();
  });
});

describe("planOrder", () => {
  test("Friday order: ICROSS window Sat-Mon+, dates cover both vendors", () => {
    const p = planOrder("2026-12-18"); // Friday
    expect(p.windows[ICROSS.name].stockDays).toEqual(["2026-12-19", "2026-12-20", "2026-12-21"]);
    expect(p.windows[HIKARI.name].delivery).toBe("2026-12-20");
    expect(p.dates).toEqual([...p.dates].sort());
    expect(p.dates[0]).toBe("2026-12-19");
  });
});

describe("buildOrder", () => {
  const window = planOrder("2026-12-18").windows[ICROSS.name];
  const days = [...window.stockDays, ...window.orderDays];

  test("missing dates reported instead of throwing", () => {
    const r = buildOrder({ site: "shinsaibashi", vendor: ICROSS, window, byDate: {} });
    expect(r).toEqual({ ok: false, missing: days });
  });

  test("one room per day, 2 guests 1 night → copy-ready form", () => {
    const byDate = Object.fromEntries(
      days.map((d) => [d, [{ site: "shinsaibashi" as const, date: d, room: "801", guests: 2, nights: 1 }]]),
    );
    const r = buildOrder({ site: "shinsaibashi", vendor: ICROSS, window, byDate, bags: 3 });
    if (!r.ok) throw new Error("expected ok");
    const total = days.length;
    expect(r.lines[0].totalNeed).toBe(2 * total); // bath towel
    expect(r.form.at(-1)).toEqual({ excelName: "回収袋", qty: 3 });
    expect(r.tsv.split("\n")).toHaveLength(4);
  });

  test("cleaned=false override removes the room", () => {
    const byDate = Object.fromEntries(days.map((d) => [d, [{ site: "shinsaibashi" as const, date: d, room: "801", guests: 2, nights: 1 }]]));
    const overrides = days.map((d) => ({
      site: "shinsaibashi" as const, date: d, room: "801", cleaned: false, original: { guests: 2, nights: 1 },
    }));
    const r = buildOrder({ site: "shinsaibashi", vendor: ICROSS, window, byDate, overrides });
    if (!r.ok) throw new Error("expected ok");
    expect(r.lines[0].totalNeed).toBe(0);
  });
});
