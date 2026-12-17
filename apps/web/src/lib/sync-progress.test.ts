import { beforeEach, expect, test } from "bun:test";
import { getProgress, resetProgress, startProgress, tickProgress } from "./sync-progress";

beforeEach(resetProgress);

test("idle by default", () => {
  expect(getProgress()).toEqual({ done: 0, total: null, running: false });
});

test("start then ticks count up", () => {
  startProgress(3);
  tickProgress();
  tickProgress();
  expect(getProgress()).toEqual({ done: 2, total: 3, running: true });
});

test("tick while idle is ignored", () => {
  tickProgress();
  expect(getProgress().done).toBe(0);
});

test("reset clears a running sync", () => {
  startProgress(2);
  tickProgress();
  resetProgress();
  expect(getProgress()).toEqual({ done: 0, total: null, running: false });
});

test("getProgress returns a copy", () => {
  startProgress(1);
  getProgress().done = 99;
  expect(getProgress().done).toBe(0);
});
