import type { TranscriptSegment } from "@/types";
import { formatDuration } from "./youtube";

function parseTimestampToSec(raw: string): number {
  const cleaned = raw.trim().replace(",", ".");
  const parts = cleaned.split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

export function parseTranscriptFileContent(
  content: string,
  filename?: string
): { segments: TranscriptSegment[]; rawText: string } {
  const trimmed = content.replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    throw new Error("Uploaded transcript is empty.");
  }

  const ext = (filename || "").toLowerCase().split(".").pop() || "txt";
  const segments: TranscriptSegment[] = [];

  if (ext === "srt" || ext === "vtt" || trimmed.startsWith("WEBVTT")) {
    const blocks = trimmed
      .replace(/^WEBVTT[^\n]*\n+/i, "")
      .split(/\r?\n\r?\n+/);

    for (const block of blocks) {
      const lines = block
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) continue;

      const timeLineIdx = lines.findIndex((l) => l.includes("-->"));
      if (timeLineIdx === -1) continue;

      const [startRaw, endRaw] = lines[timeLineIdx].split("-->").map((s) => s.trim());
      const startSec = parseTimestampToSec(startRaw.split(" ")[0]);
      const endSec = parseTimestampToSec(endRaw.split(" ")[0]);
      const text = lines
        .slice(timeLineIdx + 1)
        .join(" ")
        .replace(/<[^>]+>/g, "")
        .trim();

      if (text) {
        segments.push({
          startSec,
          endSec: endSec > startSec ? endSec : startSec + 4,
          text,
        });
      }
    }
  } else {
    // Plain text: check for optional [MM:SS] or HH:MM:SS prefixes
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let cursorSec = 0;
    for (const line of lines) {
      const tsMatch = line.match(/^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*[-–:]?\s*(.+)$/);
      if (tsMatch) {
        const startSec = parseTimestampToSec(tsMatch[1]);
        const text = tsMatch[2].trim();
        if (text) {
          segments.push({ startSec, endSec: startSec + 10, text });
          cursorSec = startSec + 10;
        }
      } else {
        segments.push({ startSec: cursorSec, endSec: cursorSec + 15, text: line });
        cursorSec += 15;
      }
    }
  }

  if (segments.length === 0) {
    throw new Error(
      "Could not parse any readable transcript lines from the provided file."
    );
  }

  const rawText = segments
    .map((s) => `[${formatDuration(s.startSec)}] ${s.text}`)
    .join("\n");

  return { segments, rawText };
}
