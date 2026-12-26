import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";

export async function GET(req: Request) {
  const ctx = await withApiContext(req, "dashboard");
  if (!ctx.ok) return ctx.response;

  const db = getDb();
  const summary = await db.getDashboardSummary(ctx.session.userId);
  return NextResponse.json(summary);
}
