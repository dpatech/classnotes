import type {
  HandwritingStyle,
  NoteBlock,
  NotesGenerationOptions,
  StructuredLectureAnalysis,
  StructuredTopic,
} from "@/types";
import { escapeHtml, renderTextWithMath } from "./katex-renderer";
import { renderDiagramSvg } from "./svg-diagrams";
import { getNotebookDocumentCss } from "./notebook-styles";
import { formatDuration } from "@/lib/video/youtube";

export interface ComposedPage {
  pageNumber: number;
  sectionLabel: string;
  blocks: NoteBlock[];
  bodyHtml: string;
  fullPageHtml: string;
}

function getBlockCssClass(block: NoteBlock): string {
  if (block.type === "formula" || block.type === "derivation" || block.highlightColor === "green") {
    return "note-block block-formula";
  }
  if (block.type === "exam_tip" || block.type === "revision_point" || block.highlightColor === "red") {
    return "note-block block-warning";
  }
  if (block.type === "solved_example" || block.type === "practice_question") {
    return "note-block block-example";
  }
  if (block.type === "shortcut_trick") {
    return "note-block block-trick";
  }
  return "note-block";
}

function getDefaultBlockTitle(block: NoteBlock): string {
  switch (block.type) {
    case "definition":
      return "Definition";
    case "formula":
      return "Key Formula";
    case "derivation":
      return "Derivation";
    case "solved_example":
      return "Solved Example";
    case "practice_question":
      return "Practice Question";
    case "shortcut_trick":
      return "Shortcut / Trick";
    case "comparison_table":
      return "Comparison Table";
    case "diagram_spec":
    case "flowchart":
      return "Visual Diagram";
    case "timeline":
      return "Chronological Timeline";
    case "teacher_statement":
      return "Teacher's Key Point";
    case "exam_tip":
      return "Exam Alert / Important";
    case "revision_point":
      return "Quick Revision";
    default:
      return "";
  }
}

export function renderNoteBlockHtml(
  block: NoteBlock,
  options: NotesGenerationOptions
): string {
  const cls = getBlockCssClass(block);
  const label = block.title || getDefaultBlockTitle(block);
  const tsBadge =
    options.includeTimestamps && block.timestampLabel
      ? `<span class="ts-badge">[${escapeHtml(block.timestampLabel)}]</span>`
      : "";
  const attrBadge =
    block.sourceAttribution === "ai_clarification"
      ? `<span class="attr-badge attr-ai">AI Note</span>`
      : `<span class="attr-badge attr-teacher">Teacher</span>`;

  const headerHtml =
    label || tsBadge
      ? `<div class="note-block-header">
          <span class="block-label">${escapeHtml(label)}</span>
          <div class="block-badges">${tsBadge}${attrBadge}</div>
        </div>`
      : "";

  const contentHtml = block.content
    ? `<div class="block-content">${renderTextWithMath(block.content)}</div>`
    : "";

  const stepsHtml =
    block.steps && block.steps.length > 0
      ? `<ol class="steps-list">${block.steps
          .map((s) => `<li>${renderTextWithMath(s)}</li>`)
          .join("")}</ol>`
      : "";

  const tableHtml =
    block.tableHeaders && block.tableHeaders.length > 0 && block.tableRows
      ? `<table class="notes-table">
          <thead><tr>${block.tableHeaders
            .map((h) => `<th>${renderTextWithMath(h)}</th>`)
            .join("")}</tr></thead>
          <tbody>${block.tableRows
            .map(
              (row) =>
                `<tr>${row.map((cell) => `<td>${renderTextWithMath(cell)}</td>`).join("")}</tr>`
            )
            .join("")}</tbody>
        </table>`
      : "";

  const diagramHtml =
    options.includeDiagrams && block.diagram
      ? `<div class="diagram-card">
          ${renderDiagramSvg(block.diagram)}
          ${
            block.diagram.caption
              ? `<div class="diagram-caption">${escapeHtml(block.diagram.caption)}</div>`
              : ""
          }
        </div>`
      : "";

  return `<div class="${cls}">${headerHtml}${contentHtml}${stepsHtml}${tableHtml}${diagramHtml}</div>`;
}

export function renderTopicHeaderHtml(
  topic: StructuredTopic,
  options: NotesGenerationOptions
): string {
  const tsRange =
    options.includeTimestamps && typeof topic.timestampStartSec === "number"
      ? `<span class="ts-badge">${formatDuration(topic.timestampStartSec)}${
          typeof topic.timestampEndSec === "number"
            ? ` - ${formatDuration(topic.timestampEndSec)}`
            : ""
        }</span>`
      : "";
  const subtopicsHtml =
    topic.subtopics.length > 0
      ? `<div class="topic-subtopics">${topic.subtopics
          .map((s) => escapeHtml(s))
          .join(" • ")}</div>`
      : "";

  return `<div class="topic-header-group">
    <div class="topic-heading">
      <span>${topic.order}. ${escapeHtml(topic.title)}</span>
      ${tsRange}
    </div>
    ${subtopicsHtml}
  </div>`;
}

export function wrapPageShell(params: {
  lectureTitle: string;
  subject: string;
  language: string;
  teacherName: string;
  pageNumber: number;
  totalPages: number;
  sectionLabel: string;
  bodyHtml: string;
  handwritingStyle: HandwritingStyle;
}): string {
  return `<div class="notebook-page" data-page="${params.pageNumber}">
    <div class="page-header">
      <div class="page-header-title">${escapeHtml(params.lectureTitle)}</div>
      <div class="page-header-meta">
        <span class="section-pill">${escapeHtml(params.sectionLabel || params.subject)}</span>
        <span>${escapeHtml(params.language)}</span>
      </div>
    </div>
    <div class="page-body">${params.bodyHtml}</div>
    <div class="page-footer">
      <span>ClassToNotes AI • Teacher: ${escapeHtml(params.teacherName)} • ${escapeHtml(
    params.subject
  )}</span>
      <span>Page ${params.pageNumber} of ${params.totalPages}</span>
    </div>
  </div>`;
}

export function buildStandaloneDocumentHtml(
  pagesHtml: string[],
  style: HandwritingStyle,
  title: string
): string {
  const css = getNotebookDocumentCss(style);
  return `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>${css}</style>
</head>
<body>
  ${pagesHtml.join("\n")}
</body>
</html>`;
}

export interface AtomicRenderUnit {
  sectionLabel: string;
  html: string;
  blocks: NoteBlock[];
}

export function buildAtomicRenderUnits(
  analysis: StructuredLectureAnalysis,
  options: NotesGenerationOptions
): AtomicRenderUnit[] {
  const units: AtomicRenderUnit[] = [];

  if (analysis.observedTeachingSequence.length > 0) {
    const seqBlock: NoteBlock = {
      id: "teaching-flow-overview",
      type: "concept_explanation",
      title: "Lecture Flow & Key Overview",
      content: `Observed Teaching Sequence: ${analysis.observedTeachingSequence.join(" → ")}`,
      steps: analysis.keyTakeaways.slice(0, 4),
      sourceAttribution: "teacher",
      highlightColor: "blue",
    };
    units.push({
      sectionLabel: "Overview",
      html: renderNoteBlockHtml(seqBlock, options),
      blocks: [seqBlock],
    });
  }

  for (const topic of analysis.topics) {
    const topicHeaderHtml = renderTopicHeaderHtml(topic, options);
    const topicBlocks = topic.blocks || [];

    if (topicBlocks.length === 0) {
      units.push({
        sectionLabel: topic.title,
        html: topicHeaderHtml,
        blocks: [],
      });
      continue;
    }

    // Keep topic heading paired with its first block so headings are never orphaned at page bottom!
    units.push({
      sectionLabel: topic.title,
      html: `${topicHeaderHtml}${renderNoteBlockHtml(topicBlocks[0], options)}`,
      blocks: [topicBlocks[0]],
    });

    for (let i = 1; i < topicBlocks.length; i++) {
      units.push({
        sectionLabel: topic.title,
        html: renderNoteBlockHtml(topicBlocks[i], options),
        blocks: [topicBlocks[i]],
      });
    }
  }

  return units;
}
