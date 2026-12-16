import { NextResponse, type NextRequest } from "next/server";

/** Single shared-secret gate (HTTP Basic, any username). PANEL_PASSWORD unset: open in dev, closed in production. */
export function proxy(req: NextRequest) {
  const secret = process.env.PANEL_PASSWORD;
  if (!secret) {
    return process.env.NODE_ENV === "production"
      ? new NextResponse("PANEL_PASSWORD belum diisi.", { status: 503 })
      : NextResponse.next();
  }
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Basic ")) {
    const pass = atob(auth.slice(6)).split(":").slice(1).join(":");
    if (pass === secret) return NextResponse.next();
  }
  return new NextResponse("Login diperlukan.", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="osaka"' } });
}
