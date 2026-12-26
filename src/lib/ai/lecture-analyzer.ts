import crypto from "node:crypto";
import type {
  ApplicationSettings,
  NoteBlock,
  NotesGenerationOptions,
  StructuredLectureAnalysis,
  StructuredTopic,
  TeacherProfile,
  TranscriptSegment,
  VisualFrameObservation,
} from "@/types";
import { formatDuration } from "@/lib/video/youtube";
import { generateStructuredJson } from "./llm-provider";
import { buildSubjectInstructionsPrompt } from "./subject-formatter";
import { buildTeachingStylePromptSection } from "./teaching-style";

function chunkSegments(
  segments: TranscriptSegment[],
  maxCharsPerChunk = 18000
): TranscriptSegment[][] {
  if (segments.length === 0) return [];
  const chunks: TranscriptSegment[][] = [];
  let current: TranscriptSegment[] = [];
  let currentLen = 0;

  for (const seg of segments) {
    const line = `[${formatDuration(seg.startSec) || "0:00"}] ${seg.text}\n`;
    if (currentLen + line.length > maxCharsPerChunk && current.length > 0) {
      chunks.push(current);
      current = [];
      currentLen = 0;
    }
    current.push(seg);
    currentLen += line.length;
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

function getLanguageDirective(language: string): string {
  const norm = language.trim().toLowerCase();
  if (norm === "hindi") {
    return `OUTPUT LANGUAGE: Hindi (Devanagari script — शुद्ध एवं स्पष्ट देवनागरी हिंदी).
- Write headings, explanations, definitions, examples, and exam tips in natural, clean Hindi (Devanagari).
- Preserve standard technical terms, formulas, symbols, and proper nouns accurately (e.g., "Photosynthesis (प्रकाश संश्लेषण)", "$E = mc^2$", "Newton's Second Law").
- Ensure every Hindi word uses proper Unicode Devanagari characters.`;
  }
  if (norm === "hinglish") {
    return `OUTPUT LANGUAGE: Hinglish (natural Roman Hindi + English educational mix as commonly written in Indian classroom notes).
- Write clear, readable Hinglish explanations while keeping technical terms and mathematical notation accurate.`;
  }
  if (norm === "english") {
    return `OUTPUT LANGUAGE: English.
- Write clear, concise, scholarly English study notes preserving all subject terminology and mathematical notation.`;
  }
  return `OUTPUT LANGUAGE: ${language}.
- Write all explanations, headings, and study notes in ${language} while preserving technical terms and mathematical notation accurately.`;
}

function getDensityDirective(density: NotesGenerationOptions["density"]): string {
  if (density === "concise") {
    return "NOTES DENSITY: Concise — focus on core definitions, key formulas, essential steps, and high-yield exam takeaways without verbosity.";
  }
  if (density === "comprehensive") {
    return "NOTES DENSITY: Comprehensive — capture every concept, nuance, step-by-step derivation, solved example, edge case, and revision point taught in the lecture.";
  }
  return "NOTES DENSITY: Detailed — thorough, well-structured student notes covering all concepts, explanations, formulas, and examples clearly.";
}

function normalizeAnalysis(
  raw: Partial<StructuredLectureAnalysis>,
  lectureTitle: string,
  options: NotesGenerationOptions,
  visualCount: number
): StructuredLectureAnalysis {
  const topics: StructuredTopic[] = (raw.topics || []).map((t, idx) => {
    const blocks: NoteBlock[] = (t.blocks || [])
      .filter((b) => {
        if (!options.includeDiagrams && (b.type === "diagram_spec" || b.type === "flowchart" || b.type === "timeline")) {
          return false;
        }
        if (!options.includeSolvedExamples && b.type === "solved_example") {
          return false;
        }
        if (!options.includeTeacherTricks && b.type === "shortcut_trick") {
          return false;
        }
        return true;
      })
      .map((b) => ({
        id: b.id || crypto.randomUUID(),
        type: b.type || "concept_explanation",
        title: b.title,
        content: b.content || "",
        steps: Array.isArray(b.steps) ? b.steps : undefined,
        tableHeaders: Array.isArray(b.tableHeaders) ? b.tableHeaders : undefined,
        tableRows: Array.isArray(b.tableRows) ? b.tableRows : undefined,
        diagram: b.diagram,
        timestampSec: b.timestampSec ?? null,
        timestampLabel:
          options.includeTimestamps && (b.timestampLabel || b.timestampSec !== undefined)
            ? b.timestampLabel ||
              (typeof b.timestampSec === "number" ? formatDuration(b.timestampSec) : null)
            : null,
        sourceAttribution:
          b.sourceAttribution === "ai_clarification" ? "ai_clarification" : "teacher",
        highlightColor: b.highlightColor || "none",
      }));

    return {
      id: t.id || `topic-${idx + 1}`,
      order: t.order ?? idx + 1,
      title: t.title || `Topic ${idx + 1}`,
      timestampStartSec: options.includeTimestamps ? t.timestampStartSec ?? null : null,
      timestampEndSec: options.includeTimestamps ? t.timestampEndSec ?? null : null,
      subtopics: Array.isArray(t.subtopics) ? t.subtopics : [],
      observedPedagogicalFlow: Array.isArray(t.observedPedagogicalFlow)
        ? t.observedPedagogicalFlow
        : [],
      blocks,
    };
  });

  return {
    lectureTitle: raw.lectureTitle || lectureTitle,
    language: options.language,
    detectedSubject: raw.detectedSubject || "General Studies",
    subjectConfidenceReason: raw.subjectConfidenceReason || "",
    observedTeachingSequence: Array.isArray(raw.observedTeachingSequence)
      ? raw.observedTeachingSequence
      : [],
    topicsCovered:
      Array.isArray(raw.topicsCovered) && raw.topicsCovered.length > 0
        ? raw.topicsCovered
        : topics.map((t) => t.title),
    keyTakeaways: Array.isArray(raw.keyTakeaways) ? raw.keyTakeaways : [],
    topics,
    sourceNotes: {
      transcriptUsed: true,
      visualFramesAnalyzed: visualCount,
      limitations: raw.sourceNotes?.limitations,
    },
  };
}

export async function analyzeLectureToStructuredNotes(params: {
  lectureTitle: string;
  segments: TranscriptSegment[];
  rawText: string;
  visualFrames: VisualFrameObservation[];
  teacher: TeacherProfile | null;
  options: NotesGenerationOptions;
  settings: ApplicationSettings;
}): Promise<{
  analysis: StructuredLectureAnalysis;
  provider: string;
  model: string;
}> {
  const {
    lectureTitle,
    segments,
    rawText,
    visualFrames,
    teacher,
    options,
    settings,
  } = params;

  const chunks =
    segments.length > 0
      ? chunkSegments(segments)
      : [
          [
            {
              startSec: 0,
              endSec: 60,
              text: rawText.slice(0, 18000),
            },
          ],
        ];

  const visualContext =
    visualFrames.length > 0
      ? `\nVISUAL BOARD / SLIDE OBSERVATIONS:\n${visualFrames
          .map(
            (v) =>
              `[${formatDuration(v.timestampSec) || "0:00"}] ${v.summary}${
                v.boardText ? ` | Board text: ${v.boardText}` : ""
              }`
          )
          .join("\n")}`
      : "\nVISUAL FRAMES: None available (rely strictly on the lecture transcript).";

  const systemPrompt = `You are ClassToNotes AI, an expert educational note-taker and curriculum architect.
Your job is to attend a lecture, deeply understand what the teacher taught and HOW they taught it, and produce a faithful, structured JSON representation of the lecture for clean handwritten student notes.

STRICT ACCURACY & PEDAGOGY RULES:
1. Preserve the exact teaching sequence of the lecture. Never produce a generic summary.
2. Never invent facts, formulas, dates, examples, or statements and attribute them to the teacher.
3. Separate teacher-taught content ("sourceAttribution": "teacher") from any brief supplemental explanation ("sourceAttribution": "ai_clarification").
4. Use LaTeX math notation ($...$ inline, $$...$$ display) for all formulas, fractions, powers, roots, integrals, and chemical equations.
5. ${getLanguageDirective(options.language)}
6. ${getDensityDirective(options.density)}
7. ${buildTeachingStylePromptSection(teacher)}

SUBJECT-AWARE GUIDELINES:
${buildSubjectInstructionsPrompt()}

OPTIONAL INCLUSIONS:
- Include diagrams/flowcharts/timelines: ${options.includeDiagrams ? "YES" : "NO"}
- Include solved examples: ${options.includeSolvedExamples ? "YES" : "NO"}
- Include teacher shortcuts/tricks: ${options.includeTeacherTricks ? "YES" : "NO"}
- Include timestamps: ${options.includeTimestamps ? "YES" : "NO"}

REQUIRED JSON SCHEMA:
{
  "lectureTitle": "string",
  "detectedSubject": "Mathematics | Reasoning | Science | History | Geography | General Studies | string",
  "subjectConfidenceReason": "string",
  "observedTeachingSequence": ["Step 1...", "Step 2..."],
  "topicsCovered": ["Topic 1", "Topic 2"],
  "keyTakeaways": ["Takeaway 1", "Takeaway 2"],
  "topics": [
    {
      "id": "topic-1",
      "order": 1,
      "title": "Topic title",
      "timestampStartSec": 0,
      "timestampEndSec": 120,
      "subtopics": ["Subtopic A"],
      "observedPedagogicalFlow": ["Definition", "Explanation", "Example"],
      "blocks": [
        {
          "id": "b1",
          "type": "definition | concept_explanation | formula | derivation | solved_example | practice_question | shortcut_trick | comparison_table | diagram_spec | timeline | flowchart | teacher_statement | exam_tip | revision_point",
          "title": "Optional block heading",
          "content": "Main text with optional $LaTeX$ math",
          "steps": ["Optional step 1", "Step 2"],
          "tableHeaders": ["Col 1", "Col 2"],
          "tableRows": [["Row1Col1", "Row1Col2"]],
          "diagram": {
            "kind": "flowchart | timeline | concept_map | geometry | science_diagram | coordinate_graph",
            "caption": "Diagram caption",
            "nodes": [{"id": "n1", "label": "Node 1", "sublabel": "detail"}],
            "edges": [{"from": "n1", "to": "n2", "label": "leads to"}],
            "timelineItems": [{"dateOrStep": "1947", "event": "Event", "detail": "..."}],
            "mathPoints": [{"label": "A", "x": 1, "y": 2}]
          },
          "timestampSec": 45,
          "timestampLabel": "0:45",
          "sourceAttribution": "teacher | ai_clarification",
          "highlightColor": "none | blue | red | green"
        }
      ]
    }
  ]
}`;

  const mergedTopics: StructuredTopic[] = [];
  let baseMeta: Partial<StructuredLectureAnalysis> = {};
  let usedProvider = "";
  let usedModel = "";

  for (let i = 0; i < chunks.length; i++) {
    const chunkText = chunks[i]
      .map((s) => `[${formatDuration(s.startSec) || "0:00"}] ${s.text}`)
      .join("\n");

    const userPrompt = `LECTURE TITLE: ${lectureTitle}
PART ${i + 1} OF ${chunks.length}
${i === 0 ? visualContext : ""}

LECTURE TRANSCRIPT SEGMENT:
${chunkText}

Analyze this lecture segment thoroughly and return the structured JSON following the exact schema.`;

    const res = await generateStructuredJson<Partial<StructuredLectureAnalysis>>(
      systemPrompt,
      userPrompt,
      settings
    );
    usedProvider = res.provider;
    usedModel = res.model;

    if (i === 0) {
      baseMeta = res.data;
    } else {
      if (Array.isArray(res.data.topicsCovered)) {
        baseMeta.topicsCovered = [
          ...(baseMeta.topicsCovered || []),
          ...res.data.topicsCovered,
        ];
      }
      if (Array.isArray(res.data.keyTakeaways)) {
        baseMeta.keyTakeaways = [
          ...(baseMeta.keyTakeaways || []),
          ...res.data.keyTakeaways,
        ];
      }
    }

    if (Array.isArray(res.data.topics)) {
      for (const topic of res.data.topics) {
        mergedTopics.push({
          ...topic,
          order: mergedTopics.length + 1,
        });
      }
    }
  }

  const analysis = normalizeAnalysis(
    {
      ...baseMeta,
      topics: mergedTopics,
    },
    lectureTitle,
    options,
    visualFrames.length
  );

  return {
    analysis,
    provider: usedProvider,
    model: usedModel,
  };
}
