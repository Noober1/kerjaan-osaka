import { describe, expect, test } from "bun:test";
import { credentials, isLoginPage } from "./login";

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
