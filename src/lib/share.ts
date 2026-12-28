import type { Board, IdeaEdge, IdeaNode, LineStyle, NodeStatus } from "@/types/graph";
import { sanitizeBoard } from "./storage";

export const SHARE_HASH_PREFIX = "#share=";
export const SHARE_SOFT_WARN_LENGTH = 8000;
export const SHARE_MAX_URL_LENGTH = 16000;

interface CompactWireBoard {
  v: 1;
  n: string;
  d?: string;
  t: Array<[string, string, string]>; // [id, name, color]
  r: Array<[string, string, string, LineStyle, 0 | 1, string?]>; // [id, label, color, style, directed, desc]
  o: Array<{
    i: string;
    t: string;
    m?: string;
    g?: string[];
    s?: NodeStatus;
    c?: string;
    f?: 1;
    p?: 1;
    cp: [number, number];
    gp?: [number, number];
  }>;
  e: Array<{
    i: string;
    s: string;
    t: string;
    r: string;
    l?: string;
    m?: string;
    d?: 0 | 1;
  }>;
}

function toCompactWire(board: Board): CompactWireBoard {
  return {
    v: 1,
    n: board.name,
    ...(board.description.trim() ? { d: board.description.trim() } : {}),
    t: board.tags.map((tag) => [tag.id, tag.name, tag.color]),
    r: board.relationTypes.map((rel): [string, string, string, LineStyle, 0 | 1, string?] =>
      rel.description
        ? [rel.id, rel.label, rel.color, rel.lineStyle, rel.directed ? 1 : 0, rel.description]
        : [rel.id, rel.label, rel.color, rel.lineStyle, rel.directed ? 1 : 0]
    ),
    o: board.nodes.map((node) => ({
      i: node.id,
      t: node.title,
      ...(node.notes ? { m: node.notes } : {}),
      ...(node.tagIds.length > 0 ? { g: node.tagIds } : {}),
      ...(node.status && node.status !== "idea" ? { s: node.status } : {}),
      ...(node.color ? { c: node.color } : {}),
      ...(node.featured ? { f: 1 as const } : {}),
      ...(node.pinned ? { p: 1 as const } : {}),
      cp: [Math.round(node.canvasPos.x), Math.round(node.canvasPos.y)],
      ...(node.graphPos
        ? { gp: [Math.round(node.graphPos.x), Math.round(node.graphPos.y)] }
        : {}),
    })),
    e: board.edges.map((edge) => ({
      i: edge.id,
      s: edge.source,
      t: edge.target,
      r: edge.relationTypeId,
      ...(edge.label?.trim() ? { l: edge.label.trim() } : {}),
      ...(edge.note?.trim() ? { m: edge.note.trim() } : {}),
      ...(typeof edge.directed === "boolean" ? { d: edge.directed ? 1 : 0 } : {}),
    })),
  };
}

function fromCompactWire(wire: CompactWireBoard): Board {
  const now = new Date().toISOString();
  const nodes: IdeaNode[] = wire.o.map((item) => ({
    id: item.i,
    title: item.t,
    notes: item.m ?? "",
    tagIds: item.g ?? [],
    status: item.s ?? "idea",
    color: item.c,
    featured: item.f === 1,
    pinned: item.p === 1,
    canvasPos: { x: item.cp[0], y: item.cp[1] },
    graphPos: item.gp ? { x: item.gp[0], y: item.gp[1] } : undefined,
    createdAt: now,
    updatedAt: now,
  }));

  const edges: IdeaEdge[] = wire.e.map((item) => ({
    id: item.i,
    source: item.s,
    target: item.t,
    relationTypeId: item.r,
    label: item.l,
    note: item.m ?? "",
    directed: item.d === undefined ? undefined : item.d === 1,
    createdAt: now,
  }));

  return sanitizeBoard({
    id: `shared_${Date.now()}`,
    name: wire.n,
    description: wire.d ?? "",
    tags: wire.t.map(([id, name, color]) => ({ id, name, color })),
    relationTypes: wire.r.map(([id, label, color, lineStyle, directed, description]) => ({
      id,
      label,
      color,
      lineStyle,
      directed: directed === 1,
      description,
    })),
    nodes,
    edges,
    createdAt: now,
    updatedAt: now,
  });
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  const base64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const full = padded + "=".repeat(padLen);

  if (typeof atob === "function") {
    const binary = atob(full);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(full, "base64"));
}

async function compressBytes(raw: Uint8Array): Promise<{ mode: "d1" | "p1"; bytes: Uint8Array }> {
  if (typeof CompressionStream !== "undefined") {
    try {
      const stream = new Blob([raw.buffer as ArrayBuffer])
        .stream()
        .pipeThrough(new CompressionStream("deflate-raw"));
      const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
      return { mode: "d1", bytes: compressed };
    } catch {
      // Fallback to uncompressed encoding below
    }
  }
  return { mode: "p1", bytes: raw };
}

async function decompressBytes(mode: string, bytes: Uint8Array): Promise<Uint8Array | null> {
  if (mode === "p1") return bytes;
  if (mode === "d1" && typeof DecompressionStream !== "undefined") {
    try {
      const stream = new Blob([bytes.buffer as ArrayBuffer])
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch {
      return null;
    }
  }
  return null;
}

export interface ShareEncodeResult {
  ok: boolean;
  hash: string;
  url: string;
  charLength: number;
  warning?: string;
  error?: string;
}

export async function encodeBoardToShareUrl(
  board: Board,
  baseUrl?: string
): Promise<ShareEncodeResult> {
  const wire = toCompactWire(board);
  const rawBytes = new TextEncoder().encode(JSON.stringify(wire));
  const { mode, bytes } = await compressBytes(rawBytes);
  const payload = `${mode}.${bytesToBase64Url(bytes)}`;
  const hash = `${SHARE_HASH_PREFIX}${payload}`;
  const origin =
    baseUrl ??
    (typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}`
      : "https://brainstorm-connected.vercel.app/");
  const url = `${origin}${hash}`;

  if (url.length > SHARE_MAX_URL_LENGTH) {
    return {
      ok: false,
      hash,
      url,
      charLength: url.length,
      error: `El tablero es demasiado grande para compartir por enlace (${url.length} caracteres; límite seguro: ${SHARE_MAX_URL_LENGTH}). Usá Exportar → JSON o .canvas.`,
    };
  }

  return {
    ok: true,
    hash,
    url,
    charLength: url.length,
    warning:
      url.length > SHARE_SOFT_WARN_LENGTH
        ? `Enlace largo (${url.length} caracteres): algunos chats podrían truncarlo.`
        : undefined,
  };
}

export async function decodeBoardFromShareHash(hash: string): Promise<Board | null> {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) return null;
  const body = hash.slice(SHARE_HASH_PREFIX.length).trim();
  const dotIdx = body.indexOf(".");
  if (dotIdx <= 0) return null;

  const mode = body.slice(0, dotIdx);
  const b64 = body.slice(dotIdx + 1);
  if (!b64) return null;

  try {
    const compressed = base64UrlToBytes(b64);
    const raw = await decompressBytes(mode, compressed);
    if (!raw) return null;
    const json = new TextDecoder().decode(raw);
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object") return null;

    const wire = parsed as Partial<CompactWireBoard>;
    if (
      wire.v === 1 &&
      typeof wire.n === "string" &&
      Array.isArray(wire.o) &&
      Array.isArray(wire.e) &&
      Array.isArray(wire.t) &&
      Array.isArray(wire.r)
    ) {
      return fromCompactWire(wire as CompactWireBoard);
    }
    return null;
  } catch {
    return null;
  }
}
