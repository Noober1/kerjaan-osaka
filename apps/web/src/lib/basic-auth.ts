import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** True when `header` is `Basic base64(user:pass)` and pass equals `secret` (any username). Never throws. */
export function checkBasicAuth(header: string | null, secret: string): boolean {
  if (!header?.startsWith("Basic ")) return false;
  let decoded: string;
  try {
    decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  } catch {
    return false;
  }
  const i = decoded.indexOf(":");
  if (i < 0) return false;
  return timingSafeEqual(digest(decoded.slice(i + 1)), digest(secret));
}
