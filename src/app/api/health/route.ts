import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isSupabaseAuthEnabled, isSupabaseConfigured } from "@/lib/config";
import { detectChromiumExecutable } from "@/lib/notes/pdf-renderer";

export async function GET() {
  const db = getDb();
  let chromiumAvailable = false;
  try {
    detectChromiumExecutable();
    chromiumAvailable = true;
  } catch {
    chromiumAvailable = false;
  }

  return NextResponse.json({
    status: "ok",
    databaseMode: db.mode,
    supabaseConfigured: isSupabaseConfigured(),
    supabaseAuthEnabled: isSupabaseAuthEnabled(),
    chromiumAvailable,
    providers: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      openaiConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      anthropicConfigured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      customLlmConfigured: Boolean(process.env.LLM_BASE_URL?.trim()),
      groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
      deepgramConfigured: Boolean(process.env.DEEPGRAM_API_KEY?.trim()),
      youtubeDataApiConfigured: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
    },
  });
}
