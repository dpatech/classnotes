import type { SubjectCategory } from "@/types";

export interface SubjectFormattingRule {
  subject: SubjectCategory;
  preferredBlocks: string[];
  diagramPriority: string;
  guidance: string;
}

const SUBJECT_RULES: Record<string, SubjectFormattingRule> = {
  Mathematics: {
    subject: "Mathematics",
    preferredBlocks: [
      "definition",
      "formula",
      "derivation",
      "solved_example",
      "shortcut_trick",
      "practice_question",
      "diagram_spec",
    ],
    diagramPriority: "coordinate_graph, geometry, or step flowchart",
    guidance:
      "Write every equation and derivation in clean LaTeX ($...$ inline, $$...$$ block). Show step-by-step worked examples, highlight formulas in green, and capture teacher shortcuts/tricks.",
  },
  Reasoning: {
    subject: "Reasoning",
    preferredBlocks: [
      "concept_explanation",
      "shortcut_trick",
      "solved_example",
      "comparison_table",
      "flowchart",
      "practice_question",
    ],
    diagramPriority: "flowchart, logic tree, or structured table",
    guidance:
      "Emphasize question patterns, logical deduction steps, puzzle tables, Venn/tree diagrams, and rapid exam short tricks.",
  },
  Science: {
    subject: "Science",
    preferredBlocks: [
      "definition",
      "concept_explanation",
      "formula",
      "diagram_spec",
      "comparison_table",
      "exam_tip",
    ],
    diagramPriority: "labeled science_diagram or concept_map",
    guidance:
      "Highlight scientific laws, balanced equations/formulas, labeled diagrams, units, and key factual distinctions.",
  },
  History: {
    subject: "History",
    preferredBlocks: [
      "timeline",
      "concept_explanation",
      "comparison_table",
      "teacher_statement",
      "revision_point",
    ],
    diagramPriority: "chronological timeline and comparison_table",
    guidance:
      "Organize chronologically with exact dates, personalities, causes/consequences, comparison tables, and high-yield revision boxes.",
  },
  Geography: {
    subject: "Geography",
    preferredBlocks: [
      "concept_explanation",
      "flowchart",
      "diagram_spec",
      "comparison_table",
      "revision_point",
    ],
    diagramPriority: "spatial concept_map, flowchart, or labeled diagram",
    guidance:
      "Include process flowcharts (monsoons, plate tectonics, river systems), key geographic facts, regions, and structured comparisons.",
  },
  "General Studies": {
    subject: "General Studies",
    preferredBlocks: [
      "heading",
      "definition",
      "comparison_table",
      "exam_tip",
      "revision_point",
    ],
    diagramPriority: "concept_map or comparison_table",
    guidance:
      "Structure topic-wise with crisp factual points, dates/articles/amendments, comparison tables, and exam-oriented revision boxes.",
  },
};

export function getSubjectFormattingGuidance(subject?: string): SubjectFormattingRule {
  if (subject && SUBJECT_RULES[subject]) {
    return SUBJECT_RULES[subject];
  }
  return SUBJECT_RULES["General Studies"];
}

export function buildSubjectInstructionsPrompt(): string {
  return Object.values(SUBJECT_RULES)
    .map(
      (r) =>
        `- ${r.subject}: Prioritize [${r.preferredBlocks.join(", ")}]. Visuals: ${r.diagramPriority}. ${r.guidance}`
    )
    .join("\n");
}
