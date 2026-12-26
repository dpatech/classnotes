import type { TranscriptSegment, YouTubeMetadata } from "@/types";

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function extractYouTubeVideoId(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  let candidate: string | null = null;

  if (host === "youtu.be") {
    const seg = parsed.pathname.split("/").filter(Boolean)[0];
    candidate = seg || null;
  } else if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com" ||
    host === "youtube-nocookie.com"
  ) {
    if (parsed.pathname === "/watch") {
      candidate = parsed.searchParams.get("v");
    } else {
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === "shorts" ||
          parts[0] === "live" ||
          parts[0] === "embed" ||
          parts[0] === "v")
      ) {
        candidate = parts[1];
      }
    }
  } else {
    return null;
  }

  if (!candidate || !VIDEO_ID_REGEX.test(candidate)) {
    return null;
  }
  return candidate;
}

export function formatDuration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function parseIsoDurationSeconds(iso: string): number | null {
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return null;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  kind?: string;
  name?: { simpleText?: string };
}

interface PlayerData {
  playabilityStatus?: {
    status?: string;
    reason?: string;
  };
  videoDetails?: {
    title?: string;
    author?: string;
    lengthSeconds?: string;
    isPrivate?: boolean;
  };
  captions?: {
    playerCaptionsTracklistRenderer?: {
      captionTracks?: CaptionTrack[];
    };
  };
}

function extractPlayerResponseFromHtml(html: string): PlayerData | null {
  const marker = "ytInitialPlayerResponse = ";
  const idx = html.indexOf(marker);
  if (idx === -1) return null;
  const start = idx + marker.length;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1)) as PlayerData;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

async function fetchPublicWatchPlayerData(videoId: string): Promise<PlayerData | null> {
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9,hi;q=0.8",
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    return extractPlayerResponseFromHtml(html);
  } catch {
    return null;
  }
}

export async function fetchYouTubeMetadata(
  rawUrl: string,
  youtubeApiKey?: string
): Promise<YouTubeMetadata> {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    return {
      valid: false,
      videoId: "",
      normalizedUrl: rawUrl,
      title: "",
      channelName: "",
      thumbnailUrl: "",
      durationSeconds: null,
      durationFormatted: null,
      captionsAvailable: null,
      availableCaptionLanguages: [],
      errorCode: "INVALID_URL",
      errorMessage:
        "Please enter a valid YouTube lecture URL (e.g., https://www.youtube.com/watch?v=... or https://youtu.be/...).",
    };
  }

  const normalizedUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const defaultThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  let title = "";
  let channelName = "";
  let thumbnailUrl = defaultThumb;
  let durationSeconds: number | null = null;
  let captionsAvailable: boolean | null = null;
  let availableCaptionLanguages: string[] = [];

  // 1. Optional YouTube Data API v3 (most accurate metadata when key is provided)
  const apiKey = youtubeApiKey?.trim() || process.env.YOUTUBE_API_KEY?.trim();
  if (apiKey) {
    try {
      const apiUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id=${videoId}&key=${encodeURIComponent(
        apiKey
      )}`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(10000) });
      if (res.ok) {
        const data = (await res.json()) as {
          items?: Array<{
            snippet?: {
              title?: string;
              channelTitle?: string;
              thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
            };
            contentDetails?: { duration?: string; caption?: string };
            status?: { privacyStatus?: string };
          }>;
        };
        const item = data.items?.[0];
        if (!item) {
          return {
            valid: false,
            videoId,
            normalizedUrl,
            title: "",
            channelName: "",
            thumbnailUrl: "",
            durationSeconds: null,
            durationFormatted: null,
            captionsAvailable: false,
            availableCaptionLanguages: [],
            errorCode: "VIDEO_UNAVAILABLE",
            errorMessage: "This YouTube video does not exist or is unavailable.",
          };
        }
        if (item.status?.privacyStatus === "private") {
          return {
            valid: false,
            videoId,
            normalizedUrl,
            title: "",
            channelName: "",
            thumbnailUrl: "",
            durationSeconds: null,
            durationFormatted: null,
            captionsAvailable: false,
            availableCaptionLanguages: [],
            errorCode: "VIDEO_RESTRICTED",
            errorMessage:
              "This video is private. ClassToNotes AI respects YouTube access permissions and cannot access private videos.",
          };
        }
        title = item.snippet?.title || "";
        channelName = item.snippet?.channelTitle || "";
        thumbnailUrl =
          item.snippet?.thumbnails?.high?.url ||
          item.snippet?.thumbnails?.medium?.url ||
          defaultThumb;
        if (item.contentDetails?.duration) {
          durationSeconds = parseIsoDurationSeconds(item.contentDetails.duration);
        }
        if (item.contentDetails?.caption) {
          captionsAvailable = item.contentDetails.caption === "true";
        }
      }
    } catch {
      // Fall through to oEmbed + public watch page
    }
  }

  // 2. oEmbed verification
  if (!title) {
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(normalizedUrl)}&format=json`,
        { signal: AbortSignal.timeout(10000) }
      );
      if (oembedRes.ok) {
        const oembed = (await oembedRes.json()) as {
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        };
        title = oembed.title || "";
        channelName = oembed.author_name || "";
        thumbnailUrl = oembed.thumbnail_url || defaultThumb;
      } else if (oembedRes.status === 401 || oembedRes.status === 403 || oembedRes.status === 404) {
        return {
          valid: false,
          videoId,
          normalizedUrl,
          title: "",
          channelName: "",
          thumbnailUrl: "",
          durationSeconds: null,
          durationFormatted: null,
          captionsAvailable: false,
          availableCaptionLanguages: [],
          errorCode: "VIDEO_UNAVAILABLE",
          errorMessage:
            "This YouTube video is private, deleted, embedding-restricted, or does not exist. You can still upload a transcript or authorized media file manually.",
        };
      }
    } catch (err) {
      return {
        valid: false,
        videoId,
        normalizedUrl,
        title: "",
        channelName: "",
        thumbnailUrl: "",
        durationSeconds: null,
        durationFormatted: null,
        captionsAvailable: null,
        availableCaptionLanguages: [],
        errorCode: "NETWORK_ERROR",
        errorMessage: `Unable to reach YouTube to verify video metadata (${
          err instanceof Error ? err.message : "network error"
        }).`,
      };
    }
  }

  // 3. Public watch page enrichment for duration & caption tracks
  const playerData = await fetchPublicWatchPlayerData(videoId);
  if (playerData) {
    const playStatus = playerData.playabilityStatus?.status;
    if (playStatus && playStatus !== "OK") {
      return {
        valid: false,
        videoId,
        normalizedUrl,
        title: title || playerData.videoDetails?.title || "",
        channelName: channelName || playerData.videoDetails?.author || "",
        thumbnailUrl,
        durationSeconds,
        durationFormatted: formatDuration(durationSeconds),
        captionsAvailable: false,
        availableCaptionLanguages: [],
        errorCode: "VIDEO_RESTRICTED",
        errorMessage:
          playerData.playabilityStatus?.reason ||
          `Video is not publicly playable (status: ${playStatus}). Upload an authorized transcript or audio/video file instead.`,
      };
    }

    if (!title && playerData.videoDetails?.title) {
      title = playerData.videoDetails.title;
    }
    if (!channelName && playerData.videoDetails?.author) {
      channelName = playerData.videoDetails.author;
    }
    if (durationSeconds === null && playerData.videoDetails?.lengthSeconds) {
      const parsedSec = Number(playerData.videoDetails.lengthSeconds);
      if (Number.isFinite(parsedSec)) durationSeconds = parsedSec;
    }
    const tracks =
      playerData.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
    availableCaptionLanguages = Array.from(new Set(tracks.map((t) => t.languageCode)));
    if (captionsAvailable === null) {
      captionsAvailable = tracks.length > 0;
    }
  }

  if (!title) {
    return {
      valid: false,
      videoId,
      normalizedUrl,
      title: "",
      channelName: "",
      thumbnailUrl: "",
      durationSeconds: null,
      durationFormatted: null,
      captionsAvailable: null,
      availableCaptionLanguages: [],
      errorCode: "VIDEO_UNAVAILABLE",
      errorMessage: "Could not retrieve metadata for this YouTube URL.",
    };
  }

  return {
    valid: true,
    videoId,
    normalizedUrl,
    title,
    channelName,
    thumbnailUrl,
    durationSeconds,
    durationFormatted: formatDuration(durationSeconds),
    captionsAvailable,
    availableCaptionLanguages,
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, " ")
    .trim();
}

function parseXmlCaptions(xml: string): TranscriptSegment[] {
  const segments: TranscriptSegment[] = [];
  const regex = /<text\s+start="([\d.]+)"(?:\s+dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const startSec = Number(match[1] || 0);
    const dur = Number(match[2] || 3);
    const text = decodeHtmlEntities(match[3].replace(/<[^>]+>/g, " "));
    if (text) {
      segments.push({
        startSec,
        endSec: startSec + dur,
        text,
      });
    }
  }
  return segments;
}

function parseJson3Captions(jsonText: string): TranscriptSegment[] {
  try {
    const parsed = JSON.parse(jsonText) as {
      events?: Array<{
        tStartMs?: number;
        dDurationMs?: number;
        segs?: Array<{ utf8?: string }>;
      }>;
    };
    const segments: TranscriptSegment[] = [];
    for (const ev of parsed.events || []) {
      if (!ev.segs || ev.tStartMs === undefined) continue;
      const text = ev.segs
        .map((s) => s.utf8 || "")
        .join("")
        .replace(/\n+/g, " ")
        .trim();
      if (!text) continue;
      const startSec = ev.tStartMs / 1000;
      const endSec = startSec + (ev.dDurationMs || 3000) / 1000;
      segments.push({ startSec, endSec, text });
    }
    return segments;
  } catch {
    return [];
  }
}

export interface ExtractedTranscriptResult {
  success: boolean;
  language: string;
  segments: TranscriptSegment[];
  rawText: string;
  errorCode?: string;
  errorMessage?: string;
}

export async function extractYouTubeCaptions(
  videoId: string,
  preferredLanguage?: string
): Promise<ExtractedTranscriptResult> {
  const playerData = await fetchPublicWatchPlayerData(videoId);
  if (!playerData) {
    return {
      success: false,
      language: "",
      segments: [],
      rawText: "",
      errorCode: "TRANSCRIPT_UNAVAILABLE",
      errorMessage:
        "Could not retrieve public caption tracks from YouTube. Please upload a transcript (.txt, .srt, .vtt) or an authorized audio/video file.",
    };
  }

  const playStatus = playerData.playabilityStatus?.status;
  if (playStatus && playStatus !== "OK") {
    return {
      success: false,
      language: "",
      segments: [],
      rawText: "",
      errorCode: "VIDEO_RESTRICTED",
      errorMessage:
        playerData.playabilityStatus?.reason ||
        "Video access is restricted. Cannot extract captions.",
    };
  }

  const tracks =
    playerData.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];

  if (tracks.length === 0) {
    return {
      success: false,
      language: "",
      segments: [],
      rawText: "",
      errorCode: "TRANSCRIPT_UNAVAILABLE",
      errorMessage:
        "This YouTube video has no publicly accessible captions/subtitles. Please upload a transcript (.txt, .srt, .vtt) or authorized audio/video file to continue.",
    };
  }

  const prefLower = (preferredLanguage || "").toLowerCase();
  const preferredCodes =
    prefLower === "hindi"
      ? ["hi", "hi-in", "en", "en-in"]
      : prefLower === "hinglish"
      ? ["hi", "en-in", "en"]
      : ["en", "en-in", "hi"];

  let selectedTrack = tracks[0];
  for (const code of preferredCodes) {
    const manual = tracks.find(
      (t) => t.languageCode.toLowerCase() === code && t.kind !== "asr"
    );
    if (manual) {
      selectedTrack = manual;
      break;
    }
    const anyTrack = tracks.find((t) => t.languageCode.toLowerCase().startsWith(code));
    if (anyTrack) {
      selectedTrack = anyTrack;
      break;
    }
  }

  try {
    const json3Url = selectedTrack.baseUrl.includes("fmt=")
      ? selectedTrack.baseUrl
      : `${selectedTrack.baseUrl}&fmt=json3`;
    const res = await fetch(json3Url, { signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const body = await res.text();
      let segments = parseJson3Captions(body);
      if (segments.length === 0) {
        segments = parseXmlCaptions(body);
      }
      if (segments.length > 0) {
        const rawText = segments
          .map((s) => `[${formatDuration(s.startSec)}] ${s.text}`)
          .join("\n");
        return {
          success: true,
          language: selectedTrack.languageCode,
          segments,
          rawText,
        };
      }
    }

    // XML fallback
    const xmlRes = await fetch(selectedTrack.baseUrl, {
      signal: AbortSignal.timeout(12000),
    });
    if (xmlRes.ok) {
      const xml = await xmlRes.text();
      const segments = parseXmlCaptions(xml);
      if (segments.length > 0) {
        const rawText = segments
          .map((s) => `[${formatDuration(s.startSec)}] ${s.text}`)
          .join("\n");
        return {
          success: true,
          language: selectedTrack.languageCode,
          segments,
          rawText,
        };
      }
    }
  } catch (err) {
    return {
      success: false,
      language: "",
      segments: [],
      rawText: "",
      errorCode: "TRANSCRIPT_FETCH_ERROR",
      errorMessage: `Failed while downloading YouTube captions (${
        err instanceof Error ? err.message : "network error"
      }). You can upload a transcript or authorized audio/video file instead.`,
    };
  }

  return {
    success: false,
    language: "",
    segments: [],
    rawText: "",
    errorCode: "TRANSCRIPT_UNAVAILABLE",
    errorMessage:
      "YouTube returned empty caption data (captions may be restricted or unavailable). Please upload a transcript or authorized media file.",
  };
}
