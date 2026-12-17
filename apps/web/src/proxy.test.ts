import { afterEach, describe, expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

const env = process.env as Record<string, string | undefined>;
// Random per run: no hardcoded credential literal in the repo.
const TEST_PW = crypto.randomUUID();
const saved = { p: env.PANEL_PASSWORD, n: env.NODE_ENV };
const basic = (u: string, p: string) => `Basic ${btoa(`${u}:${p}`)}`;
const req = (auth?: string) => new NextRequest("http://x/", { headers: auth ? { authorization: auth } : {} });

afterEach(() => {
  for (const [k, v] of [["PANEL_PASSWORD", saved.p], ["NODE_ENV", saved.n]] as const) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
});

describe("proxy", () => {
  test("503 when PANEL_PASSWORD unset in production", () => {
    delete env.PANEL_PASSWORD;
    env.NODE_ENV = "production";
    expect(proxy(req()).status).toBe(503);
  });

  test("passes through in dev when PANEL_PASSWORD unset", () => {
    delete env.PANEL_PASSWORD;
    env.NODE_ENV = "development";
    const res = proxy(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  test("401 with WWW-Authenticate when header missing", () => {
    env.PANEL_PASSWORD = TEST_PW;
    const res = proxy(req());
    expect(res.status).toBe(401);
    expect(res.headers.get("WWW-Authenticate")).toContain("Basic");
  });

  test("401 on wrong password", () => {
    env.PANEL_PASSWORD = TEST_PW;
    expect(proxy(req(basic("any", `${TEST_PW}-wrong`))).status).toBe(401);
  });

  test("passes with valid Basic header", () => {
    env.PANEL_PASSWORD = TEST_PW;
    const res = proxy(req(basic("any", TEST_PW)));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});
