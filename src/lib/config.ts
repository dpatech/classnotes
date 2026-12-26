import path from "node:path";

export const DEFAULT_LOCAL_USER_ID = "00000000-0000-0000-0000-000000000001";
export const DEFAULT_TEACHER_AADITYA_ID = "00000000-0000-0000-0000-000000000101";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function isSupabaseAuthEnabled(): boolean {
  return (
    isSupabaseConfigured() &&
    process.env.ENABLE_SUPABASE_AUTH?.toLowerCase() === "true" &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim())
  );
}

export function getDataDir(): string {
  return path.resolve(process.cwd(), "data");
}

export function getStorageDir(): string {
  return path.resolve(process.cwd(), "storage");
}

export function getProcessingLimits() {
  return {
    maxVideoDurationSeconds: Number(process.env.MAX_VIDEO_DURATION_SECONDS || 10800),
    maxUploadSizeMb: Number(process.env.MAX_UPLOAD_SIZE_MB || 100),
    maxProcessingTimeSeconds: Number(process.env.MAX_PROCESSING_TIME_SECONDS || 600),
    maxAiOutputTokens: Number(process.env.MAX_AI_OUTPUT_TOKENS || 16384),
  };
}

export function getRateLimitConfig() {
  return {
    maxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 30),
    windowSeconds: Number(process.env.RATE_LIMIT_WINDOW_SECONDS || 60),
  };
}

export function maskSecret(value?: string | null): string {
  if (!value || value.trim().length === 0) return "";
  const trimmed = value.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}
