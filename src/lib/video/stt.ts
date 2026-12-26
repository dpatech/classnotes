import type { ApplicationSettings, TranscriptSegment } from "@/types";
import { formatDuration } from "./youtube";

export class MissingSTTCredentialsError extends Error {
  readonly code = "MISSING_STT_CREDENTIALS";
  readonly recoverySuggestion: string;

  constructor(provider: string, envVar: string) {
    super(
      `Speech-to-text transcription requires a valid ${provider} API key (${envVar}).`
    );
    this.recoverySuggestion = `Set ${envVar} in .env.local or Settings, or upload a .txt / .srt / .vtt transcript directly.`;
  }
}

export interface STTResult {
  provider: string;
  language: string;
  segments: TranscriptSegment[];
  rawText: string;
}

const ALLOWED_MEDIA_EXTENSIONS = new Set([
  "mp3",
  "wav",
  "m4a",
  "ogg",
  "webm",
  "mp4",
  "mpeg",
  "mpga",
]);

export function validateMediaUpload(
  filename: string,
  mimeType: string,
  byteSize: number,
  maxUploadSizeMb: number
): void {
  const ext = filename.toLowerCase().split(".").pop() || "";
  if (!ALLOWED_MEDIA_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported media file extension ".${ext}". Allowed: mp3, wav, m4a, ogg, webm, mp4.`
    );
  }
  const maxBytes = maxUploadSizeMb * 1024 * 1024;
  if (byteSize <= 0 || byteSize > maxBytes) {
    throw new Error(
      `Uploaded media file size (${(byteSize / (1024 * 1024)).toFixed(
        1
      )} MB) exceeds the configured limit of ${maxUploadSizeMb} MB.`
    );
  }
  if (
    mimeType &&
    !mimeType.startsWith("audio/") &&
    !mimeType.startsWith("video/") &&
    mimeType !== "application/octet-stream"
  ) {
    throw new Error(`Invalid media MIME type: ${mimeType}`);
  }
}

export async function transcribeAudioBuffer(
  buffer: Buffer,
  filename: string,
  mimeType: string,
  languageHint: string,
  settings: ApplicationSettings
): Promise<STTResult> {
  const provider = settings.sttProvider || "openai";
  const langCode =
    languageHint.toLowerCase() === "hindi"
      ? "hi"
      : languageHint.toLowerCase() === "english"
      ? "en"
      : undefined;

  if (provider === "openai") {
    const apiKey = settings.openaiApiKey?.trim() || process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new MissingSTTCredentialsError("OpenAI Whisper", "OPENAI_API_KEY");
    }
    return transcribeWithWhisperCompatibleEndpoint(
      "https://api.openai.com/v1/audio/transcriptions",
      apiKey,
      "whisper-1",
      "openai",
      buffer,
      filename,
      mimeType,
      langCode
    );
  }

  if (provider === "groq") {
    const apiKey = settings.groqApiKey?.trim() || process.env.GROQ_API_KEY?.trim();
    if (!apiKey) {
      throw new MissingSTTCredentialsError("Groq Whisper", "GROQ_API_KEY");
    }
    return transcribeWithWhisperCompatibleEndpoint(
      "https://api.groq.com/openai/v1/audio/transcriptions",
      apiKey,
      "whisper-large-v3",
      "groq",
      buffer,
      filename,
      mimeType,
      langCode
    );
  }

  if (provider === "deepgram") {
    const apiKey = settings.deepgramApiKey?.trim() || process.env.DEEPGRAM_API_KEY?.trim();
    if (!apiKey) {
      throw new MissingSTTCredentialsError("Deepgram", "DEEPGRAM_API_KEY");
    }
    const url = new URL("https://api.deepgram.com/v1/listen");
    url.searchParams.set("model", "nova-2");
    url.searchParams.set("smart_format", "true");
    url.searchParams.set("utterances", "true");
    if (langCode) url.searchParams.set("language", langCode);

    const res = await fetch(url.toString(), {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": mimeType || "audio/mpeg",
      },
      body: new Uint8Array(buffer),
      signal: AbortSignal.timeout(180000),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Deepgram STT failed (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      results?: {
        utterances?: Array<{ start: number; end: number; transcript: string }>;
        channels?: Array<{ alternatives?: Array<{ transcript?: string }> }>;
      };
    };

    const segments: TranscriptSegment[] = (data.results?.utterances || [])
      .filter((u) => u.transcript?.trim())
      .map((u) => ({
        startSec: u.start,
        endSec: u.end,
        text: u.transcript.trim(),
      }));

    if (segments.length === 0) {
      const fullText = data.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim();
      if (!fullText) {
        throw new Error("Deepgram returned an empty transcript.");
      }
      segments.push({ startSec: 0, endSec: 60, text: fullText });
    }

    return {
      provider: "deepgram",
      language: langCode || "auto",
      segments,
      rawText: segments
        .map((s) => `[${formatDuration(s.startSec)}] ${s.text}`)
        .join("\n"),
    };
  }

  throw new Error(`Unsupported STT provider: ${provider}`);
}

async function transcribeWithWhisperCompatibleEndpoint(
  endpoint: string,
  apiKey: string,
  model: string,
  providerLabel: string,
  buffer: Buffer,
  filename: string,
  mimeType: string,
  langCode?: string
): Promise<STTResult> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(buffer)], {
    type: mimeType || "audio/mpeg",
  });
  form.append("file", blob, filename);
  form.append("model", model);
  form.append("response_format", "verbose_json");
  if (langCode) form.append("language", langCode);

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
    signal: AbortSignal.timeout(180000),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`${providerLabel} STT failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    language?: string;
    text?: string;
    segments?: Array<{ start: number; end: number; text: string }>;
  };

  const segments: TranscriptSegment[] = (data.segments || [])
    .filter((s) => s.text?.trim())
    .map((s) => ({
      startSec: s.start,
      endSec: s.end,
      text: s.text.trim(),
    }));

  if (segments.length === 0 && data.text?.trim()) {
    segments.push({ startSec: 0, endSec: 60, text: data.text.trim() });
  }

  if (segments.length === 0) {
    throw new Error(`${providerLabel} returned an empty audio transcription.`);
  }

  return {
    provider: providerLabel,
    language: data.language || langCode || "auto",
    segments,
    rawText: segments
      .map((s) => `[${formatDuration(s.startSec)}] ${s.text}`)
      .join("\n"),
  };
}
