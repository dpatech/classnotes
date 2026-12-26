import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await withApiContext(req, "job-get");
  if (!ctx.ok) return ctx.response;

  const { id } = await params;
  const db = getDb();
  const job = await db.getProcessingJob(id, ctx.session.userId);
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }
  return NextResponse.json({ job });
}
