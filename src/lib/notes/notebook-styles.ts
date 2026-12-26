import type { HandwritingStyle } from "@/types";
import { getInlineKatexCss } from "./katex-renderer";

export function getNotebookDocumentCss(style: HandwritingStyle): string {
  const katexCss = getInlineKatexCss();

  const palette =
    style === "premium_notebook"
      ? {
          paperBg: "#fdfbf4",
          ruleColor: "rgba(59, 130, 246, 0.14)",
          marginLine: "rgba(220, 38, 38, 0.34)",
          inkColor: "#172554",
          headingColor: "#1d4ed8",
          fontScale: "14.5px",
        }
      : style === "exam_revision"
      ? {
          paperBg: "#ffffff",
          ruleColor: "rgba(148, 163, 184, 0.16)",
          marginLine: "rgba(185, 28, 28, 0.38)",
          inkColor: "#0f172a",
          headingColor: "#1e40af",
          fontScale: "13.5px",
        }
      : {
          paperBg: "#fcfcfd",
          ruleColor: "rgba(59, 130, 246, 0.11)",
          marginLine: "rgba(239, 68, 68, 0.30)",
          inkColor: "#1e293b",
          headingColor: "#1d4ed8",
          fontScale: "14px",
        };

  return `
    @import url('https://fonts.googleapis.com/css2?family=Kalam:wght@300;400;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Patrick+Hand&display=swap');

    ${katexCss}

    * {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .notebook-page {
      position: relative;
      width: 794px;
      height: 1123px;
      overflow: hidden;
      background-color: ${palette.paperBg};
      background-image:
        linear-gradient(to right, transparent 62px, ${palette.marginLine} 62px, ${palette.marginLine} 63.5px, transparent 63.5px),
        repeating-linear-gradient(
          to bottom,
          transparent 0px,
          transparent 27px,
          ${palette.ruleColor} 27px,
          ${palette.ruleColor} 28px
        );
      background-position: 0 72px;
      color: ${palette.inkColor};
      font-family: 'Kalam', 'Patrick Hand', 'Noto Sans Devanagari', 'Nirmala UI', 'Mangal', sans-serif;
      font-size: ${palette.fontScale};
      line-height: 1.56;
      padding: 24px 36px 26px 80px;
      display: flex;
      flex-direction: column;
      page-break-after: always;
      break-after: page;
    }

    .notebook-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 1.8px solid #1d4ed8;
      padding-bottom: 6px;
      margin-bottom: 12px;
      min-height: 44px;
    }

    .page-header-title {
      font-size: 13px;
      font-weight: 700;
      color: ${palette.headingColor};
      max-width: 470px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .page-header-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11px;
      color: #475569;
    }

    .section-pill {
      display: inline-block;
      padding: 1px 8px;
      border-radius: 999px;
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      color: #1e40af;
      font-size: 10.5px;
      font-weight: 700;
    }

    .page-body {
      flex: 1;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      gap: 9px;
    }

    .page-footer {
      border-top: 1px dashed #cbd5e1;
      padding-top: 6px;
      margin-top: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      color: #64748b;
    }

    .topic-heading {
      margin: 4px 0 2px 0;
      padding: 4px 10px;
      border-left: 4px solid #1d4ed8;
      background: rgba(239, 246, 255, 0.72);
      border-radius: 0 6px 6px 0;
      color: #1d4ed8;
      font-size: 16.5px;
      font-weight: 700;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
    }

    .topic-subtopics {
      font-size: 11.5px;
      color: #475569;
      margin: -2px 0 2px 10px;
    }

    .note-block {
      position: relative;
      padding: 5px 8px;
      border-radius: 6px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .note-block-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 2px;
    }

    .block-label {
      font-size: 12.5px;
      font-weight: 700;
      color: #1d4ed8;
    }

    .block-badges {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }

    .ts-badge {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      padding: 0 5px;
      border-radius: 4px;
      background: #f1f5f9;
      color: #475569;
      border: 1px solid #cbd5e1;
    }

    .attr-badge {
      font-size: 9.5px;
      padding: 0 5px;
      border-radius: 4px;
      font-weight: 600;
    }

    .attr-teacher {
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
    }

    .attr-ai {
      background: #f8fafc;
      color: #64748b;
      border: 1px solid #cbd5e1;
    }

    /* Color highlights required by spec */
    .block-formula {
      background: rgba(240, 253, 244, 0.9);
      border: 1.4px solid #16a34a;
      border-left: 4px solid #15803d;
      padding: 7px 10px;
    }
    .block-formula .block-label {
      color: #15803d;
    }

    .block-warning {
      background: rgba(254, 242, 242, 0.9);
      border: 1.3px solid #ef4444;
      border-left: 4px solid #b91c1c;
      padding: 7px 10px;
    }
    .block-warning .block-label {
      color: #b91c1c;
    }

    .block-example {
      background: rgba(248, 250, 252, 0.92);
      border: 1.2px solid #94a3b8;
      border-left: 4px solid #1d4ed8;
      padding: 7px 10px;
    }

    .block-trick {
      background: rgba(254, 249, 195, 0.45);
      border: 1.3px dashed #ca8a04;
      border-left: 4px solid #b45309;
      padding: 7px 10px;
    }
    .block-trick .block-label {
      color: #92400e;
    }

    .block-content {
      margin: 0;
      word-break: break-word;
    }

    .steps-list {
      margin: 4px 0 0 0;
      padding-left: 20px;
    }

    .steps-list li {
      margin-bottom: 2px;
    }

    .notes-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 4px;
      font-size: 12.5px;
      background: rgba(255, 255, 255, 0.9);
    }

    .notes-table th {
      background: #eff6ff;
      color: #1e3a8a;
      border: 1px solid #93c5fd;
      padding: 4px 7px;
      text-align: left;
      font-weight: 700;
    }

    .notes-table td {
      border: 1px solid #cbd5e1;
      padding: 4px 7px;
      vertical-align: top;
    }

    .diagram-card {
      background: rgba(255, 255, 255, 0.95);
      border: 1.2px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px;
      text-align: center;
    }

    .diagram-caption {
      font-size: 11.5px;
      font-weight: 700;
      color: #1d4ed8;
      margin-top: 4px;
    }

    .katex-block-wrap {
      margin: 4px 0;
      overflow-x: hidden;
      text-align: center;
    }

    .katex {
      font-size: 1.04em;
    }
  `;
}
