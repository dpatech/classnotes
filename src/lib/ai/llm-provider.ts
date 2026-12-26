import type { ApplicationSettings } from "@/types";

export class MissingLLMCredentialsError extends Error {
  readonly code = "MISSING_LLM_CREDENTIALS";
  readonly recoverySuggestion: string;

  constructor(provider: string, envVar: string) {
    super(
      `AI lecture understanding requires valid ${provider} credentials (${envVar}). No simulated AI responses are generated when credentials are missing.`
    );
    this.recoverySuggestion = `Configure ${envVar} in .env.local or in Settings → AI Providers, then click Retry on this job.`;
  }
}

export interface LLMCallResult<T> {
  data: T;
  provider: string;
  model: string;
}

export function extractJsonFromText<T>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error("LLM response was not valid JSON.");
  }
}

function pickModelForProvider(
  provider: "gemini" | "openai" | "anthropic" | "groq" | "custom",
  configuredModel?: string
): string {
  const m = (configuredModel || "").trim();
  if (provider === "gemini") {
    return m.startsWith("gemini") && m !== "gemini-2.5-flash"
      ? m
      : process.env.GEMINI_MODEL || "gemini-3.5-flash";
  }
  if (provider === "openai") {
    return m && !m.startsWith("gemini") && !m.startsWith("claude")
      ? m
      : process.env.OPENAI_MODEL || "gpt-4o-mini";
  }
  if (provider === "anthropic") {
    return m.startsWith("claude")
      ? m
      : process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest";
  }
  if (provider === "groq") {
    return m && !m.startsWith("gemini") && !m.startsWith("claude") && !m.startsWith("gpt-")
      ? m
      : process.env.GROQ_LLM_MODEL || "llama-3.3-70b-versatile";
  }
  return m && !m.startsWith("gemini") ? m : process.env.LLM_MODEL || "llama3.1";
}

function resolveProviderAndKey(settings: ApplicationSettings): {
  provider: "gemini" | "openai" | "anthropic" | "groq" | "custom";
  apiKey: string;
  model: string;
  baseUrl?: string;
} {
  const geminiKey = settings.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim() || "";
  const openaiKey = settings.openaiApiKey?.trim() || process.env.OPENAI_API_KEY?.trim() || "";
  const anthropicKey =
    settings.anthropicApiKey?.trim() || process.env.ANTHROPIC_API_KEY?.trim() || "";
  const groqKey = settings.groqApiKey?.trim() || process.env.GROQ_API_KEY?.trim() || "";
  const customKey = settings.customLlmApiKey?.trim() || process.env.LLM_API_KEY?.trim() || "";
  const customUrl = settings.llmBaseUrl?.trim() || process.env.LLM_BASE_URL?.trim() || "";

  const preferred = settings.llmProvider || "gemini";

  if (preferred === "gemini" && geminiKey) {
    return {
      provider: "gemini",
      apiKey: geminiKey,
      model: pickModelForProvider("gemini", settings.llmModel),
    };
  }
  if (preferred === "openai" && openaiKey) {
    return {
      provider: "openai",
      apiKey: openaiKey,
      model: pickModelForProvider("openai", settings.llmModel),
    };
  }
  if (preferred === "anthropic" && anthropicKey) {
    return {
      provider: "anthropic",
      apiKey: anthropicKey,
      model: pickModelForProvider("anthropic", settings.llmModel),
    };
  }
  if (preferred === "groq" && groqKey) {
    return {
      provider: "groq",
      apiKey: groqKey,
      model: pickModelForProvider("groq", settings.llmModel),
      baseUrl: "https://api.groq.com/openai/v1",
    };
  }
  if (preferred === "custom" && customUrl) {
    return {
      provider: "custom",
      apiKey: customKey || "local",
      model: pickModelForProvider("custom", settings.llmModel),
      baseUrl: customUrl,
    };
  }

  // Fallback to any configured provider
  if (geminiKey) {
    return {
      provider: "gemini",
      apiKey: geminiKey,
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash",
    };
  }
  if (openaiKey) {
    return {
      provider: "openai",
      apiKey: openaiKey,
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    };
  }
  if (anthropicKey) {
    return {
      provider: "anthropic",
      apiKey: anthropicKey,
      model: process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest",
    };
  }
  if (groqKey) {
    return {
      provider: "groq",
      apiKey: groqKey,
      model: process.env.GROQ_LLM_MODEL || "llama-3.3-70b-versatile",
      baseUrl: "https://api.groq.com/openai/v1",
    };
  }
  if (customUrl) {
    return {
      provider: "custom",
      apiKey: customKey || "local",
      model: process.env.LLM_MODEL || "llama3.1",
      baseUrl: customUrl,
    };
  }

  const envMap: Record<string, string> = {
    gemini: "GEMINI_API_KEY",
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
    groq: "GROQ_API_KEY",
    custom: "LLM_BASE_URL and LLM_API_KEY",
  };
  throw new MissingLLMCredentialsError(preferred, envMap[preferred] || "GEMINI_API_KEY");
}

export async function generateStructuredJson<T>(
  systemPrompt: string,
  userPrompt: string,
  settings: ApplicationSettings
): Promise<LLMCallResult<T>> {
  const { provider, apiKey, model, baseUrl } = resolveProviderAndKey(settings);
  const maxTokens = settings.maxAiOutputTokens || 16384;

  if (provider === "gemini") {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
          maxOutputTokens: Math.min(maxTokens, 65536),
        },
      }),
      signal: AbortSignal.timeout(180000),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 400)}`);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Gemini API returned an empty response.");
    return { data: extractJsonFromText<T>(text), provider, model };
  }

  if (provider === "openai" || provider === "groq" || provider === "custom") {
    const endpoint =
      provider === "groq" || provider === "custom"
        ? `${baseUrl!.replace(/\/+$/, "")}/chat/completions`
        : "https://api.openai.com/v1/chat/completions";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: Math.min(maxTokens, 16384),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(180000),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`${provider} API error (${res.status}): ${errText.slice(0, 400)}`);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content;
    if (!text) throw new Error(`${provider} API returned an empty response.`);
    return { data: extractJsonFromText<T>(text), provider, model };
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: Math.min(maxTokens, 8192),
        temperature: 0.2,
        system: systemPrompt,
        messages: [
          {
            role: "user",
            content: `${userPrompt}\n\nRespond ONLY with valid JSON.`,
          },
        ],
      }),
      signal: AbortSignal.timeout(180000),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Anthropic API error (${res.status}): ${errText.slice(0, 400)}`);
    }
    const json = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text = json.content?.find((c) => c.type === "text")?.text;
    if (!text) throw new Error("Anthropic API returned an empty response.");
    return { data: extractJsonFromText<T>(text), provider, model };
  }

  throw new Error(`Unsupported LLM provider: ${provider}`);
}
