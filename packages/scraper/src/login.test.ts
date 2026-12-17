import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { credentials, isLoginPage, loginIfNeeded } from "./login";
import { assertNotLoginPage, isRealDate, loadHtml } from "./scrapeMonth";

describe("login", () => {
  test("isLoginPage mendeteksi field password", () => {
    expect(isLoginPage('<form><input type="password" name="p"></form>')).toBe(true);
    expect(isLoginPage('<div class="status-item"></div>')).toBe(false);
  });
  test("credentials undefined kalau env kosong", () => {
    const old = { u: process.env.MINPAKU_USER, p: process.env.MINPAKU_PASS };
    delete process.env.MINPAKU_USER;
    delete process.env.MINPAKU_PASS;
    expect(credentials()).toBeUndefined();
    process.env.MINPAKU_USER = "u";
    process.env.MINPAKU_PASS = "p";
    expect(credentials()).toEqual({ user: "u", pass: "p" });
    if (old.u === undefined) delete process.env.MINPAKU_USER; else process.env.MINPAKU_USER = old.u;
    if (old.p === undefined) delete process.env.MINPAKU_PASS; else process.env.MINPAKU_PASS = old.p;
  });
});

describe("loginIfNeeded", () => {
  const ENV = ["MINPAKU_USER", "MINPAKU_PASS"] as const;
  const saved = ENV.map((k) => process.env[k]);
  afterEach(() => ENV.forEach((k, i) => (saved[i] === undefined ? delete process.env[k] : (process.env[k] = saved[i]))));

  // Page stub minimal: locator(sel) -> {count, first, fill, click, waitFor, innerText}
  function stubPage(o: { password?: boolean; captcha?: boolean; gone?: boolean }) {
    const loc = (sel: string): any => ({
      count: async () => (sel.includes("password") ? (o.password ? 1 : 0) : sel.includes("captcha") ? (o.captcha ? 1 : 0) : 1),
      first: () => loc(sel),
      fill: async () => undefined,
      click: async () => undefined,
      waitFor: async () => { if (!o.gone) throw new Error("timeout"); },
      innerText: async () => "ID atau password salah",
    });
    return { locator: loc, waitForLoadState: async () => undefined } as any;
  }
  const setCreds = () => { process.env.MINPAKU_USER = "u"; process.env.MINPAKU_PASS = "p"; };

  test("tanpa field password: langsung return", async () => {
    await loginIfNeeded(stubPage({ password: false }));
  });
  test("form login tanpa kredensial: error menyebut MINPAKU_USER", async () => {
    delete process.env.MINPAKU_USER; delete process.env.MINPAKU_PASS;
    await expect(loginIfNeeded(stubPage({ password: true }))).rejects.toThrow("MINPAKU_USER");
  });
  test("captcha: error captcha", async () => {
    setCreds();
    await expect(loginIfNeeded(stubPage({ password: true, captcha: true }))).rejects.toThrow(/captcha/);
  });
  test("form hilang setelah klik: sukses", async () => {
    setCreds();
    await loginIfNeeded(stubPage({ password: true, gone: true }));
  });
  test("form tetap tampil: error dengan teks form", async () => {
    setCreds();
    await expect(loginIfNeeded(stubPage({ password: true, gone: false }))).rejects.toThrow("ID atau password salah");
  });
});

describe("assertNotLoginPage", () => {
  test("throw untuk halaman login, lolos untuk halaman biasa/kosong", () => {
    expect(() => assertNotLoginPage('<input type="password">', "u")).toThrow(/halaman login/);
    expect(() => assertNotLoginPage("<div></div>", "u")).not.toThrow();
  });
});

describe("isRealDate", () => {
  test("tolak tanggal mustahil, terima yang nyata", () => {
    expect(isRealDate("2026-02-31")).toBe(false);
    expect(isRealDate("2026-04-31")).toBe(false);
    expect(isRealDate("2027-02-29")).toBe(false);
    expect(isRealDate("2028-02-29")).toBe(true);
    expect(isRealDate("2026-12-16")).toBe(true);
  });
});

describe("loadHtml", () => {
  const LOGIN = '<form><input type="password"></form>';
  const OK = '<div class="status-item"></div>';
  // Page stub: passwordCounts = hasil berurutan locator(password).count(); contents = hasil berurutan content().
  function ctx(o: { passwordCounts: number[]; contents: string[]; found?: boolean; detached?: boolean }) {
    const calls = { goto: 0, closed: 0 };
    const pc = [...o.passwordCounts];
    const ct = [...o.contents];
    const loc = (sel: string): any => ({
      count: async () => (sel.includes("password") ? (pc.shift() ?? 0) : 0),
      first: () => loc(sel),
      fill: async () => undefined,
      click: async () => undefined,
      waitFor: async () => { if (!o.detached) throw new Error("timeout"); },
      innerText: async () => "",
    });
    const page = {
      goto: async () => { calls.goto++; },
      locator: loc,
      waitForSelector: async () => { if (o.found === false) throw new Error("timeout"); },
      content: async () => ct.shift() ?? "",
      waitForLoadState: async () => undefined,
      close: async () => { calls.closed++; },
    };
    return { context: { newPage: async () => page } as any, calls };
  }
  const prev = { u: process.env.MINPAKU_USER, p: process.env.MINPAKU_PASS, d: process.env.MINPAKU_DELAY_MS };
  beforeEach(() => { process.env.MINPAKU_USER = "u"; process.env.MINPAKU_PASS = "p"; process.env.MINPAKU_DELAY_MS = "0"; });
  afterEach(() => {
    for (const [k, v] of [["MINPAKU_USER", prev.u], ["MINPAKU_PASS", prev.p], ["MINPAKU_DELAY_MS", prev.d]] as const) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });

  test("field password -> login -> goto kedua -> html halaman asli", async () => {
    const { context, calls } = ctx({ passwordCounts: [1, 1], contents: [OK], detached: true });
    expect(await loadHtml(context, "http://x/", ".status-item")).toBe(OK);
    expect(calls.goto).toBe(2);
    expect(calls.closed).toBe(1);
  });
  test("tanpa form login: satu goto", async () => {
    const { context, calls } = ctx({ passwordCounts: [0], contents: [OK] });
    await loadHtml(context, "http://x/", ".status-item");
    expect(calls.goto).toBe(1);
  });
  test("required=false: selector tak muncul tetap return html", async () => {
    const { context } = ctx({ passwordCounts: [0], contents: [OK], found: false });
    expect(await loadHtml(context, "http://x/", ".status-item", false)).toBe(OK);
  });
  test("required=true: selector tak muncul -> error", async () => {
    const { context, calls } = ctx({ passwordCounts: [0], contents: [OK], found: false });
    await expect(loadHtml(context, "http://x/", ".status-item")).rejects.toThrow("tidak muncul");
    expect(calls.closed).toBe(1);
  });
  test("form terlepas tapi setelah goto ulang masih halaman login: throw", async () => {
    const { context, calls } = ctx({ passwordCounts: [1, 1], contents: [LOGIN], detached: true });
    await expect(loadHtml(context, "http://x/", ".status-item", false)).rejects.toThrow("Masih di halaman login");
    expect(calls.goto).toBe(2);
    expect(calls.closed).toBe(1);
  });
  test("page.close gagal tidak menutupi error asli", async () => {
    const { context } = ctx({ passwordCounts: [0], contents: [LOGIN] });
    const page = await context.newPage();
    page.close = async () => { throw new Error("close boom"); };
    await expect(loadHtml(context, "http://x/", ".status-item", false)).rejects.toThrow("Masih di halaman login");
  });
});
