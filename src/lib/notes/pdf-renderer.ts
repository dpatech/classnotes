import fs from "node:fs";
import { chromium, type Browser } from "playwright-core";
import type {
  HandwritingStyle,
  NotesGenerationOptions,
  StructuredLectureAnalysis,
} from "@/types";
import {
  buildAtomicRenderUnits,
  buildStandaloneDocumentHtml,
  wrapPageShell,
  type ComposedPage,
} from "./page-composer";
import { getNotebookDocumentCss } from "./notebook-styles";

export function detectChromiumExecutable(): string {
  const configured = process.env.CHROMIUM_EXECUTABLE_PATH?.trim();
  if (configured && fs.existsSync(configured)) {
    return configured;
  }

  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      return candidate;
    }
  }

  throw new Error(
    "No Chromium/Chrome/Edge executable found for PDF and page rendering. Set CHROMIUM_EXECUTABLE_PATH in .env.local."
  );
}

async function launchBrowser(): Promise<Browser> {
  const executablePath = detectChromiumExecutable();
  return chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });
}

export interface RenderedPageArtifact {
  pageNumber: number;
  sectionLabel: string;
  blocks: ComposedPage["blocks"];
  htmlContent: string;
  pngBuffer: Buffer;
}

export interface RenderedDocumentResult {
  pages: RenderedPageArtifact[];
  pdfBuffer: Buffer;
}

/**
 * Uses real headless Chromium DOM measurement to pack content into fixed A4 pages
 * without text overflow, clipped formulas, or split diagrams, then generates
 * high-res PNG previews and a searchable A4 PDF with embedded fonts & Hindi Unicode.
 */
export async function composeAndRenderDocument(params: {
  analysis: StructuredLectureAnalysis;
  teacherName: string;
  options: NotesGenerationOptions;
}): Promise<RenderedDocumentResult> {
  const { analysis, teacherName, options } = params;
  const units = buildAtomicRenderUnits(analysis, options);
  const style: HandwritingStyle = options.handwritingStyle || "clean_student";
  const css = getNotebookDocumentCss(style);

  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: 794, height: 1123 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    // Load measurement harness (flex: none / height: auto on measure-inner so we measure true content height, not flex-stretched page height)
    const measureHtml = `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <style>${css}
    #measure-page { height: auto !important; min-height: 0 !important; overflow: visible !important; }
    #measure-body { flex: none !important; height: auto !important; overflow: visible !important; }
  </style>
</head>
<body>
  <div class="notebook-page" id="measure-page">
    <div class="page-header">
      <div class="page-header-title">Measure</div>
      <div class="page-header-meta"><span class="section-pill">Section</span></div>
    </div>
    <div class="page-body" id="measure-body"></div>
    <div class="page-footer"><span>Footer</span><span>Page 1</span></div>
  </div>
</body>
</html>`;

    await page.setContent(measureHtml, { waitUntil: "networkidle" }).catch(async () => {
      // If offline and Google Fonts unreachable, fall back cleanly to local system Devanagari/handwriting fonts
      await page.setContent(measureHtml, { waitUntil: "domcontentloaded" });
    });
    await page.evaluate(() => document.fonts.ready);

    const maxBodyHeightPx = 955; // 1123 - padding(50) - header(56) - footer(47) - safety margin(15)
    const packedPages: Array<{
      sectionLabel: string;
      blocks: ComposedPage["blocks"];
      htmlParts: string[];
    }> = [];

    let currentParts: string[] = [];
    let currentBlocks: ComposedPage["blocks"] = [];
    let currentSection = analysis.topics[0]?.title || analysis.detectedSubject;

    for (const unit of units) {
      // Measure candidate combined HTML inside actual Chromium layout engine
      const candidateParts = [...currentParts, unit.html];
      const measuredHeight = await page.evaluate((html) => {
        const body = document.getElementById("measure-body")!;
        body.innerHTML = html;
        return Math.ceil(body.getBoundingClientRect().height);
      }, candidateParts.join("\n"));

      if (measuredHeight > maxBodyHeightPx && currentParts.length > 0) {
        packedPages.push({
          sectionLabel: currentSection,
          blocks: currentBlocks,
          htmlParts: currentParts,
        });
        currentParts = [unit.html];
        currentBlocks = [...unit.blocks];
        currentSection = unit.sectionLabel;
      } else {
        currentParts.push(unit.html);
        currentBlocks.push(...unit.blocks);
        if (currentParts.length === 1) {
          currentSection = unit.sectionLabel;
        }
      }
    }

    if (currentParts.length > 0 || packedPages.length === 0) {
      packedPages.push({
        sectionLabel: currentSection,
        blocks: currentBlocks,
        htmlParts: currentParts,
      });
    }

    const totalPages = packedPages.length;
    const pageShells = packedPages.map((p, idx) =>
      wrapPageShell({
        lectureTitle: analysis.lectureTitle,
        subject: analysis.detectedSubject,
        language: options.language,
        teacherName,
        pageNumber: idx + 1,
        totalPages,
        sectionLabel: p.sectionLabel,
        bodyHtml: p.htmlParts.join("\n"),
        handwritingStyle: style,
      })
    );

    const fullDocHtml = buildStandaloneDocumentHtml(
      pageShells,
      style,
      analysis.lectureTitle
    );

    await page.setContent(fullDocHtml, { waitUntil: "networkidle" }).catch(async () => {
      await page.setContent(fullDocHtml, { waitUntil: "domcontentloaded" });
    });
    await page.evaluate(() => document.fonts.ready);

    const renderedPages: RenderedPageArtifact[] = [];
    const pageLocators = page.locator(".notebook-page");
    for (let i = 0; i < totalPages; i++) {
      const pngBuffer = await pageLocators.nth(i).screenshot({ type: "png" });
      renderedPages.push({
        pageNumber: i + 1,
        sectionLabel: packedPages[i].sectionLabel,
        blocks: packedPages[i].blocks,
        htmlContent: pageShells[i],
        pngBuffer,
      });
    }

    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "0px", right: "0px", bottom: "0px", left: "0px" },
      preferCSSPageSize: false,
    });

    await context.close();
    return {
      pages: renderedPages,
      pdfBuffer: Buffer.from(pdfBuffer),
    };
  } finally {
    await browser.close();
  }
}

export async function renderPagesAndPdfFromHtml(params: {
  pageShells: string[];
  style: HandwritingStyle;
  title: string;
}): Promise<{ pagePngs: Buffer[]; pdfBuffer: Buffer }> {
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: 794, height: 1123 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    const html = buildStandaloneDocumentHtml(params.pageShells, params.style, params.title);

    await page.setContent(html, { waitUntil: "networkidle" }).catch(async () => {
      await page.setContent(html, { waitUntil: "domcontentloaded" });
    });
    await page.evaluate(() => document.fonts.ready);

    const pagePngs: Buffer[] = [];
    const locators = page.locator(".notebook-page");
    const count = await locators.count();
    for (let i = 0; i < count; i++) {
      pagePngs.push(await locators.nth(i).screenshot({ type: "png" }));
    }

    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "0px", right: "0px", bottom: "0px", left: "0px" },
    });

    await context.close();
    return { pagePngs, pdfBuffer: Buffer.from(pdfBuffer) };
  } finally {
    await browser.close();
  }
}
