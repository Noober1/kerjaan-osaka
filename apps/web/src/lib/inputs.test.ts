import { describe, expect, test } from "bun:test";
import { HIKARI, ICROSS } from "@osaka/linen";
import { bufferForVendor, isRealIsoDate, mergeBuffer, parseBufferInput, parseHolidayInput, parseOverrideInput, parseRowId, parseSiteDate, keepInputParams, syncMessage, tabFromReferer } from "./inputs";
import { applyOverrides, createOverride } from "@osaka/linen";
import { buildOrder, mergeUnassigned, overrideView, planOrder } from "./pipeline";

const form = (o: Record<string, string>) => (k: string) => o[k] ?? "";
const base = { site: "shinsaibashi" as const, date: "2026-12-25", room: "801" };

describe("parseOverrideInput", () => {
  test("valid values and cleaned-off", () => {
    expect(parseOverrideInput(form({ ...base, guests: "3", nights: "2", cleanedOff: "on" }))).toEqual({
      ...base, guests: 3, nights: 2, cleaned: false,
    });
    expect(parseOverrideInput(form({ ...base, guests: "0" }))).toEqual({ ...base, guests: 0 });
  });
  test.each([
    [{ site: "x" }], [{ date: "2026-13-40" }], [{ date: "25/12" }], [{ room: "899" }],
    [{ guests: "-1" }], [{ guests: "1.5" }], [{ nights: "0" }], [{ guests: "abc" }], [{}],
  ])("rejects %j", (bad) => {
    const f = { ...base, guests: "2", ...bad } as Record<string, string>;
    if (Object.keys(bad).length === 0) {
      delete f.guests; // nothing overridden
    }
    expect(() => parseOverrideInput(form(f))).toThrow();
  });
});

describe("parseBufferInput", () => {
  test("vendor scope: only its items, empty/0 omitted", () => {
    expect(parseBufferInput(form({ site: "kuromon", vendor: "ICROSS", "pct.bathTowel": "10", "pct.faceTowel": "0", "pct.sheetSingle": "9" }))).toEqual({
      site: "kuromon", scope: "ICROSS", pct: { bathTowel: 10 },
    });
  });
  test("umum scope: multiplier default 1", () => {
    expect(parseBufferInput(form({ site: "kuromon", vendor: "umum" }))).toEqual({ site: "kuromon", scope: "umum", pct: {}, longWindowMultiplier: 1 });
  });
  test.each([["pct.bathTowel", "-5"], ["pct.bathTowel", "5000"], ["multiplier", "0.5"], ["multiplier", "99"], ["multiplier", "x"]])(
    "rejects %s=%s", (k, v) => {
      const vendor = k === "multiplier" ? "umum" : "ICROSS";
      expect(() => parseBufferInput(form({ site: "kuromon", vendor, [k]: v }))).toThrow();
    },
  );
  test("rejects unknown vendor", () => {
    expect(() => parseBufferInput(form({ site: "kuromon", vendor: "X" }))).toThrow();
  });
});

describe("mergeBuffer", () => {
  const stored = { pct: { bathTowel: 50, faceTowel: 5, sheetSingle: 10 }, longWindowMultiplier: 2 };
  test("saving ICROSS keeps Hikari and multiplier; cleared item is dropped", () => {
    expect(mergeBuffer(stored, { site: "kuromon", scope: "ICROSS", pct: { bathTowel: 20 } })).toEqual({
      pct: { bathTowel: 20, sheetSingle: 10 }, longWindowMultiplier: 2,
    });
  });
  test("saving Hikari keeps ICROSS", () => {
    expect(mergeBuffer(stored, { site: "kuromon", scope: "Hikari", pct: { pillowCase: 7 } }).pct).toEqual({ bathTowel: 50, faceTowel: 5, pillowCase: 7 });
  });
  test("umum changes only multiplier; no stored row defaults", () => {
    expect(mergeBuffer(stored, { site: "kuromon", scope: "umum", pct: {}, longWindowMultiplier: 3 })).toEqual({ ...stored, longWindowMultiplier: 3 });
    expect(mergeBuffer(undefined, { site: "kuromon", scope: "Hikari", pct: { pillowCase: 7 } })).toEqual({ pct: { pillowCase: 7 }, longWindowMultiplier: 1 });
  });
});

describe("buffer in order", () => {
  const w = planOrder("2026-12-18").windows[ICROSS.name];
  const days = [...w.stockDays, ...w.orderDays];
  const byDate = Object.fromEntries(days.map((d) => [d, [{ site: "shinsaibashi" as const, date: d, room: "801", guests: 2, nights: 1 }]]));
  // buffer row holds both vendors' items, as saved by the form
  const mixed = { bathTowel: 50, sheetSingle: 10 };

  test("foreign vendor items are filtered instead of throwing", () => {
    expect(bufferForVendor(ICROSS.name, mixed)).toEqual({ bathTowel: 50 });
    expect(bufferForVendor(HIKARI.name, mixed)).toEqual({ sheetSingle: 10 });
  });
  test("pct raises order vs no buffer", () => {
    const run = (bufferPct?: typeof mixed) => {
      const r = buildOrder({ site: "shinsaibashi", vendor: ICROSS, window: w, byDate, bufferPct, stock: { bathTowel: 0 } });
      if (!r.ok) throw new Error("expected ok");
      return r.lines[0].order;
    };
    expect(run(mixed)).toBeGreaterThan(run());
  });
});

describe("overrideView", () => {
  test("shows diff vs sync, stale when sync moved on", () => {
    const sync = { "2026-12-25": [{ site: "shinsaibashi" as const, date: "2026-12-25", room: "801", guests: 4, nights: 1 }] };
    const ov = [
      { site: "shinsaibashi" as const, date: "2026-12-25", room: "801", guests: 2, original: { guests: 3, nights: 1 } },
    ];
    const [r] = overrideView("shinsaibashi", sync, ov);
    expect(r.guests).toBe(2);
    expect(r.sync).toEqual({ guests: 4, nights: 1 });
    expect(r.changed).toEqual(["guests"]);
    expect(r.stale).toBe(true);
    expect(overrideView("kuromon", sync, ov)).toEqual([]);
  });
});

describe("parseRowId", () => {
  test("accepts positive integers", () => expect(parseRowId("7")).toBe(7));
  test.each(["", "  ", "0", "-1", "1.5", "abc", "1e2x", "NaN", "Infinity"])("rejects %p (missing id from delete form must not be silent)", (v) => {
    expect(() => parseRowId(v)).toThrow(/id tidak valid/);
  });
});

describe("tabFromReferer", () => {
  const sites = ["kuromon", "shinsaibashi"];
  test("reads a known tab", () => expect(tabFromReferer("http://x/?orderDate=2026-12-16&tab=shinsaibashi", sites)).toBe("shinsaibashi"));
  test("ignores unknown, missing or invalid", () => {
    expect(tabFromReferer("http://x/?tab=evil", sites)).toBeUndefined();
    expect(tabFromReferer("http://x/", sites)).toBeUndefined();
    expect(tabFromReferer(null, sites)).toBeUndefined();
    expect(tabFromReferer("not a url", sites)).toBeUndefined();
  });
});

describe("isRealIsoDate / parseSiteDate / parseHolidayInput", () => {
  test.each(["2026-12-25", "2028-02-29"])("accepts %s", (d) => expect(isRealIsoDate(d)).toBe(true));
  test.each(["2026-02-30", "2027-02-29", "2026-13-01", "2026-00-10", "2026-12-32", "26-12-25", "", "2026-1-5"])("rejects %p", (d) =>
    expect(isRealIsoDate(d)).toBe(false));
  test("site+date", () => {
    expect(parseSiteDate("kuromon", "2026-12-25")).toEqual({ site: "kuromon", date: "2026-12-25" });
    expect(() => parseSiteDate("osaka", "2026-12-25")).toThrow(/Lokasi/);
    expect(() => parseSiteDate("kuromon", "2026-02-30")).toThrow(/Tanggal/);
  });
  test("holiday vendor must be known", () => {
    expect(parseHolidayInput("V", "2026-12-25", ["V"])).toEqual({ vendor: "V", date: "2026-12-25" });
    expect(() => parseHolidayInput("X", "2026-12-25", ["V"])).toThrow(/Vendor/);
    expect(() => parseHolidayInput("V", "nope", ["V"])).toThrow(/Tanggal/);
  });
});

describe("overrideView edge cases", () => {
  const row = (date: string, room: string, guests: number) => ({ site: "shinsaibashi" as const, date, room, guests, nights: 1 });
  test("override on a date with no sync rows: listed, no sync diff", () => {
    const [r] = overrideView("shinsaibashi", {}, [{ ...row("2026-12-30", "801", 2), original: null }]);
    expect(r.room).toBe("801");
    expect(r.sync).toBeNull();
  });
  test("sorted by date, filtered by site", () => {
    const ov = [
      { ...row("2026-12-26", "801", 1), original: null },
      { ...row("2026-12-24", "801", 1), original: null },
      { site: "kuromon" as const, date: "2026-12-25", room: "503", guests: 1, nights: 1, original: null },
    ];
    expect(overrideView("shinsaibashi", {}, ov).map((r) => r.date)).toEqual(["2026-12-24", "2026-12-26"]);
    expect(overrideView("kuromon", {}, ov)).toHaveLength(1);
  });
});

describe("syncMessage", () => {
  test("tanpa warning: pesan lama", () => {
    expect(syncMessage(3, 2, [])).toBe("Sync selesai (3 hari, 2 lokasi).");
  });
  test("dengan warning: ditempel 'Peringatan: a; b'", () => {
    expect(syncMessage(3, 2, ["kamar 503 2026-12-16: x", "kamar 504 2026-12-16: y"])).toBe(
      "Sync selesai (3 hari, 2 lokasi). Peringatan: kamar 503 2026-12-16: x; kamar 504 2026-12-16: y",
    );
  });
});

describe("keepInputParams", () => {
  test("keeps only stock.* and bag.* params", () => {
    expect(keepInputParams("http://x/?tab=kuromon&stock.bathTowel=5&bag.a=1&orderDate=2026-12-17")).toEqual({ "stock.bathTowel": "5", "bag.a": "1" });
  });
  test("null or garbage referer -> empty", () => {
    expect(keepInputParams(null)).toEqual({});
    expect(keepInputParams("not a url")).toEqual({});
  });
});

describe("override on a manual (unassigned) room", () => {
  test("is not stale when original comes from the merged rows", () => {
    const sync = [{ site: "shinsaibashi" as const, date: "2026-12-25" as const, room: "802", guests: 1, nights: 1 }];
    const manual = [{ site: "shinsaibashi" as const, date: "2026-12-25" as const, room: "801", type: null, guests: 2, nights: 2 }];
    const merged = mergeUnassigned(sync, manual).rows;
    const o = createOverride(merged, { site: "shinsaibashi", date: "2026-12-25", room: "801", guests: 3 });
    expect(o.original).toEqual({ guests: 2, nights: 2 });
    expect(applyOverrides(merged, [o]).find((r) => r.room === "801")?.stale).toBe(false);
    expect(createOverride(sync, { site: "shinsaibashi", date: "2026-12-25", room: "801", guests: 3 }).original).toBeNull();
  });
});
