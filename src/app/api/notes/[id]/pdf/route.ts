import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";
import { storageService } from "@/lib/storage";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await withApiContext(req, "notes-pdf");
  if (!ctx.ok) return ctx.response;

  const { id } = await params;
  const db = getDb();
  const doc = await db.getNotesDocument(id, ctx.session.userId);
  if (!doc || !doc.pdfStoragePath) {
    return NextResponse.json({ error: "PDF not available" }, { status: 404 });
  }

  const buf = await storageService.readBuffer(doc.pdfStoragePath);
  if (!buf) {
    return NextResponse.json({ error: "PDF file missing in storage" }, { status: 404 });
  }

  const safeTitle = doc.title
    .replace(/[^a-zA-Z0-9\u0900-\u097F _-]+/g, "")
    .trim()
    .slice(0, 80) || "ClassToNotes";

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(
        `${safeTitle}.pdf`
      )}"`,
      "Cache-Control": "no-store",
    },
  });
}
