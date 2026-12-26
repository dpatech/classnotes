import { getDb } from "@/lib/db";
import { storageService } from "@/lib/storage";
import {
  extractYouTubeCaptions,
  extractYouTubeVideoId,
  fetchYouTubeMetadata,
} from "@/lib/video/youtube";
import { parseTranscriptFileContent } from "@/lib/video/transcript-parser";
import {
  MissingSTTCredentialsError,
  transcribeAudioBuffer,
} from "@/lib/video/stt";
import {
  analyzeVisualFrames,
  extractFramesWithFfmpeg,
  type FrameInput,
} from "@/lib/video/vision";
import { analyzeLectureToStructuredNotes } from "@/lib/ai/lecture-analyzer";
import { MissingLLMCredentialsError } from "@/lib/ai/llm-provider";
import { generateEducationalIllustration } from "@/lib/ai/image-gen";
import {
  composeAndRenderDocument,
  renderPagesAndPdfFromHtml,
} from "@/lib/notes/pdf-renderer";
import { renderNoteBlockHtml, wrapPageShell } from "@/lib/notes/page-composer";
import type {
  NotesDocumentRecord,
  NotesGenerationOptions,
  ProcessingStageId,
  ProcessingStageState,
  StructuredLectureAnalysis,
  TranscriptSegment,
  VisualFrameObservation,
} from "@/types";

export const ORDERED_STAGES: Array<{ id: ProcessingStageId; label: string }> = [
  { id: "validating_video", label: "Validating video" },
  { id: "fetching_metadata", label: "Fetching lecture information" },
  { id: "extracting_transcript", label: "Extracting transcript" },
  { id: "transcribing_audio", label: "Transcribing audio (if required)" },
  { id: "analyzing_visuals", label: "Analyzing visual content (if available)" },
  { id: "understanding_structure", label: "Understanding teaching structure" },
  { id: "organizing_content", label: "Organizing educational content" },
  { id: "creating_pages", label: "Creating handwritten pages" },
  { id: "rendering_pdf", label: "Rendering PDF" },
  { id: "completed", label: "Completed" },
];

export function createInitialStages(): ProcessingStageState[] {
  return ORDERED_STAGES.map((s) => ({
    id: s.id,
    label: s.label,
    status: "pending",
  }));
}

declare global {
  var __ctnActiveJobs: Set<string> | undefined;
}

function getActiveJobSet(): Set<string> {
  if (!globalThis.__ctnActiveJobs) {
    globalThis.__ctnActiveJobs = new Set<string>();
  }
  return globalThis.__ctnActiveJobs;
}

export interface JobExecutionPayload {
  youtubeUrl?: string | null;
  teacherProfileId: string;
  options: NotesGenerationOptions;
  uploadedTranscriptPath?: string | null;
  uploadedTranscriptName?: string | null;
  uploadedMediaPath?: string | null;
  uploadedMediaName?: string | null;
  uploadedMediaMime?: string | null;
  uploadedFramePaths?: Array<{ path: string; mimeType: string }> | null;
}

async function setStageState(
  jobId: string,
  stages: ProcessingStageState[],
  stageId: ProcessingStageId,
  status: ProcessingStageState["status"],
  detail?: string
): Promise<ProcessingStageState[]> {
  const now = new Date().toISOString();
  const next = stages.map((s) => {
    if (s.id !== stageId) return s;
    return {
      ...s,
      status,
      detail: detail ?? s.detail,
      startedAt: status === "running" ? now : s.startedAt,
      completedAt:
        status === "completed" || status === "skipped" || status === "failed"
          ? now
          : s.completedAt,
    };
  });
  const db = getDb();
  await db.updateProcessingJob(jobId, {
    currentStage: stageId,
    stages: next,
  });
  return next;
}

class StageFailureError extends Error {
  constructor(
    public stage: ProcessingStageId,
    public code: string,
    message: string,
    public recoverySuggestion: string
  ) {
    super(message);
  }
}

export function launchBackgroundJob(jobId: string, ownerId: string): void {
  const active = getActiveJobSet();
  if (active.has(jobId)) return;
  active.add(jobId);

  setImmediate(() => {
    runLecturePipelineJob(jobId, ownerId)
      .catch((err) => {
        console.error(`[ClassToNotes] Job ${jobId} crashed:`, err);
      })
      .finally(() => {
        active.delete(jobId);
      });
  });
}

export async function runLecturePipelineJob(
  jobId: string,
  ownerId: string
): Promise<void> {
  const db = getDb();
  const job = await db.getProcessingJob(jobId, ownerId);
  if (!job) return;

  const settings = await db.getApplicationSettings(ownerId);
  const payload = job.payload as unknown as JobExecutionPayload;
  let stages = createInitialStages();

  await db.updateProcessingJob(jobId, {
    status: "running",
    currentStage: "validating_video",
    stages,
    errorCode: null,
    errorMessage: null,
    recoverySuggestion: null,
    startedAt: new Date().toISOString(),
    completedAt: null,
  });

  const startedAtMs = Date.now();
  const timeoutMs = (settings.maxProcessingTimeSeconds || 600) * 1000;
  const checkTimeout = () => {
    if (Date.now() - startedAtMs > timeoutMs) {
      throw new StageFailureError(
        job.currentStage,
        "PROCESSING_TIMEOUT",
        `Job exceeded configured processing limit of ${settings.maxProcessingTimeSeconds}s.`,
        "Increase MAX_PROCESSING_TIME_SECONDS in Settings or submit a shorter lecture segment."
      );
    }
  };

  try {
    const lecture = await db.getLecture(job.lectureId, ownerId);
    if (!lecture) {
      throw new StageFailureError(
        "validating_video",
        "LECTURE_NOT_FOUND",
        "Lecture record no longer exists.",
        "Submit the lecture again."
      );
    }

    // 1. Validating video
    stages = await setStageState(jobId, stages, "validating_video", "running");
    let videoId: string | null = lecture.videoId;
    if (payload.youtubeUrl) {
      videoId = extractYouTubeVideoId(payload.youtubeUrl);
      if (!videoId) {
        throw new StageFailureError(
          "validating_video",
          "INVALID_YOUTUBE_URL",
          "The submitted YouTube URL is invalid or unsupported.",
          "Enter a valid youtube.com/watch?v=... or youtu.be/... link."
        );
      }
      stages = await setStageState(
        jobId,
        stages,
        "validating_video",
        "completed",
        `Verified YouTube ID: ${videoId}`
      );
    } else {
      stages = await setStageState(
        jobId,
        stages,
        "validating_video",
        "completed",
        "Validated uploaded authorized lecture source"
      );
    }

    checkTimeout();

    // 2. Fetching lecture information
    stages = await setStageState(jobId, stages, "fetching_metadata", "running");
    let lectureTitle = lecture.title;
    if (payload.youtubeUrl && videoId) {
      const meta = await fetchYouTubeMetadata(
        payload.youtubeUrl,
        settings.youtubeApiKey
      );
      if (!meta.valid) {
        // If user also supplied an authorized transcript/media fallback, allow continuing!
        if (!payload.uploadedTranscriptPath && !payload.uploadedMediaPath) {
          throw new StageFailureError(
            "fetching_metadata",
            meta.errorCode || "VIDEO_UNAVAILABLE",
            meta.errorMessage || "YouTube video metadata could not be retrieved.",
            "Verify the video is public, or upload a transcript (.txt/.srt/.vtt) or authorized audio/video file."
          );
        }
        stages = await setStageState(
          jobId,
          stages,
          "fetching_metadata",
          "completed",
          "YouTube metadata restricted; using uploaded lecture files"
        );
      } else {
        if (
          meta.durationSeconds &&
          meta.durationSeconds > settings.maxVideoDurationSeconds
        ) {
          throw new StageFailureError(
            "fetching_metadata",
            "DURATION_LIMIT_EXCEEDED",
            `Video duration (${meta.durationFormatted}) exceeds the configured maximum (${Math.round(
              settings.maxVideoDurationSeconds / 60
            )} minutes).`,
            "Increase Max Video Duration in Settings if you want to process longer lectures."
          );
        }
        lectureTitle = meta.title || lecture.title;
        await db.updateLecture(lecture.id, ownerId, {
          title: lectureTitle,
          channelName: meta.channelName,
          thumbnailUrl: meta.thumbnailUrl,
          durationSeconds: meta.durationSeconds,
          metadataJson: meta as unknown as Record<string, unknown>,
        });
        stages = await setStageState(
          jobId,
          stages,
          "fetching_metadata",
          "completed",
          `${lectureTitle}${meta.durationFormatted ? ` (${meta.durationFormatted})` : ""}`
        );
      }
    } else {
      stages = await setStageState(
        jobId,
        stages,
        "fetching_metadata",
        "completed",
        lectureTitle
      );
    }

    checkTimeout();

    // 3 & 4. Extracting transcript / Transcribing audio
    const existingTranscript = await db.getTranscriptByLectureId(lecture.id);
    let segments: TranscriptSegment[] = existingTranscript?.segments || [];
    let rawText = existingTranscript?.rawText || "";

    if (!existingTranscript) {
      stages = await setStageState(jobId, stages, "extracting_transcript", "running");

      if (payload.uploadedTranscriptPath) {
        const buf = await storageService.readBuffer(payload.uploadedTranscriptPath);
        if (!buf) {
          throw new StageFailureError(
            "extracting_transcript",
            "UPLOAD_NOT_FOUND",
            "Uploaded transcript file could not be read from storage.",
            "Re-upload the transcript file and retry."
          );
        }
        const parsed = parseTranscriptFileContent(
          buf.toString("utf8"),
          payload.uploadedTranscriptName || "transcript.txt"
        );
        segments = parsed.segments;
        rawText = parsed.rawText;
        await db.saveLectureTranscript({
          lectureId: lecture.id,
          source: "manual_upload",
          language: payload.options.language,
          rawText,
          segments,
          visualFrames: [],
        });
        stages = await setStageState(
          jobId,
          stages,
          "extracting_transcript",
          "completed",
          `Parsed uploaded transcript (${segments.length} segments)`
        );
        stages = await setStageState(
          jobId,
          stages,
          "transcribing_audio",
          "skipped",
          "Not needed — uploaded transcript provided"
        );
      } else if (videoId && !payload.uploadedMediaPath) {
        const ytCaptions = await extractYouTubeCaptions(
          videoId,
          payload.options.language
        );
        if (!ytCaptions.success) {
          throw new StageFailureError(
            "extracting_transcript",
            ytCaptions.errorCode || "TRANSCRIPT_UNAVAILABLE",
            ytCaptions.errorMessage ||
              "Public captions are unavailable for this YouTube video.",
            "Upload a transcript (.txt/.srt/.vtt) or an authorized audio/video file in Create New Notes."
          );
        }
        segments = ytCaptions.segments;
        rawText = ytCaptions.rawText;
        await db.saveLectureTranscript({
          lectureId: lecture.id,
          source: "youtube_captions",
          language: ytCaptions.language,
          rawText,
          segments,
          visualFrames: [],
        });
        stages = await setStageState(
          jobId,
          stages,
          "extracting_transcript",
          "completed",
          `Extracted YouTube captions (${ytCaptions.language}, ${segments.length} segments)`
        );
        stages = await setStageState(
          jobId,
          stages,
          "transcribing_audio",
          "skipped",
          "Not required — YouTube captions extracted"
        );
      } else if (payload.uploadedMediaPath) {
        stages = await setStageState(
          jobId,
          stages,
          "extracting_transcript",
          "skipped",
          "Proceeding directly to Speech-to-Text for uploaded media"
        );
        stages = await setStageState(jobId, stages, "transcribing_audio", "running");
        const mediaBuf = await storageService.readBuffer(payload.uploadedMediaPath);
        if (!mediaBuf) {
          throw new StageFailureError(
            "transcribing_audio",
            "MEDIA_NOT_FOUND",
            "Uploaded audio/video file was not found in storage.",
            "Re-upload the media file and submit again."
          );
        }
        try {
          const stt = await transcribeAudioBuffer(
            mediaBuf,
            payload.uploadedMediaName || "lecture.mp3",
            payload.uploadedMediaMime || "audio/mpeg",
            payload.options.language,
            settings
          );
          segments = stt.segments;
          rawText = stt.rawText;
          await db.saveLectureTranscript({
            lectureId: lecture.id,
            source: "speech_to_text",
            language: stt.language,
            rawText,
            segments,
            visualFrames: [],
          });
          stages = await setStageState(
            jobId,
            stages,
            "transcribing_audio",
            "completed",
            `Transcribed via ${stt.provider} (${segments.length} segments)`
          );
        } catch (err) {
          if (err instanceof MissingSTTCredentialsError) {
            throw new StageFailureError(
              "transcribing_audio",
              err.code,
              err.message,
              err.recoverySuggestion
            );
          }
          throw new StageFailureError(
            "transcribing_audio",
            "STT_FAILED",
            err instanceof Error ? err.message : "Audio transcription failed.",
            "Verify your STT API key and audio format, or upload a text transcript."
          );
        }
      } else {
        throw new StageFailureError(
          "extracting_transcript",
          "NO_LECTURE_SOURCE",
          "No accessible YouTube captions, transcript file, or media file was provided.",
          "Provide a YouTube URL with captions, a transcript file, or an authorized audio/video file."
        );
      }
    } else {
      stages = await setStageState(
        jobId,
        stages,
        "extracting_transcript",
        "completed",
        `Loaded cached transcript (${segments.length} segments)`
      );
      stages = await setStageState(
        jobId,
        stages,
        "transcribing_audio",
        "skipped",
        "Using stored transcript"
      );
    }

    checkTimeout();

    // 5. Analyzing visual content (if available)
    stages = await setStageState(jobId, stages, "analyzing_visuals", "running");
    let visualFrames: VisualFrameObservation[] =
      existingTranscript?.visualFrames || [];
    if (visualFrames.length === 0) {
      const framesToAnalyze: FrameInput[] = [];
      if (payload.uploadedFramePaths && payload.uploadedFramePaths.length > 0) {
        for (let i = 0; i < payload.uploadedFramePaths.length; i++) {
          const item = payload.uploadedFramePaths[i];
          const buf = await storageService.readBuffer(item.path);
          if (buf) {
            framesToAnalyze.push({
              timestampSec: i * 30,
              mimeType: item.mimeType,
              buffer: buf,
            });
          }
        }
      } else if (
        payload.uploadedMediaPath &&
        payload.uploadedMediaMime?.startsWith("video/")
      ) {
        const videoBuf = await storageService.readBuffer(payload.uploadedMediaPath);
        if (videoBuf) {
          const extracted = await extractFramesWithFfmpeg(
            videoBuf,
            payload.uploadedMediaName || "lecture.mp4"
          );
          framesToAnalyze.push(...extracted.frames);
        }
      }

      if (framesToAnalyze.length > 0) {
        const visionRes = await analyzeVisualFrames(framesToAnalyze, settings);
        visualFrames = visionRes.observations;
        if (visualFrames.length > 0) {
          await db.saveLectureTranscript({
            lectureId: lecture.id,
            source: existingTranscript?.source || "youtube_captions",
            language: existingTranscript?.language || payload.options.language,
            rawText,
            segments,
            visualFrames,
          });
          stages = await setStageState(
            jobId,
            stages,
            "analyzing_visuals",
            "completed",
            `Analyzed ${visualFrames.length} lecture frame(s)`
          );
        } else {
          stages = await setStageState(
            jobId,
            stages,
            "analyzing_visuals",
            "skipped",
            visionRes.note || "Visual analysis yielded no frames"
          );
        }
      } else {
        stages = await setStageState(
          jobId,
          stages,
          "analyzing_visuals",
          "skipped",
          "No accessible video frames (transcript-only analysis)"
        );
      }
    } else {
      stages = await setStageState(
        jobId,
        stages,
        "analyzing_visuals",
        "completed",
        `Loaded ${visualFrames.length} visual observations`
      );
    }

    checkTimeout();

    // 6. Understanding teaching structure & 7. Organizing educational content
    const teacher = await db.getTeacherProfile(payload.teacherProfileId, ownerId);
    let analysisRecord = await db.getAnalysisByLectureId(lecture.id);

    // Re-analyze if language changed or no cached analysis exists
    if (
      !analysisRecord ||
      analysisRecord.structuredJson.language.toLowerCase() !==
        payload.options.language.toLowerCase()
    ) {
      stages = await setStageState(jobId, stages, "understanding_structure", "running");
      let analyzed: {
        analysis: StructuredLectureAnalysis;
        provider: string;
        model: string;
      };
      try {
        analyzed = await analyzeLectureToStructuredNotes({
          lectureTitle,
          segments,
          rawText,
          visualFrames,
          teacher,
          options: payload.options,
          settings,
        });
      } catch (err) {
        if (err instanceof MissingLLMCredentialsError) {
          throw new StageFailureError(
            "understanding_structure",
            err.code,
            err.message,
            err.recoverySuggestion
          );
        }
        throw new StageFailureError(
          "understanding_structure",
          "AI_ANALYSIS_FAILED",
          err instanceof Error ? err.message : "AI lecture analysis failed.",
          "Check your AI provider key/quota in Settings and retry the job."
        );
      }

      stages = await setStageState(
        jobId,
        stages,
        "understanding_structure",
        "completed",
        `Detected ${analyzed.analysis.detectedSubject} (${analyzed.provider}/${analyzed.model})`
      );

      stages = await setStageState(jobId, stages, "organizing_content", "running");

      // Optional AI image generation for diagrams if enabled
      if (payload.options.includeDiagrams && settings.imageProvider !== "none") {
        for (const topic of analyzed.analysis.topics) {
          for (const block of topic.blocks) {
            if (block.diagram && !block.diagram.generatedImagePath) {
              const img = await generateEducationalIllustration(
                block.diagram.caption || topic.title,
                analyzed.analysis.detectedSubject,
                settings
              );
              if (img) {
                const imgPath = `diagrams/${lecture.id}/${block.id}.png`;
                await storageService.saveBuffer(imgPath, img.buffer, img.mimeType);
                block.diagram.generatedImagePath = imgPath;
              }
            }
          }
        }
      }

      analysisRecord = await db.saveLectureAnalysis({
        lectureId: lecture.id,
        teacherProfileId: teacher?.id || null,
        detectedSubject: analyzed.analysis.detectedSubject,
        teachingSequence: analyzed.analysis.observedTeachingSequence,
        structuredJson: analyzed.analysis,
        modelProvider: analyzed.provider,
        modelName: analyzed.model,
      });

      stages = await setStageState(
        jobId,
        stages,
        "organizing_content",
        "completed",
        `Structured ${analyzed.analysis.topics.length} topic(s)`
      );
    } else {
      stages = await setStageState(
        jobId,
        stages,
        "understanding_structure",
        "completed",
        `Using cached analysis (${analysisRecord.detectedSubject})`
      );
      stages = await setStageState(
        jobId,
        stages,
        "organizing_content",
        "completed",
        `Loaded ${analysisRecord.structuredJson.topics.length} structured topics`
      );
    }

    checkTimeout();

    // 8. Creating handwritten pages & 9. Rendering PDF
    stages = await setStageState(jobId, stages, "creating_pages", "running");

    const doc = await db.createNotesDocument({
      ownerId,
      lectureId: lecture.id,
      lectureAnalysisId: analysisRecord.id,
      teacherProfileId: teacher?.id || null,
      title: analysisRecord.structuredJson.lectureTitle || lectureTitle,
      subject: analysisRecord.detectedSubject,
      language: payload.options.language,
      density: payload.options.density,
      handwritingStyle: payload.options.handwritingStyle,
      options: payload.options,
      pageCount: 0,
      pdfStoragePath: null,
      processingSummary: "",
      status: "processing",
    });

    await db.updateProcessingJob(jobId, { documentId: doc.id });

    const rendered = await composeAndRenderDocument({
      analysis: analysisRecord.structuredJson,
      teacherName: teacher?.name || "Aaditya",
      options: payload.options,
    });

    stages = await setStageState(
      jobId,
      stages,
      "creating_pages",
      "completed",
      `Composed ${rendered.pages.length} notebook page(s)`
    );

    stages = await setStageState(jobId, stages, "rendering_pdf", "running");

    const pageInputs = [];
    for (const p of rendered.pages) {
      const pngRelPath = `documents/${doc.id}/page-${p.pageNumber}.png`;
      await storageService.saveBuffer(pngRelPath, p.pngBuffer, "image/png");
      await db.recordAsset({
        ownerId,
        documentId: doc.id,
        pageId: null,
        assetType: "page_png",
        storagePath: pngRelPath,
        mimeType: "image/png",
        byteSize: p.pngBuffer.byteLength,
      });
      pageInputs.push({
        documentId: doc.id,
        pageNumber: p.pageNumber,
        sectionLabel: p.sectionLabel,
        htmlContent: p.htmlContent,
        blocks: p.blocks,
        imageStoragePath: pngRelPath,
        widthPx: 794,
        heightPx: 1123,
      });
    }

    await db.replaceDocumentPages(doc.id, pageInputs);

    const pdfRelPath = `documents/${doc.id}/notes.pdf`;
    await storageService.saveBuffer(pdfRelPath, rendered.pdfBuffer, "application/pdf");
    await db.recordAsset({
      ownerId,
      documentId: doc.id,
      pageId: null,
      assetType: "pdf",
      storagePath: pdfRelPath,
      mimeType: "application/pdf",
      byteSize: rendered.pdfBuffer.byteLength,
    });

    const summary = `Generated ${rendered.pages.length} handwritten notebook page(s) in ${payload.options.language} for ${analysisRecord.detectedSubject} using ${analysisRecord.modelProvider}/${analysisRecord.modelName}.`;

    await db.updateNotesDocument(doc.id, ownerId, {
      pageCount: rendered.pages.length,
      pdfStoragePath: pdfRelPath,
      processingSummary: summary,
      status: "completed",
    });

    await db.updateLecture(lecture.id, ownerId, { status: "completed" });

    stages = await setStageState(
      jobId,
      stages,
      "rendering_pdf",
      "completed",
      `PDF ready (${Math.round(rendered.pdfBuffer.byteLength / 1024)} KB)`
    );

    // 10. Completed
    stages = await setStageState(jobId, stages, "completed", "completed", summary);
    await db.updateProcessingJob(jobId, {
      currentStage: "completed",
      stages,
      status: "completed",
      completedAt: new Date().toISOString(),
    });
  } catch (err) {
    const stageErr =
      err instanceof StageFailureError
        ? err
        : new StageFailureError(
            "rendering_pdf",
            "PIPELINE_ERROR",
            err instanceof Error ? err.message : "Unexpected processing failure.",
            "Review error details and retry the job."
          );

    stages = await setStageState(
      jobId,
      stages,
      stageErr.stage,
      "failed",
      stageErr.message
    );
    await db.updateProcessingJob(jobId, {
      currentStage: stageErr.stage,
      stages,
      status: "failed",
      errorCode: stageErr.code,
      errorMessage: stageErr.message,
      recoverySuggestion: stageErr.recoverySuggestion,
      completedAt: new Date().toISOString(),
    });
  }
}

export async function regenerateFullDocumentFromStoredAnalysis(
  documentId: string,
  ownerId: string,
  optionsOverride?: Partial<NotesGenerationOptions>
): Promise<NotesDocumentRecord> {
  const db = getDb();
  const doc = await db.getNotesDocument(documentId, ownerId);
  if (!doc) throw new Error("Document not found");

  const analysis =
    (doc.lectureAnalysisId
      ? await db.getAnalysisById(doc.lectureAnalysisId)
      : null) || (await db.getAnalysisByLectureId(doc.lectureId));

  if (!analysis) {
    throw new Error(
      "Stored structured lecture analysis not found. Please reprocess the lecture."
    );
  }

  const teacher = doc.teacherProfileId
    ? await db.getTeacherProfile(doc.teacherProfileId, ownerId)
    : null;
  const mergedOptions: NotesGenerationOptions = {
    ...doc.options,
    ...optionsOverride,
  };

  const rendered = await composeAndRenderDocument({
    analysis: analysis.structuredJson,
    teacherName: teacher?.name || doc.teacherName || "Aaditya",
    options: mergedOptions,
  });

  const pageInputs = [];
  for (const p of rendered.pages) {
    const pngRelPath = `documents/${doc.id}/page-${p.pageNumber}.png`;
    await storageService.saveBuffer(pngRelPath, p.pngBuffer, "image/png");
    pageInputs.push({
      documentId: doc.id,
      pageNumber: p.pageNumber,
      sectionLabel: p.sectionLabel,
      htmlContent: p.htmlContent,
      blocks: p.blocks,
      imageStoragePath: pngRelPath,
      widthPx: 794,
      heightPx: 1123,
    });
  }

  await db.replaceDocumentPages(doc.id, pageInputs);

  const pdfRelPath = `documents/${doc.id}/notes.pdf`;
  await storageService.saveBuffer(pdfRelPath, rendered.pdfBuffer, "application/pdf");

  const updated = await db.updateNotesDocument(doc.id, ownerId, {
    language: mergedOptions.language,
    density: mergedOptions.density,
    handwritingStyle: mergedOptions.handwritingStyle,
    options: mergedOptions,
    pageCount: rendered.pages.length,
    pdfStoragePath: pdfRelPath,
    processingSummary: `Regenerated ${rendered.pages.length} page(s) from stored lecture analysis.`,
    status: "completed",
  });

  return updated!;
}

export async function regenerateSingleDocumentPage(
  documentId: string,
  ownerId: string,
  pageNumber: number
): Promise<NotesDocumentRecord> {
  const db = getDb();
  const doc = await db.getNotesDocument(documentId, ownerId);
  if (!doc) throw new Error("Document not found");

  const pages = await db.getDocumentPages(doc.id);
  const targetIdx = pages.findIndex((p) => p.pageNumber === pageNumber);
  if (targetIdx === -1) throw new Error(`Page ${pageNumber} not found`);

  const targetPage = pages[targetIdx];
  const bodyHtml = targetPage.blocks
    .map((b) => renderNoteBlockHtml(b, doc.options))
    .join("\n");

  const updatedShell = wrapPageShell({
    lectureTitle: doc.title,
    subject: doc.subject,
    language: doc.language,
    teacherName: doc.teacherName || "Aaditya",
    pageNumber: targetPage.pageNumber,
    totalPages: pages.length,
    sectionLabel: targetPage.sectionLabel,
    bodyHtml: bodyHtml || targetPage.htmlContent,
    handwritingStyle: doc.handwritingStyle,
  });

  const allShells = pages.map((p, i) => (i === targetIdx ? updatedShell : p.htmlContent));
  const { pagePngs, pdfBuffer } = await renderPagesAndPdfFromHtml({
    pageShells: allShells,
    style: doc.handwritingStyle,
    title: doc.title,
  });

  const targetPng = pagePngs[targetIdx];
  const pngRelPath = `documents/${doc.id}/page-${targetPage.pageNumber}.png`;
  await storageService.saveBuffer(pngRelPath, targetPng, "image/png");

  await db.upsertSinglePage(doc.id, {
    documentId: doc.id,
    pageNumber: targetPage.pageNumber,
    sectionLabel: targetPage.sectionLabel,
    htmlContent: updatedShell,
    blocks: targetPage.blocks,
    imageStoragePath: pngRelPath,
    widthPx: 794,
    heightPx: 1123,
  });

  const pdfRelPath = `documents/${doc.id}/notes.pdf`;
  await storageService.saveBuffer(pdfRelPath, pdfBuffer, "application/pdf");

  const updated = await db.updateNotesDocument(doc.id, ownerId, {
    pdfStoragePath: pdfRelPath,
    processingSummary: `Regenerated page ${pageNumber} and refreshed PDF.`,
  });

  return updated!;
}
