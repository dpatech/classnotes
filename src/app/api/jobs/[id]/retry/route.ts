import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";
import { createInitialStages, launchBackgroundJob } from "@/lib/jobs/pipeline";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await withApiContext(req, "job-retry");
  if (!ctx.ok) return ctx.response;

  const { id } = await params;
  const db = getDb();
  const job = await db.getProcessingJob(id, ctx.session.userId);
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }
  if (job.status === "running") {
    return NextResponse.json(
      { error: "Job is already running" },
      { status: 409 }
    );
  }

  const updated = await db.updateProcessingJob(id, {
    status: "pending",
    currentStage: "validating_video",
    stages: createInitialStages(),
    errorCode: null,
    errorMessage: null,
    recoverySuggestion: null,
    retryCount: job.retryCount + 1,
    completedAt: null,
  });

  launchBackgroundJob(id, ctx.session.userId);
  return NextResponse.json({ job: updated });
}
