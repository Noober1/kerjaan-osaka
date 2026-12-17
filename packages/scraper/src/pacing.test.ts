import { describe, expect, test } from "bun:test";
import { DEFAULT_DELAY_MS, parseDelayMs, remainingDelay } from "./scrapeMonth";

describe("pacing", () => {
  test("parseDelayMs: default 1000, 0 mematikan, sampah jatuh ke default", () => {
    expect(parseDelayMs(undefined)).toBe(DEFAULT_DELAY_MS);
    expect(parseDelayMs("")).toBe(DEFAULT_DELAY_MS);
    expect(parseDelayMs("0")).toBe(0);
    expect(parseDelayMs("2500")).toBe(2500);
    expect(parseDelayMs("abc")).toBe(DEFAULT_DELAY_MS);
    expect(parseDelayMs("-5")).toBe(DEFAULT_DELAY_MS);
  });

  test("remainingDelay: load pertama tanpa tunggu, lalu sisa jeda, tidak negatif", () => {
    expect(remainingDelay(null, 5000, 1000)).toBe(0);
    expect(remainingDelay(5000, 5300, 1000)).toBe(700);
    expect(remainingDelay(5000, 7000, 1000)).toBe(0);
    expect(remainingDelay(5000, 5000, 0)).toBe(0);
  });
});
