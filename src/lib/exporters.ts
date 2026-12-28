import type {
  Board,
  IdeaEdge,
  NodeStatus,
  Point,
  RelationType,
  TagDefinition,
  ViewMode,
} from "@/types/graph";
import {
  buildDegreeMap,
  computeCentralityLayoutTargets,
  getGraphNodeRadius,
  resolveEdgeRelation,
  resolveNodeColor,
} from "./graph-utils";

/* -------------------------------------------------------------------------- */
/*  Obsidian JSON Canvas (.canvas) — Spec 1.0                                 */
/* -------------------------------------------------------------------------- */

export type CanvasSide = "top" | "right" | "bottom" | "left";

export interface ObsidianCanvasNode {
  id: string;
  type: "text";
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
}

export interface ObsidianCanvasEdge {
  id: string;
  fromNode: string;
  toNode: string;
  fromSide: CanvasSide;
  toSide: CanvasSide;
  fromEnd: "none" | "arrow";
  toEnd: "none" | "arrow";
  color?: string;
  label?: string;
}

export interface ObsidianCanvasDocument {
  nodes: ObsidianCanvasNode[];
  edges: ObsidianCanvasEdge[];
}

function resolveCanvasSides(src: Point, tgt: Point): { fromSide: CanvasSide; toSide: CanvasSide } {
  const dx = tgt.x - src.x;
  const dy = tgt.y - src.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { fromSide: "right", toSide: "left" }
      : { fromSide: "left", toSide: "right" };
  }
  return dy >= 0
    ? { fromSide: "bottom", toSide: "top" }
    : { fromSide: "top", toSide: "bottom" };
}

function estimateCanvasCardHeight(title: string, notes: string, tagCount: number): number {
  const lineCount = notes ? notes.split(/\r?\n/).length : 0;
  const wrappedLines = Math.ceil((notes.length || 0) / 36);
  const titleLines = Math.ceil(title.length / 26);
  const totalLines = Math.max(lineCount, wrappedLines) + titleLines + (tagCount > 0 ? 1 : 0);
  return Math.max(140, Math.min(360, 74 + totalLines * 22));
}

export function exportBoardToObsidianCanvas(board: Board): ObsidianCanvasDocument {
  const tagMap = new Map<string, TagDefinition>(board.tags.map((t) => [t.id, t]));
  const relationMap = new Map<string, RelationType>(board.relationTypes.map((r) => [r.id, r]));
  const nodePosMap = new Map<string, Point>();

  const nodes: ObsidianCanvasNode[] = board.nodes.map((node) => {
    nodePosMap.set(node.id, node.canvasPos);
    const color = resolveNodeColor(node, tagMap);
    const tagLabels = node.tagIds
      .map((id) => tagMap.get(id)?.name)
      .filter((name): name is string => Boolean(name))
      .map((name) => `#${name.replace(/\s+/g, "-")}`);

    const sections: string[] = [`# ${node.featured ? "★ " : ""}${node.title}`];
    if (node.notes.trim()) {
      sections.push(node.notes.trim());
    }
    if (tagLabels.length > 0) {
      sections.push(tagLabels.join(" "));
    }

    return {
      id: node.id,
      type: "text",
      text: sections.join("\n\n"),
      x: Math.round(node.canvasPos.x),
      y: Math.round(node.canvasPos.y),
      width: 280,
      height: estimateCanvasCardHeight(node.title, node.notes, tagLabels.length),
      color,
    };
  });

  const edges: ObsidianCanvasEdge[] = board.edges
    .filter((edge) => nodePosMap.has(edge.source) && nodePosMap.has(edge.target))
    .map((edge) => {
      const rel = resolveEdgeRelation(edge, relationMap);
      const sides = resolveCanvasSides(
        nodePosMap.get(edge.source)!,
        nodePosMap.get(edge.target)!
      );

      return {
        id: edge.id,
        fromNode: edge.source,
        toNode: edge.target,
        fromSide: sides.fromSide,
        toSide: sides.toSide,
        fromEnd: "none",
        toEnd: rel.directed ? "arrow" : "none",
        color: rel.color,
        label: rel.label,
      };
    });

  return { nodes, edges };
}

/* -------------------------------------------------------------------------- */
/*  Mermaid Flowchart Exporter                                                */
/* -------------------------------------------------------------------------- */

function escapeMermaidText(text: string): string {
  return text
    .replace(/"/g, "'")
    .replace(/\r?\n/g, " ")
    .replace(/[|]/g, "/")
    .trim();
}

export function exportBoardToMermaid(
  board: Board,
  direction: "TD" | "LR" = "TD"
): string {
  const tagMap = new Map(board.tags.map((t) => [t.id, t]));
  const relationMap = new Map(board.relationTypes.map((r) => [r.id, r]));

  const lines: string[] = [
    `%% ${board.name}`,
    `flowchart ${direction}`,
  ];

  const idAlias = new Map<string, string>();
  board.nodes.forEach((node, idx) => {
    const alias = `N${idx + 1}`;
    idAlias.set(node.id, alias);
    const label = escapeMermaidText(node.featured ? `★ ${node.title}` : node.title);
    if (node.featured) {
      lines.push(`  ${alias}(["${label}"])`);
    } else {
      lines.push(`  ${alias}["${label}"]`);
    }
  });

  if (board.nodes.length > 0 && board.edges.length > 0) {
    lines.push("");
  }

  const linkStyles: string[] = [];
  let edgeIndex = 0;

  for (const edge of board.edges) {
    const src = idAlias.get(edge.source);
    const tgt = idAlias.get(edge.target);
    if (!src || !tgt) continue;

    const rel = resolveEdgeRelation(edge, relationMap);
    const label = escapeMermaidText(rel.label);

    let connector: string;
    if (rel.lineStyle === "solid") {
      connector = rel.directed ? `-->|"${label}"|` : `---|"${label}"|`;
    } else {
      // Both dashed and dotted use Mermaid's dotted/dashed syntax; dotted gets refined dasharray via linkStyle
      connector = rel.directed ? `-.->|"${label}"|` : `-.-|"${label}"|`;
    }

    lines.push(`  ${src} ${connector} ${tgt}`);

    const strokeDash =
      rel.lineStyle === "dotted"
        ? ",stroke-dasharray:2 4"
        : rel.lineStyle === "dashed"
          ? ",stroke-dasharray:7 5"
          : "";
    linkStyles.push(
      `  linkStyle ${edgeIndex} stroke:${rel.color},stroke-width:2px${strokeDash}`
    );
    edgeIndex += 1;
  }

  if (board.nodes.length > 0) {
    lines.push("");
    for (const node of board.nodes) {
      const alias = idAlias.get(node.id)!;
      const color = resolveNodeColor(node, tagMap);
      const fill = node.featured ? "#1e1638" : "#121622";
      const strokeW = node.featured ? "3px" : "2px";
      lines.push(`  style ${alias} fill:${fill},stroke:${color},stroke-width:${strokeW},color:#f8fafc`);
    }
  }

  if (linkStyles.length > 0) {
    lines.push(...linkStyles);
  }

  return lines.join("\n");
}

/* -------------------------------------------------------------------------- */
/*  Markdown (.md) Exporter                                                   */
/* -------------------------------------------------------------------------- */

const STATUS_LABELS: Record<NodeStatus, string> = {
  idea: "Idea",
  active: "Activa",
  review: "En revisión",
  blocked: "Conflicto / Bloqueada",
};

export function exportBoardToMarkdown(board: Board): string {
  const tagMap = new Map(board.tags.map((t) => [t.id, t]));
  const relationMap = new Map(board.relationTypes.map((r) => [r.id, r]));
  const nodeMap = new Map(board.nodes.map((n) => [n.id, n]));
  const degreeMap = buildDegreeMap(board.nodes, board.edges);

  const lines: string[] = [];
  lines.push(`# ${board.name}`);
  lines.push("");
  if (board.description.trim()) {
    lines.push(board.description.trim());
    lines.push("");
  }

  const featuredCount = board.nodes.filter((n) => n.featured).length;
  lines.push(
    `> Exportado desde **Brainstorm Connected** · ${board.nodes.length} ideas · ${board.edges.length} relaciones · ${featuredCount} centrales`
  );
  lines.push("");

  // Index
  lines.push("## Índice de ideas");
  lines.push("");
  const orderedNodes = board.nodes.toSorted((a, b) => {
    if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
    return (degreeMap.get(b.id)?.total ?? 0) - (degreeMap.get(a.id)?.total ?? 0);
  });

  for (const node of orderedNodes) {
    const deg = degreeMap.get(node.id);
    const statusText = node.status ? STATUS_LABELS[node.status] : "Idea";
    const tags = node.tagIds
      .map((id) => tagMap.get(id)?.name)
      .filter((n): n is string => Boolean(n))
      .map((n) => `\`#${n}\``)
      .join(" ");
    const star = node.featured ? "★ " : "";
    lines.push(
      `- **${star}[[${node.title}]]** — *${statusText}*${tags ? ` · ${tags}` : ""} *(← ${deg?.in ?? 0} / ${deg?.out ?? 0} →)*`
    );
  }
  lines.push("");

  // Detailed ideas
  lines.push("## Detalle de ideas");
  lines.push("");

  for (const node of orderedNodes) {
    lines.push(`### ${node.featured ? "★ " : ""}${node.title}`);
    lines.push("");
    const metaParts: string[] = [];
    if (node.featured) metaParts.push("**Idea central**");
    metaParts.push(`**Estado:** ${node.status ? STATUS_LABELS[node.status] : "Idea"}`);
    const tagNames = node.tagIds
      .map((id) => tagMap.get(id)?.name)
      .filter((n): n is string => Boolean(n));
    if (tagNames.length > 0) {
      metaParts.push(`**Etiquetas:** ${tagNames.map((t) => `#${t.replace(/\s+/g, "-")}`).join(", ")}`);
    }
    lines.push(metaParts.join(" · "));
    lines.push("");

    if (node.notes.trim()) {
      lines.push(node.notes.trim());
      lines.push("");
    }

    const outgoing = board.edges.filter((e) => e.source === node.id);
    const incoming = board.edges.filter((e) => e.target === node.id);
    if (outgoing.length > 0 || incoming.length > 0) {
      lines.push("**Conexiones:**");
      for (const e of outgoing) {
        const tgt = nodeMap.get(e.target);
        if (!tgt) continue;
        const rel = resolveEdgeRelation(e, relationMap);
        const arrow = rel.directed ? "→" : "↔";
        lines.push(
          `- ${arrow} *${rel.label}* **[[${tgt.title}]]**${e.note?.trim() ? `: ${e.note.trim()}` : ""}`
        );
      }
      for (const e of incoming) {
        const src = nodeMap.get(e.source);
        if (!src) continue;
        const rel = resolveEdgeRelation(e, relationMap);
        const arrow = rel.directed ? "←" : "↔";
        lines.push(
          `- ${arrow} **[[${src.title}]]** *(${rel.label})*${e.note?.trim() ? `: ${e.note.trim()}` : ""}`
        );
      }
      lines.push("");
    }
  }

  // Relations table
  lines.push("## Relaciones");
  lines.push("");
  if (board.edges.length === 0) {
    lines.push("_Sin relaciones registradas._");
  } else {
    lines.push("| Origen | Relación | Destino | Nota |");
    lines.push("| --- | --- | --- | --- |");
    for (const edge of board.edges) {
      const src = nodeMap.get(edge.source);
      const tgt = nodeMap.get(edge.target);
      if (!src || !tgt) continue;
      const rel = resolveEdgeRelation(edge, relationMap);
      const safeNote = (edge.note ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
      lines.push(
        `| [[${src.title}]] | ${rel.directed ? `${rel.label} →` : `${rel.label} ↔`} | [[${tgt.title}]] | ${safeNote || "—"} |`
      );
    }
  }

  lines.push("");
  return lines.join("\n");
}

/* -------------------------------------------------------------------------- */
/*  High-DPI PNG Exporter (Native Canvas 2D — supports Graph & Canvas modes)  */
/* -------------------------------------------------------------------------- */

export interface PngExportOptions {
  viewMode: ViewMode;
  background: "dark" | "transparent";
  liveGraphPositions?: Map<string, Point>;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(139, 92, 246, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`;
  }
  return lines;
}

function computeParallelCurves(edges: IdeaEdge[], spacing: number): Map<string, number> {
  const buckets = new Map<string, string[]>();
  for (const e of edges) {
    const key = e.source < e.target ? `${e.source}__${e.target}` : `${e.target}__${e.source}`;
    const list = buckets.get(key) ?? [];
    list.push(e.id);
    buckets.set(key, list);
  }
  const curves = new Map<string, number>();
  for (const ids of buckets.values()) {
    if (ids.length === 1) curves.set(ids[0], 0);
    else {
      ids.forEach((id, i) => curves.set(id, (i - (ids.length - 1) / 2) * spacing));
    }
  }
  return curves;
}

export function renderBoardToPngDataUrl(
  board: Board,
  options: PngExportOptions
): string | null {
  if (typeof document === "undefined") return null;

  const tagMap = new Map(board.tags.map((t) => [t.id, t]));
  const relationMap = new Map(board.relationTypes.map((r) => [r.id, r]));
  const degreeMap = buildDegreeMap(board.nodes, board.edges);

  const isCanvasMode = options.viewMode === "canvas";
  const cardW = 264;
  const cardH = 148;

  const posMap = new Map<string, Point>();
  for (const node of board.nodes) {
    if (isCanvasMode) {
      posMap.set(node.id, { x: node.canvasPos.x, y: node.canvasPos.y });
    } else {
      const live = options.liveGraphPositions?.get(node.id) ?? node.graphPos;
      posMap.set(node.id, live ?? { x: node.canvasPos.x * 0.55, y: node.canvasPos.y * 0.55 });
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  if (board.nodes.length === 0) {
    minX = -300;
    maxX = 300;
    minY = -200;
    maxY = 200;
  } else {
    for (const node of board.nodes) {
      const p = posMap.get(node.id)!;
      if (isCanvasMode) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x + cardW);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y + cardH);
      } else {
        minX = Math.min(minX, p.x - 95);
        maxX = Math.max(maxX, p.x + 95);
        minY = Math.min(minY, p.y - 55);
        maxY = Math.max(maxY, p.y + 65);
      }
    }
  }

  const padding = 84;
  const headerH = 44;
  const worldW = Math.max(640, maxX - minX + padding * 2);
  const worldH = Math.max(420, maxY - minY + padding * 2 + headerH);

  // Clamp canvas dimensions to keep memory reasonable while preserving crisp 2x sharpness
  const maxDimension = 3200;
  const scale = Math.min(2, maxDimension / Math.max(worldW, worldH));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(worldW * scale);
  canvas.height = Math.round(worldH * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  // Background
  if (options.background === "dark") {
    ctx.fillStyle = "#090b10";
    ctx.fillRect(0, 0, worldW, worldH);

    // Subtle dot grid
    ctx.fillStyle = "rgba(148, 163, 184, 0.12)";
    for (let x = 24; x < worldW; x += 32) {
      for (let y = 24; y < worldH; y += 32) {
        ctx.fillRect(x, y, 1.3, 1.3);
      }
    }
  }

  // Subtle title watermark top-left
  ctx.save();
  ctx.font = "700 15px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = options.background === "dark" ? "#f1f5f9" : "#e2e8f0";
  ctx.textBaseline = "top";
  ctx.fillText(board.name, 26, 20);
  ctx.font = "500 11px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText(
    `${board.nodes.length} ideas · ${board.edges.length} conexiones · Brainstorm Connected`,
    26,
    40
  );
  ctx.restore();

  const offsetX = padding - minX;
  const offsetY = padding + headerH - minY;
  ctx.save();
  ctx.translate(offsetX, offsetY);

  const curves = computeParallelCurves(board.edges, isCanvasMode ? 52 : 36);

  if (!isCanvasMode) {
    // Subtle centrality rings if any node is featured
    const hasFeatured = board.nodes.some((n) => n.featured);
    if (hasFeatured) {
      const centrality = computeCentralityLayoutTargets(board.nodes, board.edges, 175);
      const featuredPts = board.nodes
        .filter((n) => n.featured)
        .map((n) => posMap.get(n.id)!)
        .filter(Boolean);
      if (featuredPts.length > 0 && centrality.size > 0) {
        const cx = featuredPts.reduce((acc, p) => acc + p.x, 0) / featuredPts.length;
        const cy = featuredPts.reduce((acc, p) => acc + p.y, 0) / featuredPts.length;
        ctx.save();
        ctx.setLineDash([4, 8]);
        [210, 360].forEach((rad, i) => {
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.strokeStyle = i === 0 ? "rgba(245, 158, 11, 0.14)" : "rgba(139, 92, 246, 0.09)";
          ctx.lineWidth = 1.2;
          ctx.stroke();
        });
        ctx.restore();
      }
    }
  }

  // Draw Edges
  for (const edge of board.edges) {
    const rawS = posMap.get(edge.source);
    const rawT = posMap.get(edge.target);
    if (!rawS || !rawT) continue;

    let sx = rawS.x;
    let sy = rawS.y;
    let tx = rawT.x;
    let ty = rawT.y;

    if (isCanvasMode) {
      const sCenter = { x: rawS.x + cardW / 2, y: rawS.y + cardH / 2 };
      const tCenter = { x: rawT.x + cardW / 2, y: rawT.y + cardH / 2 };
      const { fromSide, toSide } = resolveCanvasSides(sCenter, tCenter);
      sx =
        fromSide === "right"
          ? rawS.x + cardW
          : fromSide === "left"
            ? rawS.x
            : sCenter.x;
      sy =
        fromSide === "bottom"
          ? rawS.y + cardH
          : fromSide === "top"
            ? rawS.y
            : sCenter.y;
      tx =
        toSide === "right"
          ? rawT.x + cardW
          : toSide === "left"
            ? rawT.x
            : tCenter.x;
      ty =
        toSide === "bottom"
          ? rawT.y + cardH
          : toSide === "top"
            ? rawT.y
            : tCenter.y;
    }

    const rel = resolveEdgeRelation(edge, relationMap);
    const curve = curves.get(edge.id) ?? 0;
    const mx = (sx + tx) / 2;
    const my = (sy + ty) / 2;
    const dx = tx - sx;
    const dy = ty - sy;
    const len = Math.hypot(dx, dy) || 1;
    const cx = mx - (dy / len) * curve;
    const cy = my + (dx / len) * curve;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, tx, ty);
    if (rel.lineStyle === "dashed") ctx.setLineDash([7, 5]);
    else if (rel.lineStyle === "dotted") ctx.setLineDash([2.5, 4.5]);
    ctx.strokeStyle = hexToRgba(rel.color, 0.78);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrowhead
    if (rel.directed && len > 4) {
      const targetNode = board.nodes.find((n) => n.id === edge.target);
      const targetDeg = degreeMap.get(edge.target)?.total ?? 0;
      const stopBack = isCanvasMode
        ? 4
        : getGraphNodeRadius(targetDeg, Boolean(targetNode?.featured)) + 5;
      const tEnd = Math.max(0.1, 1 - stopBack / len);
      const inv = 1 - tEnd;
      const tipX = inv * inv * sx + 2 * inv * tEnd * cx + tEnd * tEnd * tx;
      const tipY = inv * inv * sy + 2 * inv * tEnd * cy + tEnd * tEnd * ty;
      const tBefore = Math.max(0, tEnd - 0.06);
      const invB = 1 - tBefore;
      const befX = invB * invB * sx + 2 * invB * tBefore * cx + tBefore * tBefore * tx;
      const befY = invB * invB * sy + 2 * invB * tBefore * cy + tBefore * tBefore * ty;
      const angle = Math.atan2(tipY - befY, tipX - befX);
      const head = 8.5;

      ctx.fillStyle = rel.color;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - head * Math.cos(angle - Math.PI / 6), tipY - head * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(tipX - head * Math.cos(angle + Math.PI / 6), tipY - head * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    }

    // Edge label pill
    const midX = 0.25 * sx + 0.5 * cx + 0.25 * tx;
    const midY = 0.25 * sy + 0.5 * cy + 0.25 * ty;
    ctx.font = "600 9.5px 'Segoe UI', system-ui, sans-serif";
    const tw = ctx.measureText(rel.label).width;
    const pillW = tw + 12;
    const pillH = 16;
    ctx.fillStyle = "rgba(11, 13, 20, 0.92)";
    ctx.strokeStyle = hexToRgba(rel.color, 0.65);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(midX - pillW / 2, midY - pillH / 2, pillW, pillH, 999);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e2e8f0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(rel.label, midX, midY + 0.5);
    ctx.restore();
  }

  // Draw Nodes / Cards
  const orderedNodes = board.nodes.toSorted((a, b) => (a.featured ? 1 : 0) - (b.featured ? 1 : 0));

  for (const node of orderedNodes) {
    const pos = posMap.get(node.id)!;
    const color = resolveNodeColor(node, tagMap);
    const deg = degreeMap.get(node.id);
    const isFeatured = Boolean(node.featured);

    if (isCanvasMode) {
      ctx.save();
      // Card body
      ctx.fillStyle = isFeatured ? "#18162b" : "#121622";
      ctx.strokeStyle = isFeatured ? "rgba(251, 191, 36, 0.55)" : "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = isFeatured ? 1.6 : 1;
      ctx.beginPath();
      ctx.roundRect(pos.x, pos.y, cardW, cardH, 12);
      ctx.fill();
      ctx.stroke();

      // Top accent strip
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(pos.x, pos.y, cardW, 5, [12, 12, 0, 0]);
      ctx.fill();

      // Title
      ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = isFeatured ? "#fef3c7" : "#f1f5f9";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const titleText = `${isFeatured ? "★ " : ""}${node.title}`;
      const titleLines = wrapTextLines(ctx, titleText, cardW - 26, 2);
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, pos.x + 13, pos.y + 15 + idx * 17);
      });

      // Excerpt
      const excerptStartY = pos.y + 18 + titleLines.length * 17;
      const cleanNotes = node.notes
        .replace(/\[\[([^\[\]]+)\]\]/g, "$1")
        .replace(/^\s*[-*>#]+\s+/gm, "")
        .replace(/[*_`]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      ctx.font = "400 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#94a3b8";
      const excerptLines = wrapTextLines(
        ctx,
        cleanNotes || "Sin notas aún…",
        cardW - 26,
        3
      );
      excerptLines.forEach((line, idx) => {
        ctx.fillText(line, pos.x + 13, excerptStartY + idx * 15);
      });

      // Footer tags + degrees
      const footerY = pos.y + cardH - 25;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pos.x + 12, footerY - 6);
      ctx.lineTo(pos.x + cardW - 12, footerY - 6);
      ctx.stroke();

      let tagCursorX = pos.x + 13;
      for (const tagId of node.tagIds.slice(0, 2)) {
        const tag = tagMap.get(tagId);
        if (!tag) continue;
        ctx.font = "600 9.5px 'Segoe UI', system-ui, sans-serif";
        const tw = ctx.measureText(tag.name).width + 14;
        ctx.fillStyle = hexToRgba(tag.color, 0.16);
        ctx.strokeStyle = hexToRgba(tag.color, 0.38);
        ctx.beginPath();
        ctx.roundRect(tagCursorX, footerY, tw, 16, 999);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = tag.color;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(tag.name, tagCursorX + 7, footerY + 8.5);
        tagCursorX += tw + 5;
      }

      ctx.font = "600 9.5px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#94a3b8";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(`←${deg?.in ?? 0} · ${deg?.out ?? 0}→`, pos.x + cardW - 13, footerY + 8.5);
      ctx.restore();
    } else {
      const r = getGraphNodeRadius(deg?.total ?? 0, isFeatured);
      ctx.save();

      if (isFeatured) {
        const grad = ctx.createRadialGradient(pos.x, pos.y, r * 0.6, pos.x, pos.y, r + 16);
        grad.addColorStop(0, "rgba(245, 158, 11, 0.4)");
        grad.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r + 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r + 4.5, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(251, 191, 36, 0.78)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = isFeatured ? "#fef3c7" : "rgba(15, 23, 42, 0.85)";
      ctx.lineWidth = isFeatured ? 2.2 : 1.4;
      ctx.stroke();

      if (isFeatured) {
        drawStar(ctx, pos.x, pos.y, Math.min(8.5, r * 0.48), Math.min(3.8, r * 0.22));
        ctx.fillStyle = "rgba(255, 251, 235, 0.94)";
        ctx.fill();
      }

      const label = `${isFeatured ? "★ " : ""}${node.title.length > 28 ? `${node.title.slice(0, 27)}…` : node.title}`;
      ctx.font = `${isFeatured ? "600 12px" : "500 11px"} 'Segoe UI', system-ui, sans-serif`;
      const tw = ctx.measureText(label).width;
      const pillW = tw + 12;
      const pillH = 19;
      const labelY = pos.y + r + (isFeatured ? 9 : 6);

      ctx.fillStyle = isFeatured ? "rgba(22, 18, 36, 0.92)" : "rgba(9, 11, 16, 0.84)";
      ctx.beginPath();
      ctx.roundRect(pos.x - pillW / 2, labelY - 2, pillW, pillH, 6);
      ctx.fill();
      if (isFeatured) {
        ctx.strokeStyle = "rgba(251, 191, 36, 0.5)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = isFeatured ? "#fef3c7" : "#e2e8f0";
      ctx.fillText(label, pos.x, labelY + 1);
      ctx.restore();
    }
  }

  ctx.restore();
  return canvas.toDataURL("image/png");
}

/* -------------------------------------------------------------------------- */
/*  Download & Slug Helpers                                                   */
/* -------------------------------------------------------------------------- */

export function slugifyBoardName(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "") || "tablero"
  );
}

export function triggerTextDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
