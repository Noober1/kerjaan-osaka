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

test("server is launched with the bundled bun.exe by explicit path, not via PATH", () => {
  const line = START_CMD_LINES.find((l) => l.includes("--bun apps\\web\\server.js"));
  expect(line?.startsWith("\"%~dp0bun.exe\" ")).toBe(true);
  expect(START_CMD_LINES.some((l) => l.startsWith("bun.exe"))).toBe(false);
});

test("server output is appended to server.log", () => {
  expect(START_CMD).toContain(">> data\\logs\\server.log 2>&1");
});

test.skipIf(process.platform !== "win32")("rotation block works in a path with spaces", () => {
  const dir = mkdtempSync(join(tmpdir(), "osaka rot "));
  mkdirSync(join(dir, "data", "logs"), { recursive: true });
  writeFileSync(join(dir, "data", "logs", "server.log"), "x".repeat(5242881));
  const start = START_CMD_LINES.indexOf(":loop") + 1;
  const end = START_CMD_LINES.findIndex((l) => l.includes("bun.exe\" --bun"));
  const script = ["@echo off", `cd /d "${dir}"`, ...START_CMD_LINES.slice(start, end), ""].join("\r\n");
  writeFileSync(join(dir, "rot.cmd"), script);
  const r = Bun.spawnSync(["cmd.exe", "/c", join(dir, "rot.cmd")]);
  expect(r.exitCode).toBe(0);
  expect(existsSync(join(dir, "data", "logs", "server.log"))).toBe(false);
  expect(readFileSync(join(dir, "data", "logs", "server.log.1")).length).toBe(5242881);
});

test("relative DB_FILE and MIGRATIONS_DIR are made absolute after .env.local loading", () => {
  const at = (s: string) => START_CMD_LINES.findIndex((l) => l.includes(s));
  expect(at("set \"DB_FILE=%%~fP\"")).toBeGreaterThan(at(".env.local"));
  expect(at("set \"MIGRATIONS_DIR=%%~fP\"")).toBeGreaterThan(at(".env.local"));
  expect(at("defined DB_FILE for")).toBeGreaterThan(-1);
  expect(at("defined MIGRATIONS_DIR for")).toBeGreaterThan(-1);
});

test.skipIf(process.platform !== "win32")("relative DB_FILE resolves to the dist folder, not elsewhere", () => {
  const dir = mkdtempSync(join(tmpdir(), "osaka abs "));
  const lines = START_CMD_LINES.filter((l) => l.includes("%%~fP"));
  writeFileSync(join(dir, "abs.cmd"), ["@echo off", `cd /d "${dir}"`, "set DB_FILE=data\\osaka.db", "set MIGRATIONS_DIR=apps\\web\\drizzle", ...lines, "echo %DB_FILE%", "echo %MIGRATIONS_DIR%", ""].join("\r\n"));
  const out = Bun.spawnSync(["cmd.exe", "/c", join(dir, "abs.cmd")], { cwd: tmpdir() }).stdout.toString().trim().split(/\r?\n/);
  expect(out[0].toLowerCase()).toBe(join(dir, "data", "osaka.db").toLowerCase());
  expect(out[1].toLowerCase()).toBe(join(dir, "apps", "web", "drizzle").toLowerCase());
});
