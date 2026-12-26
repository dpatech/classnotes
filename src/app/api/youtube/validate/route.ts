import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";
import { youtubeValidateSchema } from "@/lib/security/validation";
import { fetchYouTubeMetadata } from "@/lib/video/youtube";

export async function POST(req: Request) {
  const ctx = await withApiContext(req, "yt-validate");
  if (!ctx.ok) return ctx.response;

  try {
    const body = await req.json();
    const parsed = youtubeValidateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          valid: false,
          errorCode: "INVALID_INPUT",
          errorMessage: parsed.error.issues[0]?.message || "Invalid YouTube URL",
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const settings = await db.getApplicationSettings(ctx.session.userId);
    const meta = await fetchYouTubeMetadata(
      parsed.data.url,
      settings.youtubeApiKey
    );

    if (!meta.valid) {
      return NextResponse.json(meta, { status: 422 });
    }
    return NextResponse.json(meta);
  } catch {
    return NextResponse.json(
      { valid: false, errorCode: "BAD_REQUEST", errorMessage: "Invalid JSON payload" },
      { status: 400 }
    );
  }
}
