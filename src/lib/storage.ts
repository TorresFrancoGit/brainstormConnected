import type { Board, IdeaEdge, IdeaNode, WorkspaceDocument } from "@/types/graph";
import { DEFAULT_RELATION_TYPES } from "./seed-data";

const DB_NAME = "brainstorm-connected-db";
const STORE_NAME = "workspace";
const RECORD_KEY = "workspace:v1";
const LOCAL_STORAGE_KEY = "brainstorm-connected:v1";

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

export function parseImportedBoardJson(raw: string): Board | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    if ("board" in parsed && isValidBoard((parsed as { board: unknown }).board)) {
      return sanitizeBoard((parsed as { board: Board }).board);
    }
    if (isValidBoard(parsed)) {
      return sanitizeBoard(parsed);
    }
    return null;
  } catch {
    return null;
  }
}
