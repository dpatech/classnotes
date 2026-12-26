import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/helpers";
import { getDb } from "@/lib/db";
import { storageService } from "@/lib/storage";
import { lectureOptionsSchema } from "@/lib/security/validation";
import { extractYouTubeVideoId } from "@/lib/video/youtube";
import { parseTranscriptFileContent } from "@/lib/video/transcript-parser";
import { validateMediaUpload } from "@/lib/video/stt";
import {
  createInitialStages,
  launchBackgroundJob,
  type JobExecutionPayload,
} from "@/lib/jobs/pipeline";

const ALLOWED_TRANSCRIPT_EXTS = new Set(["txt", "srt", "vtt"]);
const ALLOWED_IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp"]);

export async function POST(req: Request) {
  const ctx = await withApiContext(req, "lecture-submit");
  if (!ctx.ok) return ctx.response;

  const db = getDb();
  const settings = await db.getApplicationSettings(ctx.session.userId);
  const contentType = req.headers.get("content-type") || "";

  let youtubeUrl: string | null = null;
  let titleOverride: string | null = null;
  let teacherProfileId = "";
  let manualTranscriptText: string | null = null;
  let optionsInput: Record<string, unknown> = {};
  let transcriptFile: File | null = null;
  let mediaFile: File | null = null;
  const frameFiles: File[] = [];

  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      youtubeUrl = (form.get("youtubeUrl") as string) || null;
      titleOverride = (form.get("titleOverride") as string) || null;
      teacherProfileId = String(form.get("teacherProfileId") || "");
      manualTranscriptText = (form.get("manualTranscriptText") as string) || null;
      const optionsRaw = form.get("options") as string | null;
      if (optionsRaw) {
        optionsInput = JSON.parse(optionsRaw);
      }
      const tf = form.get("transcriptFile");
      if (tf instanceof File && tf.size > 0) transcriptFile = tf;
      const mf = form.get("mediaFile");
      if (mf instanceof File && mf.size > 0) mediaFile = mf;
      for (const item of form.getAll("frameFiles")) {
        if (item instanceof File && item.size > 0) frameFiles.push(item);
      }
    } else {
      const body = await req.json();
      youtubeUrl = body.youtubeUrl || null;
      titleOverride = body.titleOverride || null;
      teacherProfileId = String(body.teacherProfileId || "");
      manualTranscriptText = body.manualTranscriptText || null;
      optionsInput = body.options || {};
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload" },
      { status: 400 }
    );
  }

  const parsedOptions = lectureOptionsSchema.safeParse(optionsInput);
  if (!parsedOptions.success) {
    return NextResponse.json(
      {
        error: parsedOptions.error.issues[0]?.message || "Invalid generation options",
      },
      { status: 400 }
    );
  }

  if (!teacherProfileId) {
    return NextResponse.json(
      { error: "Please select a teacher profile." },
      { status: 400 }
    );
  }

  const teacher = await db.getTeacherProfile(teacherProfileId, ctx.session.userId);
  if (!teacher) {
    return NextResponse.json(
      { error: "Selected teacher profile was not found." },
      { status: 404 }
    );
  }

  const cleanUrl = youtubeUrl?.trim() || null;
  let videoId: string | null = null;
  if (cleanUrl) {
    videoId = extractYouTubeVideoId(cleanUrl);
    if (!videoId && !transcriptFile && !manualTranscriptText?.trim() && !mediaFile) {
      return NextResponse.json(
        {
          error:
            "Invalid YouTube URL. Please enter a valid youtube.com or youtu.be link, or upload a transcript/media file.",
          code: "INVALID_YOUTUBE_URL",
        },
        { status: 400 }
      );
    }
  }

  if (!cleanUrl && !transcriptFile && !manualTranscriptText?.trim() && !mediaFile) {
    return NextResponse.json(
      {
        error:
          "Provide a YouTube lecture URL, a transcript file/text, or an authorized audio/video file.",
      },
      { status: 400 }
    );
  }

  const lectureIdHint = crypto.randomUUID();
  let uploadedTranscriptPath: string | null = null;
  let uploadedTranscriptName: string | null = null;
  let uploadedMediaPath: string | null = null;
  let uploadedMediaName: string | null = null;
  let uploadedMediaMime: string | null = null;
  const uploadedFramePaths: Array<{ path: string; mimeType: string }> = [];

  try {
    if (transcriptFile) {
      const ext = transcriptFile.name.toLowerCase().split(".").pop() || "";
      if (!ALLOWED_TRANSCRIPT_EXTS.has(ext)) {
        return NextResponse.json(
          { error: "Transcript file must be .txt, .srt, or .vtt." },
          { status: 400 }
        );
      }
      if (transcriptFile.size > 10 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Transcript file exceeds 10 MB limit." },
          { status: 400 }
        );
      }
      const text = await transcriptFile.text();
      parseTranscriptFileContent(text, transcriptFile.name);
      uploadedTranscriptName = transcriptFile.name;
      uploadedTranscriptPath = await storageService.saveBuffer(
        `uploads/${lectureIdHint}/transcript.${ext}`,
        Buffer.from(text, "utf8"),
        "text/plain"
      );
    } else if (manualTranscriptText && manualTranscriptText.trim().length > 0) {
      parseTranscriptFileContent(manualTranscriptText, "pasted-transcript.txt");
      uploadedTranscriptName = "pasted-transcript.txt";
      uploadedTranscriptPath = await storageService.saveBuffer(
        `uploads/${lectureIdHint}/transcript.txt`,
        Buffer.from(manualTranscriptText, "utf8"),
        "text/plain"
      );
    }

    if (mediaFile) {
      validateMediaUpload(
        mediaFile.name,
        mediaFile.type,
        mediaFile.size,
        settings.maxUploadSizeMb
      );
      const buf = Buffer.from(await mediaFile.arrayBuffer());
      const ext = mediaFile.name.toLowerCase().split(".").pop() || "mp3";
      uploadedMediaName = mediaFile.name;
      uploadedMediaMime = mediaFile.type || "audio/mpeg";
      uploadedMediaPath = await storageService.saveBuffer(
        `uploads/${lectureIdHint}/media.${ext}`,
        buf,
        uploadedMediaMime
      );
    }

    for (let i = 0; i < Math.min(frameFiles.length, 6); i++) {
      const f = frameFiles[i];
      const ext = f.name.toLowerCase().split(".").pop() || "png";
      if (!ALLOWED_IMAGE_EXTS.has(ext) || f.size > 10 * 1024 * 1024) continue;
      const buf = Buffer.from(await f.arrayBuffer());
      const relPath = await storageService.saveBuffer(
        `uploads/${lectureIdHint}/frame-${i + 1}.${ext}`,
        buf,
        f.type || "image/png"
      );
      uploadedFramePaths.push({ path: relPath, mimeType: f.type || "image/png" });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload validation failed" },
      { status: 400 }
    );
  }

  const sourceType = uploadedMediaPath
    ? "uploaded_media"
    : uploadedTranscriptPath && !cleanUrl
    ? "uploaded_transcript"
    : "youtube";

  const lecture = await db.createLecture({
    ownerId: ctx.session.userId,
    youtubeUrl: cleanUrl,
    videoId,
    title:
      titleOverride?.trim() ||
      (videoId ? `YouTube Lecture (${videoId})` : uploadedMediaName || "Uploaded Lecture"),
    channelName: null,
    thumbnailUrl: videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null,
    durationSeconds: null,
    sourceType,
    status: "queued",
    metadataJson: {},
  });

  const jobPayload: JobExecutionPayload = {
    youtubeUrl: cleanUrl,
    teacherProfileId: teacher.id,
    options: parsedOptions.data,
    uploadedTranscriptPath,
    uploadedTranscriptName,
    uploadedMediaPath,
    uploadedMediaName,
    uploadedMediaMime,
    uploadedFramePaths,
  };

  const job = await db.createProcessingJob({
    ownerId: ctx.session.userId,
    lectureId: lecture.id,
    documentId: null,
    currentStage: "validating_video",
    stages: createInitialStages(),
    status: "pending",
    errorCode: null,
    errorMessage: null,
    recoverySuggestion: null,
    payload: jobPayload as unknown as Record<string, unknown>,
    retryCount: 0,
    startedAt: null,
    completedAt: null,
  });

  launchBackgroundJob(job.id, ctx.session.userId);

  return NextResponse.json(
    {
      jobId: job.id,
      lectureId: lecture.id,
      status: job.status,
    },
    { status: 201 }
  );
}
