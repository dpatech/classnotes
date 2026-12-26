import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { regenerateSingleDocumentPage } from "@/lib/jobs/pipeline";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string; pageNumber: string }> }
) {
  const ctx = await withApiContext(req, "page-regen");
  if (!ctx.ok) return ctx.response;

  const { id, pageNumber } = await params;
  const pageNum = Number(pageNumber);
  if (!Number.isInteger(pageNum) || pageNum < 1) {
    return NextResponse.json({ error: "Invalid page number" }, { status: 400 });
  }

  try {
    const doc = await regenerateSingleDocumentPage(id, ctx.session.userId, pageNum);
    return NextResponse.json({ document: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Page regeneration failed" },
      { status: 400 }
    );
  }
}
