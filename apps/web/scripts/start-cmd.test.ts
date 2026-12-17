import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { START_CMD, START_CMD_LINES } from "./start-cmd";

test("restart loop wraps rotation and server launch", () => {
  const at = (s: string) => START_CMD_LINES.findIndex((l) => l.includes(s));
  expect(at(":loop")).toBeGreaterThan(-1);
  expect(at("gtr 5242880")).toBeGreaterThan(at(":loop"));
  expect(at("bun.exe")).toBeGreaterThan(at("gtr 5242880"));
  expect(at("timeout /t 60 /nobreak")).toBeGreaterThan(at("bun.exe"));
  expect(START_CMD_LINES.at(-2)).toBe("goto loop");
});

test("server output is appended to server.log", () => {
  expect(START_CMD).toContain(">> data\\logs\\server.log 2>&1");
});

test.skipIf(process.platform !== "win32")("rotation block works in a path with spaces", () => {
  const dir = mkdtempSync(join(tmpdir(), "osaka rot "));
  mkdirSync(join(dir, "data", "logs"), { recursive: true });
  writeFileSync(join(dir, "data", "logs", "server.log"), "x".repeat(5242881));
  const start = START_CMD_LINES.indexOf(":loop") + 1;
  const end = START_CMD_LINES.findIndex((l) => l.startsWith("bun.exe"));
  const script = ["@echo off", `cd /d "${dir}"`, ...START_CMD_LINES.slice(start, end), ""].join("\r\n");
  writeFileSync(join(dir, "rot.cmd"), script);
  const r = Bun.spawnSync(["cmd.exe", "/c", join(dir, "rot.cmd")]);
  expect(r.exitCode).toBe(0);
  expect(existsSync(join(dir, "data", "logs", "server.log"))).toBe(false);
  expect(readFileSync(join(dir, "data", "logs", "server.log.1")).length).toBe(5242881);
});
