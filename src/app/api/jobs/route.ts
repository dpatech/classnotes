import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";

export async function GET(req: Request) {
  const ctx = await withApiContext(req, "jobs-list");
  if (!ctx.ok) return ctx.response;

  const db = getDb();
  const jobs = await db.listProcessingJobs(ctx.session.userId, 50);
  return NextResponse.json({ jobs });
}
