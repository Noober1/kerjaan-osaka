import { describe, expect, test } from "bun:test";
import { checkBasicAuth } from "./basic-auth";

const hdr = (userPass: string) => `Basic ${Buffer.from(userPass, "utf8").toString("base64")}`;

describe("checkBasicAuth", () => {
  test("correct password, any username", () => {
    expect(checkBasicAuth(hdr("anyone:s3cret"), "s3cret")).toBe(true);
    expect(checkBasicAuth(hdr(":s3cret"), "s3cret")).toBe(true);
    expect(checkBasicAuth(hdr("a:b:c"), "b:c")).toBe(true); // colon in password
  });
  test("non-ASCII password (UTF-8)", () => {
    expect(checkBasicAuth(hdr("u:パスワード"), "パスワード")).toBe(true);
    expect(checkBasicAuth(hdr("u:パスワード"), "x")).toBe(false);
  });
  test("wrong password or different length", () => {
    expect(checkBasicAuth(hdr("u:nope"), "s3cret")).toBe(false);
    expect(checkBasicAuth(hdr("u:"), "s3cret")).toBe(false);
  });
  test("malformed header never throws", () => {
    for (const h of [null, "", "Bearer x", "Basic ", "Basic !!!not-base64!!!", `Basic ${Buffer.from("nocolon").toString("base64")}`]) {
      expect(checkBasicAuth(h, "s3cret")).toBe(false);
    }
  });
});
