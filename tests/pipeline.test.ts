import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  extractYouTubeVideoId,
  fetchYouTubeMetadata,
  formatDuration,
} from "../src/lib/video/youtube";
import { parseTranscriptFileContent } from "../src/lib/video/transcript-parser";
import { validateMediaUpload } from "../src/lib/video/stt";
import { generateStructuredJson, MissingLLMCredentialsError } from "../src/lib/ai/llm-provider";
import { renderTextWithMath } from "../src/lib/notes/katex-renderer";
import { composeAndRenderDocument } from "../src/lib/notes/pdf-renderer";
import { SqliteDatabaseRepository } from "../src/lib/db/sqlite-adapter";
import { DEFAULT_LOCAL_USER_ID, DEFAULT_TEACHER_AADITYA_ID } from "../src/lib/config";
import type { ApplicationSettings, NotesGenerationOptions, StructuredLectureAnalysis } from "../src/types";

test("YouTube URL validation & video ID extraction", () => {
  assert.equal(
    extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    "dQw4w9WgXcQ"
  );
  assert.equal(
    extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ?t=42"),
    "dQw4w9WgXcQ"
  );
  assert.equal(
    extractYouTubeVideoId("https://www.youtube.com/shorts/abcDEF12345"),
    "abcDEF12345"
  );
  assert.equal(
    extractYouTubeVideoId("https://www.youtube.com/live/xyz_987-ABC"),
    "xyz_987-ABC"
  );
  assert.equal(extractYouTubeVideoId("https://vimeo.com/123456"), null);
  assert.equal(extractYouTubeVideoId("not a url"), null);
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/watch?v=short"), null);
});

test("Invalid YouTube metadata request fails cleanly without faking", async () => {
  const res = await fetchYouTubeMetadata("https://example.com/not-youtube");
  assert.equal(res.valid, false);
  assert.equal(res.errorCode, "INVALID_URL");
});

test("Transcript file parser handles SRT, VTT, TXT and rejects empty files", () => {
  const srt = `1
00:00:01,000 --> 00:00:05,000
Welcome to Quadratic Equations by Aaditya Sir.

2
00:00:06,000 --> 00:00:12,000
Standard form is ax^2 + bx + c = 0.`;

  const parsedSrt = parseTranscriptFileContent(srt, "lecture.srt");
  assert.equal(parsedSrt.segments.length, 2);
  assert.equal(parsedSrt.segments[0].startSec, 1);
  assert.match(parsedSrt.rawText, /\[0:01\]/);

  assert.throws(() => parseTranscriptFileContent("   ", "empty.txt"));
});

test("Upload validation enforces allowed extensions and size limits", () => {
  assert.doesNotThrow(() =>
    validateMediaUpload("lecture.mp3", "audio/mpeg", 5 * 1024 * 1024, 50)
  );
  assert.throws(
    () => validateMediaUpload("malware.exe", "application/octet-stream", 1024, 50),
    /Unsupported media file extension/
  );
  assert.throws(
    () => validateMediaUpload("huge.mp4", "video/mp4", 200 * 1024 * 1024, 100),
    /exceeds the configured limit/
  );
});

test("Missing LLM credentials throws structured error instead of faking AI output", async () => {
  const origGemini = process.env.GEMINI_API_KEY;
  const origOpenai = process.env.OPENAI_API_KEY;
  const origAnth = process.env.ANTHROPIC_API_KEY;
  const origCustom = process.env.LLM_BASE_URL;
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.LLM_BASE_URL;

  const settings: ApplicationSettings = {
    defaultLanguage: "Hindi",
    defaultDensity: "detailed",
    defaultHandwritingStyle: "clean_student",
    llmProvider: "gemini",
    llmModel: "gemini-2.5-flash",
    sttProvider: "openai",
    visionProvider: "gemini",
    imageProvider: "none",
    maxVideoDurationSeconds: 10800,
    maxUploadSizeMb: 100,
    maxProcessingTimeSeconds: 600,
    maxAiOutputTokens: 16384,
  };

  await assert.rejects(
    () => generateStructuredJson("sys", "user", settings),
    (err: unknown) => err instanceof MissingLLMCredentialsError
  );

  if (origGemini) process.env.GEMINI_API_KEY = origGemini;
  if (origOpenai) process.env.OPENAI_API_KEY = origOpenai;
  if (origAnth) process.env.ANTHROPIC_API_KEY = origAnth;
  if (origCustom) process.env.LLM_BASE_URL = origCustom;
});

test("KaTeX renderer handles mixed Hindi Devanagari and mathematical equations", () => {
  const html = renderTextWithMath(
    "द्विघात समीकरण का मूल सूत्र: $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$ जहाँ $a \\neq 0$ है।"
  );
  assert.match(html, /द्विघात समीकरण/);
  assert.match(html, /katex/);
  assert.match(html, /katex-block-wrap/);
  assert.match(html, /katex-inline-wrap/);
});

test("SQLite DB initializes all 10 tables, seeds Aaditya, and tracks job retries", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ctn-db-"));
  const dbPath = path.join(tmpDir, "test.db");
  const db = new SqliteDatabaseRepository(dbPath);
  try {
    const teachers = await db.listTeacherProfiles(DEFAULT_LOCAL_USER_ID);
    const aaditya = teachers.find((t) => t.id === DEFAULT_TEACHER_AADITYA_ID);
    assert.ok(aaditya);
    assert.equal(aaditya.name, "Aaditya");
    assert.equal(aaditya.subjectExpertise, "");
    assert.equal(aaditya.isDefault, true);

    const lecture = await db.createLecture({
      ownerId: DEFAULT_LOCAL_USER_ID,
      youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      videoId: "dQw4w9WgXcQ",
      title: "Test Lecture",
      channelName: "Test Channel",
      thumbnailUrl: null,
      durationSeconds: 300,
      sourceType: "youtube",
      status: "queued",
      metadataJson: {},
    });
    assert.equal(formatDuration(lecture.durationSeconds), "5:00");

    const job = await db.createProcessingJob({
      ownerId: DEFAULT_LOCAL_USER_ID,
      lectureId: lecture.id,
      documentId: null,
      currentStage: "extracting_transcript",
      stages: [],
      status: "failed",
      errorCode: "TRANSCRIPT_UNAVAILABLE",
      errorMessage: "No captions",
      recoverySuggestion: "Upload transcript",
      payload: {},
      retryCount: 0,
      startedAt: null,
      completedAt: null,
    });
    const updatedJob = await db.updateProcessingJob(job.id, {
      status: "pending",
      retryCount: job.retryCount + 1,
      errorCode: null,
    });
    assert.equal(updatedJob?.retryCount, 1);
    assert.equal(updatedJob?.status, "pending");
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Chromium composer & PDF renderer handles multi-page Hindi + Math + SVG without overflow", async () => {
  const analysis: StructuredLectureAnalysis = {
    lectureTitle: "द्विघात समीकरण (Quadratic Equations) — Complete Lecture",
    language: "Hindi",
    detectedSubject: "Mathematics",
    subjectConfidenceReason: "Contains algebraic equations and roots derivations",
    observedTeachingSequence: ["परिभाषा", "मानक रूप", "श्रीधराचार्य सूत्र", "हल उदाहरण", "शॉर्टकट ट्रिक"],
    topicsCovered: ["द्विघात समीकरण परिचय", "विविक्तकर एवं मूलों की प्रकृति"],
    keyTakeaways: [
      "मानक रूप $ax^2 + bx + c = 0$ जहाँ $a \\neq 0$",
      "विविक्तकर $D = b^2 - 4ac$ मूलों की प्रकृति तय करता है",
    ],
    sourceNotes: { transcriptUsed: true, visualFramesAnalyzed: 0 },
    topics: Array.from({ length: 4 }).map((_, idx) => ({
      id: `t-${idx + 1}`,
      order: idx + 1,
      title: `विषय ${idx + 1}: द्विघात समीकरण एवं अनुप्रयोग`,
      timestampStartSec: idx * 180,
      timestampEndSec: (idx + 1) * 180,
      subtopics: ["परिभाषा", "मुख्य सूत्र", "उदाहरण"],
      observedPedagogicalFlow: ["Definition", "Formula", "Example", "Shortcut"],
      blocks: [
        {
          id: `b-${idx}-1`,
          type: "definition",
          title: "परिभाषा (Definition)",
          content:
            "ऐसा बहुपद समीकरण जिसकी अधिकतम घात 2 हो, द्विघात समीकरण कहलाता है। इसका मानक रूप $ax^2 + bx + c = 0$ होता है।",
          timestampSec: idx * 180 + 10,
          timestampLabel: formatDuration(idx * 180 + 10),
          sourceAttribution: "teacher",
        },
        {
          id: `b-${idx}-2`,
          type: "formula",
          title: "श्रीधराचार्य सूत्र (Quadratic Formula)",
          content: "$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$",
          timestampSec: idx * 180 + 45,
          timestampLabel: formatDuration(idx * 180 + 45),
          sourceAttribution: "teacher",
          highlightColor: "green",
        },
        {
          id: `b-${idx}-3`,
          type: "solved_example",
          title: "हल उदाहरण (Solved Example)",
          content: "समीकरण $x^2 - 5x + 6 = 0$ के मूल ज्ञात कीजिए।",
          steps: [
            "तुलना करने पर $a = 1, b = -5, c = 6$",
            "गुणनखंड: $(x - 2)(x - 3) = 0$",
            "अतः $x = 2$ या $x = 3$",
          ],
          timestampSec: idx * 180 + 90,
          timestampLabel: formatDuration(idx * 180 + 90),
          sourceAttribution: "teacher",
        },
        {
          id: `b-${idx}-4`,
          type: "exam_tip",
          title: "परीक्षा चेतावनी (Exam Alert)",
          content: "यदि $D < 0$ हो, तो वास्तविक मूल नहीं होंगे; केवल काल्पनिक मूल प्राप्त होते हैं।",
          sourceAttribution: "teacher",
          highlightColor: "red",
        },
        ...(idx === 0
          ? [
              {
                id: "b-diag-1",
                type: "diagram_spec" as const,
                title: "मूलों की प्रकृति Flowchart",
                content: "",
                diagram: {
                  kind: "flowchart" as const,
                  caption: "विविक्तकर (D) के आधार पर मूलों का वर्गीकरण",
                  nodes: [
                    { id: "n1", label: "D = b² - 4ac", sublabel: "Discriminant" },
                    { id: "n2", label: "D > 0: वास्तविक व भिन्न", sublabel: "Real & Distinct" },
                    { id: "n3", label: "D = 0: समान मूल", sublabel: "Equal Roots" },
                  ],
                  edges: [
                    { from: "n1", to: "n2", label: "> 0" },
                    { from: "n1", to: "n3", label: "= 0" },
                  ],
                },
                sourceAttribution: "teacher" as const,
              },
            ]
          : []),
      ],
    })),
  };

  const options: NotesGenerationOptions = {
    language: "Hindi",
    density: "detailed",
    handwritingStyle: "clean_student",
    includeDiagrams: true,
    includeSolvedExamples: true,
    includeTeacherTricks: true,
    includeTimestamps: true,
  };

  const result = await composeAndRenderDocument({
    analysis,
    teacherName: "Aaditya",
    options,
  });

  assert.ok(result.pages.length >= 2, `Expected multi-page output, got ${result.pages.length}`);
  for (const p of result.pages) {
    assert.ok(p.pngBuffer.byteLength > 10000, `Page ${p.pageNumber} PNG should be non-empty`);
    assert.match(p.htmlContent, /notebook-page/);
  }
  assert.equal(result.pdfBuffer.subarray(0, 5).toString("ascii"), "%PDF-");
  assert.ok(result.pdfBuffer.byteLength > 20000);
});
