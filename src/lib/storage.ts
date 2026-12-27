import type { Board, WorkspaceDocument } from "@/types/graph";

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
          return result;
        }
      } catch {
        // Fallback to localStorage below
      }
    }

    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return isValidWorkspaceDocument(parsed) ? parsed : null;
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
      return (parsed as { board: Board }).board;
    }
    if (isValidBoard(parsed)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
