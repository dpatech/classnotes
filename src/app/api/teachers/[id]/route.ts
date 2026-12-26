import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";
import { teacherProfileSchema } from "@/lib/security/validation";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await withApiContext(req, "teachers-update");
  if (!ctx.ok) return ctx.response;

  const { id } = await params;
  try {
    const body = await req.json();
    const parsed = teacherProfileSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid teacher data" },
        { status: 400 }
      );
    }

    const db = getDb();
    const updated = await db.updateTeacherProfile(
      id,
      ctx.session.userId,
      parsed.data
    );
    if (!updated) {
      return NextResponse.json({ error: "Teacher not found" }, { status: 404 });
    }
    return NextResponse.json({ teacher: updated });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await withApiContext(req, "teachers-delete");
  if (!ctx.ok) return ctx.response;

  const { id } = await params;
  const db = getDb();
  const ok = await db.deleteTeacherProfile(id, ctx.session.userId);
  if (!ok) {
    return NextResponse.json(
      { error: "Teacher not found or default profile cannot be deleted" },
      { status: 400 }
    );
  }
  return NextResponse.json({ deleted: true });
}
