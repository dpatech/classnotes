import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";
import { maskSecret } from "@/lib/config";
import { settingsPatchSchema } from "@/lib/security/validation";

export async function GET(req: Request) {
  const ctx = await withApiContext(req, "settings-get");
  if (!ctx.ok) return ctx.response;

  const db = getDb();
  const s = await db.getApplicationSettings(ctx.session.userId);

  return NextResponse.json({
    settings: {
      defaultLanguage: s.defaultLanguage,
      defaultDensity: s.defaultDensity,
      defaultHandwritingStyle: s.defaultHandwritingStyle,
      llmProvider: s.llmProvider,
      llmModel: s.llmModel,
      llmBaseUrl: s.llmBaseUrl || "",
      sttProvider: s.sttProvider,
      visionProvider: s.visionProvider,
      imageProvider: s.imageProvider,
      maxVideoDurationSeconds: s.maxVideoDurationSeconds,
      maxUploadSizeMb: s.maxUploadSizeMb,
      maxProcessingTimeSeconds: s.maxProcessingTimeSeconds,
      maxAiOutputTokens: s.maxAiOutputTokens,
      keyStatus: {
        gemini: Boolean(s.geminiApiKey || process.env.GEMINI_API_KEY),
        openai: Boolean(s.openaiApiKey || process.env.OPENAI_API_KEY),
        anthropic: Boolean(s.anthropicApiKey || process.env.ANTHROPIC_API_KEY),
        customLlm: Boolean(s.customLlmApiKey || process.env.LLM_API_KEY || s.llmBaseUrl || process.env.LLM_BASE_URL),
        groq: Boolean(s.groqApiKey || process.env.GROQ_API_KEY),
        deepgram: Boolean(s.deepgramApiKey || process.env.DEEPGRAM_API_KEY),
        youtube: Boolean(s.youtubeApiKey || process.env.YOUTUBE_API_KEY),
      },
      maskedKeys: {
        geminiApiKey: maskSecret(s.geminiApiKey || process.env.GEMINI_API_KEY),
        openaiApiKey: maskSecret(s.openaiApiKey || process.env.OPENAI_API_KEY),
        anthropicApiKey: maskSecret(s.anthropicApiKey || process.env.ANTHROPIC_API_KEY),
        customLlmApiKey: maskSecret(s.customLlmApiKey || process.env.LLM_API_KEY),
        groqApiKey: maskSecret(s.groqApiKey || process.env.GROQ_API_KEY),
        deepgramApiKey: maskSecret(s.deepgramApiKey || process.env.DEEPGRAM_API_KEY),
        youtubeApiKey: maskSecret(s.youtubeApiKey || process.env.YOUTUBE_API_KEY),
      },
    },
  });
}

export async function PATCH(req: Request) {
  const ctx = await withApiContext(req, "settings-patch");
  if (!ctx.ok) return ctx.response;

  try {
    const body = await req.json();
    const parsed = settingsPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings" },
        { status: 400 }
      );
    }

    const db = getDb();
    const current = await db.getApplicationSettings(ctx.session.userId);
    const data = parsed.data;

    // Only overwrite secret fields when user sends a non-masked non-empty string, or explicit empty clear
    const next = {
      ...current,
      ...data,
      geminiApiKey:
        data.geminiApiKey !== undefined && !data.geminiApiKey.includes("••••")
          ? data.geminiApiKey
          : current.geminiApiKey,
      openaiApiKey:
        data.openaiApiKey !== undefined && !data.openaiApiKey.includes("••••")
          ? data.openaiApiKey
          : current.openaiApiKey,
      anthropicApiKey:
        data.anthropicApiKey !== undefined && !data.anthropicApiKey.includes("••••")
          ? data.anthropicApiKey
          : current.anthropicApiKey,
      customLlmApiKey:
        data.customLlmApiKey !== undefined && !data.customLlmApiKey.includes("••••")
          ? data.customLlmApiKey
          : current.customLlmApiKey,
      groqApiKey:
        data.groqApiKey !== undefined && !data.groqApiKey.includes("••••")
          ? data.groqApiKey
          : current.groqApiKey,
      deepgramApiKey:
        data.deepgramApiKey !== undefined && !data.deepgramApiKey.includes("••••")
          ? data.deepgramApiKey
          : current.deepgramApiKey,
      youtubeApiKey:
        data.youtubeApiKey !== undefined && !data.youtubeApiKey.includes("••••")
          ? data.youtubeApiKey
          : current.youtubeApiKey,
    };

    await db.saveApplicationSettings(ctx.session.userId, next);
    return NextResponse.json({ saved: true });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
