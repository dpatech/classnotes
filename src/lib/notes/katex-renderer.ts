import fs from "node:fs";
import path from "node:path";
import katex from "katex";

let cachedKatexCss: string | null = null;

export function getInlineKatexCss(): string {
  if (cachedKatexCss !== null) return cachedKatexCss;
  try {
    const katexDist = path.join(process.cwd(), "node_modules", "katex", "dist");
    let css = fs.readFileSync(
      /*turbopackIgnore: true*/ path.join(katexDist, "katex.min.css"),
      "utf8"
    );
    const fontsDir = path.join(katexDist, "fonts");
    // Embed woff2 fonts as base64 data URIs so offline Chromium PDF rendering has 100% math glyphs
    css = css.replace(/url\(fonts\/([^)]+\.woff2)\)/g, (_, fileName: string) => {
      const fontPath = path.join(fontsDir, fileName);
      if (fs.existsSync(/*turbopackIgnore: true*/ fontPath)) {
        const b64 = fs.readFileSync(/*turbopackIgnore: true*/ fontPath).toString("base64");
        return `url(data:font/woff2;base64,${b64})`;
      }
      return `url(fonts/${fileName})`;
    });
    cachedKatexCss = css;
    return css;
  } catch {
    cachedKatexCss = "";
    return "";
  }
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderLatexSegment(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      output: "html",
    });
  } catch {
    return `<code>${escapeHtml(tex)}</code>`;
  }
}

/**
 * Renders mixed prose (English/Hindi/Hinglish) containing $$...$$ display math
 * and $...$ inline math into safe HTML with KaTeX markup.
 */
export function renderTextWithMath(rawText: string): string {
  if (!rawText) return "";

  const tokens: Array<{ type: "text" | "display" | "inline"; value: string }> = [];
  let cursor = 0;

  // Match $$...$$ first, then $...$ (non-empty, not preceded by \)
  const mathRegex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let match: RegExpExecArray | null;

  while ((match = mathRegex.exec(rawText)) !== null) {
    if (match.index > cursor) {
      tokens.push({ type: "text", value: rawText.slice(cursor, match.index) });
    }
    if (match[1] !== undefined) {
      tokens.push({ type: "display", value: match[1] });
    } else if (match[2] !== undefined) {
      tokens.push({ type: "inline", value: match[2] });
    }
    cursor = match.index + match[0].length;
  }

  if (cursor < rawText.length) {
    tokens.push({ type: "text", value: rawText.slice(cursor) });
  }

  return tokens
    .map((t) => {
      if (t.type === "display") {
        return `<div class="katex-block-wrap">${renderLatexSegment(t.value, true)}</div>`;
      }
      if (t.type === "inline") {
        return `<span class="katex-inline-wrap">${renderLatexSegment(t.value, false)}</span>`;
      }
      return escapeHtml(t.value)
        .replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\n/g, "<br/>");
    })
    .join("");
}
