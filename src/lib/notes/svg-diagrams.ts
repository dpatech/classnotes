import type { NoteBlock } from "@/types";
import { escapeHtml } from "./katex-renderer";

function truncateLabel(str: string, max = 32): string {
  const s = (str || "").trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
}

export function renderDiagramSvg(diagram: NonNullable<NoteBlock["diagram"]>): string {
  if (diagram.svgMarkup && diagram.svgMarkup.trim().startsWith("<svg")) {
    return diagram.svgMarkup;
  }

  if (diagram.kind === "timeline" && diagram.timelineItems && diagram.timelineItems.length > 0) {
    const items = diagram.timelineItems.slice(0, 6);
    const width = 640;
    const rowH = 52;
    const height = Math.max(110, items.length * rowH + 34);
    const rowsSvg = items
      .map((item, idx) => {
        const y = 28 + idx * rowH;
        return `
          <line x1="112" y1="${y}" x2="112" y2="${idx < items.length - 1 ? y + rowH : y}" stroke="#1d4ed8" stroke-width="2" />
          <circle cx="112" cy="${y + 10}" r="5.5" fill="#1d4ed8" stroke="#ffffff" stroke-width="2" />
          <rect x="14" y="${y - 4}" width="84" height="26" rx="6" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.3" />
          <text x="56" y="${y + 13}" text-anchor="middle" font-size="11" font-weight="700" fill="#1e3a8a">${escapeHtml(
            truncateLabel(item.dateOrStep, 12)
          )}</text>
          <rect x="132" y="${y - 6}" width="490" height="36" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2" />
          <text x="144" y="${y + 11}" font-size="12" font-weight="700" fill="#0f172a">${escapeHtml(
            truncateLabel(item.event, 54)
          )}</text>
          <text x="144" y="${y + 24}" font-size="10.5" fill="#475569">${escapeHtml(
            truncateLabel(item.detail || "", 68)
          )}</text>
        `;
      })
      .join("");

    return `<svg viewBox="0 0 ${width} ${height}" width="100%" class="notebook-svg" xmlns="http://www.w3.org/2000/svg">${rowsSvg}</svg>`;
  }

  if (diagram.kind === "coordinate_graph" && diagram.mathPoints && diagram.mathPoints.length > 0) {
    const pts = diagram.mathPoints.slice(0, 8);
    const width = 460;
    const height = 220;
    const cx = 230;
    const cy = 110;
    const scale = 18;
    const polyPoints = pts
      .map((p) => `${cx + p.x * scale},${cy - p.y * scale}`)
      .join(" ");
    const dots = pts
      .map((p) => {
        const px = cx + p.x * scale;
        const py = cy - p.y * scale;
        return `
          <circle cx="${px}" cy="${py}" r="4" fill="#b91c1c" />
          <text x="${px + 7}" y="${py - 6}" font-size="11" font-weight="600" fill="#1e293b">${escapeHtml(
            `${p.label}(${p.x},${p.y})`
          )}</text>
        `;
      })
      .join("");

    return `<svg viewBox="0 0 ${width} ${height}" width="100%" style="max-width:460px" class="notebook-svg" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="#ffffff" stroke="#e2e8f0" />
      <line x1="20" y1="${cy}" x2="${width - 20}" y2="${cy}" stroke="#64748b" stroke-width="1.5" />
      <line x1="${cx}" y1="15" x2="${cx}" y2="${height - 15}" stroke="#64748b" stroke-width="1.5" />
      <text x="${width - 28}" y="${cy - 6}" font-size="11" fill="#475569">X</text>
      <text x="${cx + 8}" y="24" font-size="11" fill="#475569">Y</text>
      ${pts.length > 1 ? `<polyline fill="none" stroke="#1d4ed8" stroke-width="2" points="${polyPoints}" />` : ""}
      ${dots}
    </svg>`;
  }

  // Flowchart / Concept Map / Science Diagram using nodes & edges
  const nodes = (diagram.nodes || []).slice(0, 6);
  if (nodes.length === 0) {
    return `<svg viewBox="0 0 560 90" width="100%" class="notebook-svg" xmlns="http://www.w3.org/2000/svg">
      <rect x="12" y="12" width="536" height="66" rx="10" fill="#f8fafc" stroke="#1d4ed8" stroke-width="1.5" stroke-dasharray="5,3" />
      <text x="280" y="49" text-anchor="middle" font-size="13" font-weight="600" fill="#1e3a8a">${escapeHtml(
        truncateLabel(diagram.caption || "Concept Diagram", 64)
      )}</text>
    </svg>`;
  }

  const cols = Math.min(3, nodes.length);
  const rows = Math.ceil(nodes.length / cols);
  const boxW = 180;
  const boxH = 54;
  const gapX = 34;
  const gapY = 38;
  const width = cols * boxW + (cols - 1) * gapX + 36;
  const height = rows * boxH + (rows - 1) * gapY + 36;

  const posMap = new Map<
    string,
    { cx: number; cy: number; left: number; right: number; top: number; bottom: number; row: number; col: number }
  >();
  const boxesSvg = nodes
    .map((n, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = 18 + col * (boxW + gapX);
      const y = 26 + row * (boxH + gapY);
      posMap.set(n.id, {
        cx: x + boxW / 2,
        cy: y + boxH / 2,
        left: x,
        right: x + boxW,
        top: y,
        bottom: y + boxH,
        row,
        col,
      });
      const stroke = idx === 0 ? "#1d4ed8" : "#334155";
      const fill = idx === 0 ? "#eff6ff" : "#ffffff";
      return `
        <rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="9" fill="${fill}" stroke="${stroke}" stroke-width="1.6" />
        <text x="${x + boxW / 2}" y="${y + (n.sublabel ? 23 : 31)}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">${escapeHtml(
          truncateLabel(n.label, 22)
        )}</text>
        ${
          n.sublabel
            ? `<text x="${x + boxW / 2}" y="${y + 40}" text-anchor="middle" font-size="10" fill="#475569">${escapeHtml(
                truncateLabel(n.sublabel, 26)
              )}</text>`
            : ""
        }
      `;
    })
    .join("");

  const edges = diagram.edges || [];
  const totalHeight = height + 16;
  const drawEdge = (fromId: string, toId: string, label?: string) => {
    const p1 = posMap.get(fromId);
    const p2 = posMap.get(toId);
    if (!p1 || !p2) return "";

    let pathD = "";
    let lx = (p1.cx + p2.cx) / 2;
    let ly = (p1.cy + p2.cy) / 2;

    if (p1.row === p2.row && Math.abs(p2.col - p1.col) > 1) {
      // Arc cleanly above intervening nodes on the same row
      const x1 = p1.cx;
      const y1 = p1.top;
      const x2 = p2.cx;
      const y2 = p2.top;
      const ctrlY = Math.max(4, p1.top - 26);
      pathD = `M ${x1} ${y1} Q ${(x1 + x2) / 2} ${ctrlY} ${x2} ${y2}`;
      lx = (x1 + x2) / 2;
      ly = ctrlY + 6;
    } else if (p1.row === p2.row) {
      const forward = p2.col > p1.col;
      const x1 = forward ? p1.right : p1.left;
      const x2 = forward ? p2.left - 2 : p2.right + 2;
      pathD = `M ${x1} ${p1.cy} L ${x2} ${p2.cy}`;
      lx = (x1 + x2) / 2;
      ly = p1.cy - 10;
    } else {
      const down = p2.row > p1.row;
      const y1 = down ? p1.bottom : p1.top;
      const y2 = down ? p2.top - 2 : p2.bottom + 2;
      pathD = `M ${p1.cx} ${y1} L ${p2.cx} ${y2}`;
      lx = p1.cx;
      ly = (y1 + y2) / 2;
    }

    return `
      <path d="${pathD}" fill="none" stroke="#1d4ed8" stroke-width="1.6" marker-end="url(#arrow)" />
      ${
        label
          ? `<rect x="${lx - 22}" y="${ly - 8}" width="44" height="15" rx="4" fill="#ffffff" stroke="#dbeafe" stroke-width="0.8" />
             <text x="${lx}" y="${ly + 3}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1d4ed8">${escapeHtml(
               truncateLabel(label, 12)
             )}</text>`
          : ""
      }
    `;
  };

  const edgesSvg =
    edges.length > 0
      ? edges.map((e) => drawEdge(e.from, e.to, e.label)).join("")
      : nodes
          .slice(0, -1)
          .map((n, idx) => drawEdge(n.id, nodes[idx + 1].id))
          .join("");

  return `<svg viewBox="0 0 ${width} ${totalHeight}" width="100%" class="notebook-svg" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#1d4ed8" />
      </marker>
    </defs>
    ${edgesSvg}
    ${boxesSvg}
  </svg>`;
}
