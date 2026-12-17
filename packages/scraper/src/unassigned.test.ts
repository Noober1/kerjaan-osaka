import { describe, expect, test } from "bun:test";
import { summarizeUnassigned } from "./unassigned";

const window = { stockDays: ["2026-12-16", "2026-12-17"], orderDays: ["2026-12-18", "2026-12-19"] };

describe("summarizeUnassigned", () => {
  test("hanya orderDays dihitung sebagai kekurangan, stockDays dikecualikan", () => {
    const out = summarizeUnassigned({ "2026-12-16": 2, "2026-12-17": 1, "2026-12-18": 3, "2026-12-19": 1 }, window);
    expect(out.shortfall).toBe(4);
    expect(out.stockDaysCount).toBe(3);
  });

  test("unassigned di stockDays menghasilkan catatan info", () => {
    const out = summarizeUnassigned({ "2026-12-16": 2 }, window);
    expect(out.shortfall).toBe(0);
    expect(out.stockNote).toContain("2 booking");
  });

  test("tanpa unassigned di stockDays: tanpa catatan", () => {
    const out = summarizeUnassigned({ "2026-12-18": 1 }, window);
    expect(out.shortfall).toBe(1);
    expect(out.stockNote).toBeNull();
  });
});
