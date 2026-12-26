import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { regenerateFullDocumentFromStoredAnalysis } from "@/lib/jobs/pipeline";
import { lectureOptionsSchema } from "@/lib/security/validation";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await withApiContext(req, "notes-regen");
  if (!ctx.ok) return ctx.response;

  const { id } = await params;
  let optionsOverride;
  try {
    const body = await req.json().catch(() => ({}));
    if (body && body.options) {
      const parsed = lectureOptionsSchema.partial().safeParse(body.options);
      if (parsed.success) optionsOverride = parsed.data;
    }
  } catch {
    optionsOverride = undefined;
  }

  try {
    const doc = await regenerateFullDocumentFromStoredAnalysis(
      id,
      ctx.session.userId,
      optionsOverride
    );
    return NextResponse.json({ document: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Regeneration failed" },
      { status: 400 }
    );
  }
}
