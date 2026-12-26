import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";
import { storageService } from "@/lib/storage";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await withApiContext(req, "notes-get");
  if (!ctx.ok) return ctx.response;

  const { id } = await params;
  const db = getDb();
  const document = await db.getNotesDocument(id, ctx.session.userId);
  if (!document) {
    return NextResponse.json({ error: "Notes document not found" }, { status: 404 });
  }

  const [pages, analysis, lecture] = await Promise.all([
    db.getDocumentPages(document.id),
    document.lectureAnalysisId
      ? db.getAnalysisById(document.lectureAnalysisId)
      : db.getAnalysisByLectureId(document.lectureId),
    db.getLecture(document.lectureId, ctx.session.userId),
  ]);

  return NextResponse.json({
    document,
    pages,
    lecture,
    analysis: analysis
      ? {
          detectedSubject: analysis.detectedSubject,
          teachingSequence: analysis.teachingSequence,
          topicsCovered: analysis.structuredJson.topicsCovered,
          keyTakeaways: analysis.structuredJson.keyTakeaways,
          modelProvider: analysis.modelProvider,
          modelName: analysis.modelName,
        }
      : null,
  });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await withApiContext(req, "notes-delete");
  if (!ctx.ok) return ctx.response;

  const { id } = await params;
  const db = getDb();
  const doc = await db.getNotesDocument(id, ctx.session.userId);
  if (!doc) {
    return NextResponse.json({ error: "Notes document not found" }, { status: 404 });
  }

  const assets = await db.listAssetsByDocument(doc.id, ctx.session.userId);
  for (const a of assets) {
    await storageService.deleteFile(a.storagePath).catch(() => {});
  }
  await db.deleteAssetsByDocument(doc.id, ctx.session.userId);
  await db.deleteNotesDocument(doc.id, ctx.session.userId);

  return NextResponse.json({ deleted: true });
}
