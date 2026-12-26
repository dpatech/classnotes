import type { ApplicationSettings } from "@/types";

export async function generateEducationalIllustration(
  caption: string,
  subject: string,
  settings: ApplicationSettings
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const provider = settings.imageProvider || "none";
  if (provider === "none") return null;

  const prompt = `Clean textbook educational diagram illustration on pure white paper background for ${subject}: ${caption}. Minimalist clear ink lines, no garbled text, high legibility.`;

  if (provider === "openai") {
    const apiKey = settings.openaiApiKey?.trim() || process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) return null;

    try {
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-image-1",
          prompt,
          size: "1024x1024",
        }),
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { data?: Array<{ b64_json?: string }> };
      const b64 = data.data?.[0]?.b64_json;
      if (!b64) return null;
      return { buffer: Buffer.from(b64, "base64"), mimeType: "image/png" };
    } catch {
      return null;
    }
  }

  if (provider === "gemini") {
    const apiKey = settings.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) return null;
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            instances: [{ prompt }],
            parameters: { sampleCount: 1 },
          }),
          signal: AbortSignal.timeout(60000),
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        predictions?: Array<{ bytesBase64Encoded?: string }>;
      };
      const b64 = data.predictions?.[0]?.bytesBase64Encoded;
      if (!b64) return null;
      return { buffer: Buffer.from(b64, "base64"), mimeType: "image/png" };
    } catch {
      return null;
    }
  }

  return null;
}
