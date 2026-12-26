import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ApplicationSettings, VisualFrameObservation } from "@/types";

const execFileAsync = promisify(execFile);

export interface FrameInput {
  timestampSec: number;
  mimeType: string;
  buffer: Buffer;
}

export async function extractFramesWithFfmpeg(
  videoBuffer: Buffer,
  filename: string,
  maxFrames = 6
): Promise<{ frames: FrameInput[]; note?: string }> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ctn-frames-"));
  const videoPath = path.join(tmpDir, path.basename(filename));
  try {
    fs.writeFileSync(videoPath, videoBuffer);
    // Extract 1 frame every 45s up to maxFrames
    const outPattern = path.join(tmpDir, "frame-%02d.jpg");
    await execFileAsync(
      "ffmpeg",
      ["-y", "-i", videoPath, "-vf", "fps=1/45,scale=1024:-1", "-frames:v", String(maxFrames), outPattern],
      { timeout: 45000 }
    );
    const files = fs
      .readdirSync(tmpDir)
      .filter((f) => f.startsWith("frame-") && f.endsWith(".jpg"))
      .sort();
    const frames: FrameInput[] = files.map((file, idx) => ({
      timestampSec: idx * 45,
      mimeType: "image/jpeg",
      buffer: fs.readFileSync(path.join(tmpDir, file)),
    }));
    return { frames };
  } catch {
    return {
      frames: [],
      note: "ffmpeg not available or frame extraction failed; proceeding with audio/transcript only.",
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function analyzeVisualFrames(
  frames: FrameInput[],
  settings: ApplicationSettings
): Promise<{ observations: VisualFrameObservation[]; note?: string }> {
  if (frames.length === 0) {
    return {
      observations: [],
      note: "No visual video frames were supplied for multimodal inspection.",
    };
  }

  const provider = settings.visionProvider || "gemini";
  const prompt = `You are analyzing educational lecture video frames (slides, whiteboard, diagrams, equations).
For each frame, extract:
1. Visible board text, headings, or mathematical formulas accurately.
2. Any diagram, chart, or visual explanation shown.
Respond strictly in JSON array format: [{"index": 0, "summary": "...", "boardText": "...", "diagramDetected": true}].`;

  if (provider === "gemini") {
    const apiKey = settings.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return {
        observations: [],
        note: "GEMINI_API_KEY is not configured; skipped multimodal visual frame analysis.",
      };
    }

    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    frames.slice(0, 6).forEach((f, idx) => {
      parts.push({ text: `Frame #${idx} (timestamp ${f.timestampSec}s):` });
      parts.push({
        inlineData: {
          mimeType: f.mimeType,
          data: f.buffer.toString("base64"),
        },
      });
    });

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: { responseMimeType: "application/json" },
        }),
        signal: AbortSignal.timeout(60000),
      }
    );

    if (!res.ok) {
      return {
        observations: [],
        note: `Gemini vision request returned ${res.status}; continuing with transcript.`,
      };
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    try {
      const parsed = JSON.parse(raw) as Array<{
        index?: number;
        summary?: string;
        boardText?: string;
        diagramDetected?: boolean;
      }>;
      return {
        observations: parsed.map((item, i) => ({
          timestampSec: frames[item.index ?? i]?.timestampSec ?? i * 45,
          summary: item.summary || "",
          boardText: item.boardText || "",
          diagramDetected: Boolean(item.diagramDetected),
        })),
      };
    } catch {
      return { observations: [], note: "Vision output could not be parsed as JSON." };
    }
  }

  if (provider === "openai") {
    const apiKey = settings.openaiApiKey?.trim() || process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      return {
        observations: [],
        note: "OPENAI_API_KEY is not configured; skipped multimodal visual frame analysis.",
      };
    }

    const contentParts: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];
    frames.slice(0, 6).forEach((f, idx) => {
      contentParts.push({
        type: "text",
        text: `Frame #${idx} (timestamp ${f.timestampSec}s):`,
      });
      contentParts.push({
        type: "image_url",
        image_url: {
          url: `data:${f.mimeType};base64,${f.buffer.toString("base64")}`,
        },
      });
    });

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        messages: [{ role: "user", content: contentParts }],
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!res.ok) {
      return {
        observations: [],
        note: `OpenAI vision request returned ${res.status}; continuing with transcript.`,
      };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content || "{}";
    try {
      const parsed = JSON.parse(raw) as
        | Array<{
            index?: number;
            summary?: string;
            boardText?: string;
            diagramDetected?: boolean;
          }>
        | { frames?: Array<{ index?: number; summary?: string; boardText?: string; diagramDetected?: boolean }> };
      const list = Array.isArray(parsed) ? parsed : parsed.frames || [];
      return {
        observations: list.map((item, i) => ({
          timestampSec: frames[item.index ?? i]?.timestampSec ?? i * 45,
          summary: item.summary || "",
          boardText: item.boardText || "",
          diagramDetected: Boolean(item.diagramDetected),
        })),
      };
    } catch {
      return { observations: [], note: "Vision output could not be parsed as JSON." };
    }
  }

  return { observations: [] };
}
