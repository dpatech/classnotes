import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";
import { teacherProfileSchema } from "@/lib/security/validation";

export async function GET(req: Request) {
  const ctx = await withApiContext(req, "teachers-list");
  if (!ctx.ok) return ctx.response;

  const db = getDb();
  const teachers = await db.listTeacherProfiles(ctx.session.userId);
  return NextResponse.json({ teachers });
}

export async function POST(req: Request) {
  const ctx = await withApiContext(req, "teachers-create");
  if (!ctx.ok) return ctx.response;

  try {
    const body = await req.json();
    const parsed = teacherProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid teacher data" },
        { status: 400 }
      );
    }

    const db = getDb();
    const teacher = await db.createTeacherProfile(ctx.session.userId, {
      ...parsed.data,
      isDefault: false,
    });
    return NextResponse.json({ teacher }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
