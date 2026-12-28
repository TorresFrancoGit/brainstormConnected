import type {
  Board,
  IdeaEdge,
  IdeaNode,
  RelationType,
  TagDefinition,
  WorkspaceDocument,
} from "@/types/graph";
import { createId } from "./graph-utils";
import { DEFAULT_RELATION_TYPES } from "./seed-data";

const DB_NAME = "brainstorm-connected-db";
const STORE_NAME = "workspace";
const RECORD_KEY = "workspace:v1";
const LOCAL_STORAGE_KEY = "brainstorm-connected:v1";

const OBSIDIAN_PRESET_COLORS: Record<string, string> = {
  "1": "#f43f5e", // red
  "2": "#f97316", // orange
  "3": "#f59e0b", // yellow
  "4": "#10b981", // green
  "5": "#06b6d4", // cyan
  "6": "#8b5cf6", // purple
};

/**
 * Clean persistence contract so Phase 2 (Cloud Postgres / API sync) can swap in
 * without changing store or UI code.
 */
export interface WorkspaceRepository {
  load(): Promise<WorkspaceDocument | null>;
  save(doc: WorkspaceDocument): Promise<void>;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function isFinitePoint(val: unknown): val is { x: number; y: number } {
  if (!val || typeof val !== "object") return false;
  const p = val as { x?: unknown; y?: unknown };
  return (
    typeof p.x === "number" &&
    Number.isFinite(p.x) &&
    typeof p.y === "number" &&
    Number.isFinite(p.y)
  );
}

/**
 * Sanitizes an imported or loaded board so malformed / partial JSON never crashes rendering.
 */
export function sanitizeBoard(raw: Board): Board {
  const now = new Date().toISOString();

  const relationTypes =
    Array.isArray(raw.relationTypes) && raw.relationTypes.length > 0
      ? raw.relationTypes.filter(
          (r) => r && typeof r.id === "string" && typeof r.label === "string"
        )
      : structuredClone(DEFAULT_RELATION_TYPES);

  const safeRelationTypes =
    relationTypes.length > 0 ? relationTypes : structuredClone(DEFAULT_RELATION_TYPES);
  const validRelIds = new Set(safeRelationTypes.map((r) => r.id));
  const fallbackRelId = safeRelationTypes[0].id;

  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((t) => t && typeof t.id === "string" && typeof t.name === "string")
    : [];
  const validTagIds = new Set(tags.map((t) => t.id));

  const seenNodeIds = new Set<string>();
  const nodes: IdeaNode[] = [];
  if (Array.isArray(raw.nodes)) {
    raw.nodes.forEach((n, index) => {
      if (!n || typeof n.id !== "string" || seenNodeIds.has(n.id)) return;
      seenNodeIds.add(n.id);
      const fallbackPos = {
        x: (index % 5) * 280 - 560,
        y: Math.floor(index / 5) * 200 - 200,
      };
      const canvasPos = isFinitePoint(n.canvasPos) ? n.canvasPos : fallbackPos;
      const graphPos = isFinitePoint(n.graphPos)
        ? n.graphPos
        : { x: Math.round(canvasPos.x * 0.55), y: Math.round(canvasPos.y * 0.55) };

      nodes.push({
        id: n.id,
        title: typeof n.title === "string" && n.title.trim() ? n.title : "Idea sin título",
        notes: typeof n.notes === "string" ? n.notes : "",
        tagIds: Array.isArray(n.tagIds) ? n.tagIds.filter((id) => validTagIds.has(id)) : [],
        status:
          n.status === "idea" ||
          n.status === "active" ||
          n.status === "review" ||
          n.status === "blocked"
            ? n.status
            : "idea",
        color: typeof n.color === "string" ? n.color : undefined,
        featured: Boolean(n.featured),
        canvasPos,
        graphPos,
        pinned: Boolean(n.pinned),
        createdAt: typeof n.createdAt === "string" ? n.createdAt : now,
        updatedAt: typeof n.updatedAt === "string" ? n.updatedAt : now,
      });
    });
  }

  const seenEdgeIds = new Set<string>();
  const edges: IdeaEdge[] = [];
  if (Array.isArray(raw.edges)) {
    for (const e of raw.edges) {
      if (
        !e ||
        typeof e.id !== "string" ||
        seenEdgeIds.has(e.id) ||
        !seenNodeIds.has(e.source) ||
        !seenNodeIds.has(e.target) ||
        e.source === e.target
      ) {
        continue;
      }
      seenEdgeIds.add(e.id);
      edges.push({
        id: e.id,
        source: e.source,
        target: e.target,
        relationTypeId: validRelIds.has(e.relationTypeId) ? e.relationTypeId : fallbackRelId,
        label: typeof e.label === "string" ? e.label : undefined,
        note: typeof e.note === "string" ? e.note : "",
        directed: typeof e.directed === "boolean" ? e.directed : undefined,
        createdAt: typeof e.createdAt === "string" ? e.createdAt : now,
      });
    }
  }

  return {
    id: typeof raw.id === "string" && raw.id.trim() ? raw.id : `board_${Date.now()}`,
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "Tablero sin nombre",
    description: typeof raw.description === "string" ? raw.description : "",
    nodes,
    edges,
    tags,
    relationTypes: safeRelationTypes,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
  };
}

function isValidWorkspaceDocument(data: unknown): data is WorkspaceDocument {
  if (!data || typeof data !== "object") return false;
  const candidate = data as Partial<WorkspaceDocument>;
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.activeBoardId === "string" &&
    Array.isArray(candidate.boards) &&
    candidate.boards.length > 0
  );
}

export function isValidBoard(data: unknown): data is Board {
  if (!data || typeof data !== "object") return false;
  const candidate = data as Partial<Board>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    Array.isArray(candidate.nodes) &&
    Array.isArray(candidate.edges) &&
    Array.isArray(candidate.tags) &&
    Array.isArray(candidate.relationTypes)
  );
}

interface RawCanvasNode {
  id?: unknown;
  type?: unknown;
  text?: unknown;
  file?: unknown;
  url?: unknown;
  label?: unknown;
  x?: unknown;
  y?: unknown;
  color?: unknown;
}

interface RawCanvasEdge {
  id?: unknown;
  fromNode?: unknown;
  toNode?: unknown;
  toEnd?: unknown;
  color?: unknown;
  label?: unknown;
}

function isObsidianCanvasData(data: unknown): data is { nodes: RawCanvasNode[]; edges?: RawCanvasEdge[] } {
  if (!data || typeof data !== "object") return false;
  const candidate = data as { nodes?: unknown; edges?: unknown };
  if (!Array.isArray(candidate.nodes)) return false;
  if (candidate.edges !== undefined && !Array.isArray(candidate.edges)) return false;

  const hasCanvasNode = candidate.nodes.some((n) => {
    if (!n || typeof n !== "object") return false;
    const node = n as RawCanvasNode;
    return (
      typeof node.x === "number" &&
      typeof node.y === "number" &&
      (typeof node.text === "string" ||
        typeof node.file === "string" ||
        typeof node.url === "string" ||
        node.type === "text" ||
        node.type === "file" ||
        node.type === "link" ||
        node.type === "group")
    );
  });

  const hasCanvasEdge =
    Array.isArray(candidate.edges) &&
    candidate.edges.some((e) => {
      if (!e || typeof e !== "object") return false;
      const edge = e as RawCanvasEdge;
      return typeof edge.fromNode === "string" && typeof edge.toNode === "string";
    });

  return hasCanvasNode || hasCanvasEdge || (candidate.nodes.length === 0 && Array.isArray(candidate.edges));
}

function normalizeObsidianColor(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (trimmed in OBSIDIAN_PRESET_COLORS) {
    return OBSIDIAN_PRESET_COLORS[trimmed];
  }
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function parseObsidianCanvasToBoard(
  data: { nodes: RawCanvasNode[]; edges?: RawCanvasEdge[] },
  sourceFilename?: string
): Board {
  const now = new Date().toISOString();
  const relationTypes: RelationType[] = structuredClone(DEFAULT_RELATION_TYPES);
  const relByLabel = new Map(relationTypes.map((r) => [r.label.toLowerCase(), r]));
  const tagByName = new Map<string, TagDefinition>();
  const tags: TagDefinition[] = [];
  const nodes: IdeaNode[] = [];

  const ensureTag = (rawName: string, colorHint?: string): string => {
    const clean = rawName.replace(/^#/, "").replace(/-/g, " ").trim();
    const key = clean.toLowerCase();
    const existing = tagByName.get(key);
    if (existing) return existing.id;
    const tag: TagDefinition = {
      id: createId("tag"),
      name: clean,
      color: colorHint ?? "#8b5cf6",
    };
    tagByName.set(key, tag);
    tags.push(tag);
    return tag.id;
  };

  for (const rawNode of data.nodes) {
    if (!rawNode || typeof rawNode.id !== "string") continue;
    const x = typeof rawNode.x === "number" && Number.isFinite(rawNode.x) ? Math.round(rawNode.x) : 0;
    const y = typeof rawNode.y === "number" && Number.isFinite(rawNode.y) ? Math.round(rawNode.y) : 0;
    const color = normalizeObsidianColor(rawNode.color);

    let title = "Idea importada";
    let notes = "";
    let featured = false;
    const tagIds: string[] = [];

    if (rawNode.type === "file" && typeof rawNode.file === "string") {
      const basename = rawNode.file.split(/[\\/]/).pop() ?? rawNode.file;
      title = basename.replace(/\.md$/i, "").trim() || rawNode.file;
      notes = `Archivo Obsidian: \`${rawNode.file}\``;
    } else if (rawNode.type === "link" && typeof rawNode.url === "string") {
      try {
        title = new URL(rawNode.url).hostname.replace(/^www\./, "");
      } catch {
        title = rawNode.url.slice(0, 40);
      }
      notes = rawNode.url;
    } else if (rawNode.type === "group") {
      if (typeof rawNode.label !== "string" || !rawNode.label.trim()) {
        continue; // Skip unlabeled Obsidian group boxes
      }
      title = rawNode.label.trim();
      featured = true;
    } else if (typeof rawNode.text === "string") {
      const rawLines = rawNode.text.trim().split(/\r?\n/);
      const firstLine = (rawLines[0] ?? "").trim();
      const headingMatch = firstLine.match(/^#{1,6}\s+(.+)$/);
      if (headingMatch) {
        const headingText = headingMatch[1].trim();
        if (headingText.startsWith("★ ")) {
          featured = true;
          title = headingText.slice(2).trim();
        } else {
          title = headingText;
        }
        rawLines.shift();
      } else if (firstLine) {
        title = firstLine.slice(0, 72);
        rawLines.shift();
      }

      // Extract trailing hashtag-only line (e.g. "#Economía #Balance") into Brainstorm Connected tags
      const remaining = rawLines.join("\n").trim().split(/\r?\n/);
      const lastLine = remaining[remaining.length - 1]?.trim() ?? "";
      if (lastLine && /^(#[\p{L}\p{N}_-]+(\s+|$))+$/u.test(lastLine)) {
        const found = lastLine.match(/#[\p{L}\p{N}_-]+/gu) ?? [];
        for (const token of found) {
          tagIds.push(ensureTag(token, color));
        }
        remaining.pop();
      }

      notes = remaining.join("\n").trim();
    }

    nodes.push({
      id: rawNode.id,
      title: title || "Idea importada",
      notes,
      tagIds,
      status: "idea",
      color: tagIds.length === 0 ? color : undefined,
      featured,
      canvasPos: { x, y },
      graphPos: { x: Math.round(x * 0.55), y: Math.round(y * 0.55) },
      pinned: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  const edges: IdeaEdge[] = [];
  for (const rawEdge of data.edges ?? []) {
    if (
      !rawEdge ||
      typeof rawEdge.fromNode !== "string" ||
      typeof rawEdge.toNode !== "string" ||
      rawEdge.fromNode === rawEdge.toNode
    ) {
      continue;
    }

    const labelText = typeof rawEdge.label === "string" ? rawEdge.label.trim() : "";
    const edgeColor = normalizeObsidianColor(rawEdge.color);
    const isDirected = rawEdge.toEnd !== "none";

    let relId = relationTypes[0].id;
    if (labelText) {
      const matched = relByLabel.get(labelText.toLowerCase());
      if (matched) {
        relId = matched.id;
      } else {
        const customRel: RelationType = {
          id: createId("rel"),
          label: labelText,
          color: edgeColor ?? "#818cf8",
          lineStyle: "solid",
          directed: isDirected,
        };
        relationTypes.push(customRel);
        relByLabel.set(labelText.toLowerCase(), customRel);
        relId = customRel.id;
      }
    }

    edges.push({
      id: typeof rawEdge.id === "string" ? rawEdge.id : createId("edge"),
      source: rawEdge.fromNode,
      target: rawEdge.toNode,
      relationTypeId: relId,
      directed: isDirected,
      note: "",
      createdAt: now,
    });
  }

  const cleanName = sourceFilename
    ? sourceFilename.replace(/\.(canvas|json)$/i, "").replace(/[-_]+/g, " ").trim()
    : "Canvas de Obsidian";

  return sanitizeBoard({
    id: createId("board"),
    name: cleanName || "Canvas de Obsidian",
    description: "Importado desde formato Obsidian JSON Canvas (.canvas).",
    nodes,
    edges,
    tags,
    relationTypes,
    createdAt: now,
    updatedAt: now,
  });
}

class LocalWorkspaceRepository implements WorkspaceRepository {
  async load(): Promise<WorkspaceDocument | null> {
    if (typeof window === "undefined") return null;

    if ("indexedDB" in window) {
      try {
        const db = await openDatabase();
        const result = await new Promise<unknown>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, "readonly");
          const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        db.close();
        if (isValidWorkspaceDocument(result)) {
          return {
            ...result,
            boards: result.boards.map((b) => sanitizeBoard(b)),
          };
        }
      } catch {
        // Fallback to localStorage below
      }
    }

    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!isValidWorkspaceDocument(parsed)) return null;
      return {
        ...parsed,
        boards: parsed.boards.map((b) => sanitizeBoard(b)),
      };
    } catch {
      return null;
    }
  }

  async save(doc: WorkspaceDocument): Promise<void> {
    if (typeof window === "undefined") return;

    if ("indexedDB" in window) {
      try {
        const db = await openDatabase();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, "readwrite");
          tx.objectStore(STORE_NAME).put(doc, RECORD_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        db.close();
        return;
      } catch {
        // Fallback to localStorage below
      }
    }

    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(doc));
    } catch {
      // Storage quota exceeded or unavailable; fail gracefully
    }
  }
}

export const workspaceRepository: WorkspaceRepository = new LocalWorkspaceRepository();

export function exportBoardAsJson(board: Board): void {
  const payload = JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      board,
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = board.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "");
  a.href = url;
  a.download = `${slug || "tablero"}.brainstorm.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Parses either a Brainstorm Connected `.json` export OR a standard Obsidian JSON Canvas `.canvas` file.
 */
export function parseImportedBoardJson(raw: string, sourceFilename?: string): Board | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    if ("board" in parsed && isValidBoard((parsed as { board: unknown }).board)) {
      return sanitizeBoard((parsed as { board: Board }).board);
    }
    if (isValidBoard(parsed)) {
      return sanitizeBoard(parsed);
    }
    if (isObsidianCanvasData(parsed)) {
      return parseObsidianCanvasToBoard(parsed, sourceFilename);
    }
    return null;
  } catch {
    return null;
  }
}
