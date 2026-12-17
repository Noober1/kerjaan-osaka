import { NextResponse } from "next/server";
import { getProgress } from "../../../lib/sync-progress";

export const dynamic = "force-dynamic";

/** Read-only. In-memory per-day scrape counter set by syncData (snapshots are inserted all at once at the end): `{ done, total, running }`. */
export async function GET() {
  return NextResponse.json(getProgress());
}
