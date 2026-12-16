import { afterEach, describe, expect, test } from "bun:test";
import { credentials, isLoginPage, loginIfNeeded } from "./login";
import { assertNotLoginPage } from "./scrapeMonth";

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
