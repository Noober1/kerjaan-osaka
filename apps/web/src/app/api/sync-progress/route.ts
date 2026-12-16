import { gt, max, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "../../../db";
import * as t from "../../../db/schema";

export const dynamic = "force-dynamic";

/** Read-only. Without `after`: current max snapshot id (baseline). With `after`: number of snapshots added since. */
export async function GET(req: NextRequest) {
  const after = req.nextUrl.searchParams.get("after");
  if (after === null) {
    const [r] = await db().select({ maxId: max(t.syncSnapshots.id) }).from(t.syncSnapshots);
    return NextResponse.json({ maxId: r?.maxId ?? 0 });
  }
  const id = Number(after);
  if (!Number.isInteger(id) || id < 0) return NextResponse.json({ error: "after tidak valid" }, { status: 400 });
  const [r] = await db().select({ count: sql<number>`count(*)` }).from(t.syncSnapshots).where(gt(t.syncSnapshots.id, id));
  return NextResponse.json({ count: Number(r?.count ?? 0) });
}
