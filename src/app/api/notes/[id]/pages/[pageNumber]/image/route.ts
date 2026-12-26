import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";
import { storageService } from "@/lib/storage";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string; pageNumber: string }> }
) {
  const ctx = await withApiContext(req, "page-image");
  if (!ctx.ok) return ctx.response;

  const { id, pageNumber } = await params;
  const pageNum = Number(pageNumber);
  if (!Number.isInteger(pageNum) || pageNum < 1) {
    return NextResponse.json({ error: "Invalid page number" }, { status: 400 });
  }

  const db = getDb();
  const doc = await db.getNotesDocument(id, ctx.session.userId);
  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  const page = await db.getPageByNumber(doc.id, pageNum);
  if (!page || !page.imageStoragePath) {
    return NextResponse.json({ error: "Page image not available" }, { status: 404 });
  }

  const buf = await storageService.readBuffer(page.imageStoragePath);
  if (!buf) {
    return NextResponse.json({ error: "Page image file missing" }, { status: 404 });
  }

  const url = new URL(req.url);
  const download = url.searchParams.get("download") === "1";

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      ...(download
        ? {
            "Content-Disposition": `attachment; filename="classtonotes-page-${pageNum}.png"`,
          }
        : {}),
      "Cache-Control": "no-store",
    },
  });
}
