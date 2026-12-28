"use client";

import { create } from "zustand";
import type {
  Board,
  FilterState,
  IdeaEdge,
  IdeaNode,
  LineStyle,
  NodeStatus,
  PhysicsSettings,
  Point,
  RelationType,
  TagDefinition,
  ViewMode,
} from "@/types/graph";
import {
  computeAutoCanvasLayout,
  createId,
  extractWikiLinks,
  filterBoard,
} from "@/lib/graph-utils";
import { createBlankBoard, createInitialWorkspace } from "@/lib/seed-data";
import { liveGraphPositions } from "@/lib/live-graph-positions";
import { sanitizeBoard, workspaceRepository } from "@/lib/storage";

const MAX_HISTORY = 40;
const HISTORY_COALESCE_MS = 900;

const DEFAULT_PHYSICS: PhysicsSettings = {
  paused: false,
  chargeStrength: -520,
  linkDistance: 175,
  centerStrength: 0.05,
  centralityStrength: 0.65,
  collisionPadding: 28,
  showLabels: "auto",
  showEdgeLabels: "auto",
};

const DEFAULT_FILTERS: FilterState = {
  search: "",
  tagIds: [],
  relationTypeIds: [],
  onlyOrphans: false,
  onlyPinned: false,
  onlyFeatured: false,
  focusMode: false,
  focusDepth: 1,
  impactDirection: "both",
};

interface AddNodeInput {
  title: string;
  notes?: string;
  tagIds?: string[];
  status?: NodeStatus;
  featured?: boolean;
  canvasPos?: Point;
  graphPos?: Point;
  pinned?: boolean;
  connectFromId?: string;
  connectToId?: string;
  relationTypeId?: string;
  autoFocusTitle?: boolean;
}

interface WorkspaceState {
  hydrated: boolean;
  boards: Board[];
  activeBoardId: string;
  sharedPreviewBoard: Board | null;
  viewMode: ViewMode;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  hoveredNodeId: string | null;
  defaultRelationTypeId: string;
  connectMode: boolean;
  physics: PhysicsSettings;
  filters: FilterState;
  past: Board[];
  future: Board[];
  toast: string | null;
  focusRequestCounter: number;
  focusRequestNodeId: string | null;
  titleFocusCounter: number;
  titleFocusNodeId: string | null;
  reheatCounter: number;
  compactCards: boolean;
  showMiniMap: boolean;

  // Lifecycle
  hydrate: () => Promise<void>;
  showToast: (message: string) => void;

  // Board management
  selectBoard: (boardId: string) => void;
  createBoard: (name: string, description?: string) => void;
  renameBoard: (boardId: string, name: string, description?: string) => void;
  deleteBoard: (boardId: string) => void;
  importBoard: (board: Board) => void;
  restoreDemoBoards: () => void;
  openSharedPreview: (board: Board) => void;
  saveSharedPreviewToWorkspace: () => void;
  exitSharedPreview: () => void;

  // View & UI
  setViewMode: (mode: ViewMode) => void;
  selectNode: (nodeId: string | null, panTo?: boolean, ensureVisible?: boolean) => void;
  selectEdge: (edgeId: string | null) => void;
  clearSelection: () => void;
  setHoveredNode: (nodeId: string | null) => void;
  setDefaultRelationType: (relationTypeId: string) => void;
  setConnectMode: (enabled: boolean) => void;
  updatePhysics: (partial: Partial<PhysicsSettings>) => void;
  reheatGraph: () => void;
  setCompactCards: (compact: boolean) => void;
  setShowMiniMap: (show: boolean) => void;
  updateFilters: (partial: Partial<FilterState>) => void;
  resetFilters: () => void;

  // Nodes
  addNode: (input: AddNodeInput) => IdeaNode;
  updateNode: (
    nodeId: string,
    patch: Partial<
      Pick<IdeaNode, "title" | "notes" | "tagIds" | "status" | "color" | "pinned" | "featured">
    >,
    coalesceKey?: string
  ) => void;
  deleteNode: (nodeId: string) => void;
  togglePinNode: (nodeId: string) => void;
  toggleFeaturedNode: (nodeId: string) => void;
  setAllNodesPinned: (pinned: boolean) => void;
  updateNodeCanvasPosition: (nodeId: string, pos: Point, recordHistory?: boolean) => void;
  updateNodeGraphPosition: (nodeId: string, pos: Point, pinned?: boolean) => void;
  batchUpdateGraphPositions: (positions: Map<string, Point>) => void;
  syncWikiLinksForNode: (nodeId: string) => number;

  // Layout helpers
  syncGraphToCanvas: () => void;
  autoArrangeCanvas: () => void;

  // Edges
  addEdge: (
    source: string,
    target: string,
    relationTypeId?: string,
    note?: string
  ) => IdeaEdge | null;
  updateEdge: (
    edgeId: string,
    patch: Partial<Pick<IdeaEdge, "relationTypeId" | "label" | "note" | "directed">>,
    coalesceKey?: string
  ) => void;
  swapEdgeDirection: (edgeId: string) => void;
  deleteEdge: (edgeId: string) => void;

  // Tags & Relation types
  addTag: (name: string, color: string) => TagDefinition;
  updateTag: (tagId: string, patch: Partial<Pick<TagDefinition, "name" | "color">>) => void;
  deleteTag: (tagId: string) => void;
  addRelationType: (input: {
    label: string;
    color: string;
    lineStyle: LineStyle;
    directed: boolean;
    description?: string;
  }) => RelationType;
  updateRelationType: (
    relId: string,
    patch: Partial<Pick<RelationType, "label" | "color" | "lineStyle" | "directed" | "description">>
  ) => void;
  deleteRelationType: (relId: string) => void;

  // History
  undo: () => void;
  redo: () => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let lastHistoryKey: string | null = null;
let lastHistoryTime = 0;

function resetCoalesceWindow() {
  lastHistoryKey = null;
  lastHistoryTime = 0;
}

function schedulePersist(boards: Board[], activeBoardId: string) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void workspaceRepository.save({
      schemaVersion: 1,
      activeBoardId,
      boards,
    });
  }, 320);
}

function getActiveBoard(state: {
  boards: Board[];
  activeBoardId: string;
  sharedPreviewBoard?: Board | null;
}): Board {
  if (state.sharedPreviewBoard) return state.sharedPreviewBoard;
  return state.boards.find((b) => b.id === state.activeBoardId) ?? state.boards[0];
}

function pickDefaultRelId(board: Board, preferred?: string): string {
  if (preferred && board.relationTypes.some((r) => r.id === preferred)) {
    return preferred;
  }
  return (
    board.relationTypes.find((r) => r.id === "rel_affects")?.id ??
    board.relationTypes[0]?.id ??
    "rel_related"
  );
}

function replaceActiveBoard(
  state: WorkspaceState,
  updater: (board: Board) => Board,
  recordHistory = true,
  coalesceKey?: string
): Partial<WorkspaceState> {
  const current = getActiveBoard(state);
  const nextBoard = {
    ...updater(current),
    updatedAt: new Date().toISOString(),
  };

  // Shared preview mode stays 100% isolated in memory and NEVER mutates IndexedDB/localStorage!
  if (state.sharedPreviewBoard) {
    if (!recordHistory) {
      return { sharedPreviewBoard: nextBoard };
    }
    const now = Date.now();
    if (coalesceKey && lastHistoryKey === coalesceKey && now - lastHistoryTime < HISTORY_COALESCE_MS) {
      lastHistoryTime = now;
      return { sharedPreviewBoard: nextBoard, future: [] };
    }
    lastHistoryKey = coalesceKey ?? null;
    lastHistoryTime = now;
    const nextPast = [...state.past, structuredClone(current)].slice(-MAX_HISTORY);
    return {
      sharedPreviewBoard: nextBoard,
      past: nextPast,
      future: [],
    };
  }

  const nextBoards = state.boards.map((b) => (b.id === current.id ? nextBoard : b));
  schedulePersist(nextBoards, state.activeBoardId);

  if (!recordHistory) {
    return { boards: nextBoards };
  }

  const now = Date.now();
  if (coalesceKey && lastHistoryKey === coalesceKey && now - lastHistoryTime < HISTORY_COALESCE_MS) {
    lastHistoryTime = now;
    return { boards: nextBoards, future: [] };
  }

  lastHistoryKey = coalesceKey ?? null;
  lastHistoryTime = now;
  const nextPast = [...state.past, structuredClone(current)].slice(-MAX_HISTORY);
  return {
    boards: nextBoards,
    past: nextPast,
    future: [],
  };
}

const initialSeed = createInitialWorkspace();

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  hydrated: false,
  boards: initialSeed.boards,
  activeBoardId: initialSeed.activeBoardId,
  sharedPreviewBoard: null,
  viewMode: "graph",
  selectedNodeId: null,
  selectedEdgeId: null,
  hoveredNodeId: null,
  defaultRelationTypeId: pickDefaultRelId(initialSeed.boards[0]),
  connectMode: false,
  physics: DEFAULT_PHYSICS,
  filters: DEFAULT_FILTERS,
  past: [],
  future: [],
  toast: null,
  focusRequestCounter: 0,
  focusRequestNodeId: null,
  titleFocusCounter: 0,
  titleFocusNodeId: null,
  reheatCounter: 0,
  compactCards: false,
  showMiniMap: true,

  hydrate: async () => {
    if (get().hydrated) return;
    const saved = await workspaceRepository.load();
    if (saved && saved.boards.length > 0) {
      const validActive = saved.boards.some((b) => b.id === saved.activeBoardId)
        ? saved.activeBoardId
        : saved.boards[0].id;
      const activeBoard = saved.boards.find((b) => b.id === validActive) ?? saved.boards[0];
      set({
        hydrated: true,
        boards: saved.boards,
        activeBoardId: validActive,
        defaultRelationTypeId: pickDefaultRelId(activeBoard, get().defaultRelationTypeId),
      });
    } else {
      set({ hydrated: true });
      schedulePersist(get().boards, get().activeBoardId);
    }
  },

  showToast: (message: string) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: message });
    toastTimer = setTimeout(() => {
      set({ toast: null });
    }, 2600);
  },

  selectBoard: (boardId) => {
    const board = get().boards.find((b) => b.id === boardId);
    if (!board) return;
    resetCoalesceWindow();
    schedulePersist(get().boards, boardId);
    set({
      activeBoardId: boardId,
      sharedPreviewBoard: null,
      selectedNodeId: null,
      selectedEdgeId: null,
      hoveredNodeId: null,
      connectMode: false,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
      defaultRelationTypeId: pickDefaultRelId(board),
    });
  },

  createBoard: (name, description = "") => {
    resetCoalesceWindow();
    const board = createBlankBoard(name, description);
    const nextBoards = [...get().boards, board];
    schedulePersist(nextBoards, board.id);
    set({
      boards: nextBoards,
      activeBoardId: board.id,
      sharedPreviewBoard: null,
      selectedNodeId: board.nodes[0]?.id ?? null,
      selectedEdgeId: null,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
      defaultRelationTypeId: pickDefaultRelId(board),
    });
    get().showToast(`Tablero "${board.name}" creado`);
  },

  renameBoard: (boardId, name, description) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const shared = get().sharedPreviewBoard;
    if (shared && shared.id === boardId) {
      set({
        sharedPreviewBoard: {
          ...shared,
          name: trimmed,
          description: description !== undefined ? description : shared.description,
          updatedAt: new Date().toISOString(),
        },
      });
      return;
    }
    const nextBoards = get().boards.map((b) =>
      b.id === boardId
        ? {
            ...b,
            name: trimmed,
            description: description !== undefined ? description : b.description,
            updatedAt: new Date().toISOString(),
          }
        : b
    );
    schedulePersist(nextBoards, get().activeBoardId);
    set({ boards: nextBoards });
  },

  deleteBoard: (boardId) => {
    const { boards, activeBoardId } = get();
    if (boards.length <= 1) {
      get().showToast("Debe quedar al menos un tablero activo");
      return;
    }
    resetCoalesceWindow();
    const nextBoards = boards.filter((b) => b.id !== boardId);
    const nextActive = activeBoardId === boardId ? nextBoards[0].id : activeBoardId;
    const nextActiveBoard = nextBoards.find((b) => b.id === nextActive) ?? nextBoards[0];
    schedulePersist(nextBoards, nextActive);
    set({
      boards: nextBoards,
      activeBoardId: nextActive,
      selectedNodeId: null,
      selectedEdgeId: null,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
      defaultRelationTypeId: pickDefaultRelId(nextActiveBoard),
    });
    get().showToast("Tablero eliminado");
  },

  importBoard: (incoming) => {
    resetCoalesceWindow();
    const now = new Date().toISOString();
    const sanitized = sanitizeBoard(incoming);
    const cloned: Board = {
      ...sanitized,
      id: createId("board"),
      updatedAt: now,
    };
    const nextBoards = [...get().boards, cloned];
    schedulePersist(nextBoards, cloned.id);
    set({
      boards: nextBoards,
      activeBoardId: cloned.id,
      sharedPreviewBoard: null,
      selectedNodeId: null,
      selectedEdgeId: null,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
      defaultRelationTypeId: pickDefaultRelId(cloned),
    });
    get().showToast(`Importado "${cloned.name}"`);
  },

  /**
   * Restores the initial example boards safely WITHOUT deleting user-created custom boards.
   */
  restoreDemoBoards: () => {
    resetCoalesceWindow();
    const fresh = createInitialWorkspace();
    const demoIds = new Set(fresh.boards.map((b) => b.id));
    const userBoards = get().boards.filter((b) => !demoIds.has(b.id));
    const nextBoards = [...fresh.boards, ...userBoards];
    const nextActive = fresh.boards[0].id;
    schedulePersist(nextBoards, nextActive);
    set({
      boards: nextBoards,
      activeBoardId: nextActive,
      sharedPreviewBoard: null,
      selectedNodeId: null,
      selectedEdgeId: null,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
      defaultRelationTypeId: pickDefaultRelId(fresh.boards[0]),
    });
    get().showToast(
      userBoards.length > 0
        ? "Ejemplos restaurados (tus tableros propios se conservaron)"
        : "Ejemplos iniciales restaurados"
    );
  },

  openSharedPreview: (board) => {
    resetCoalesceWindow();
    const sanitized = sanitizeBoard(board);
    set({
      sharedPreviewBoard: sanitized,
      selectedNodeId: null,
      selectedEdgeId: null,
      hoveredNodeId: null,
      connectMode: false,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
      defaultRelationTypeId: pickDefaultRelId(sanitized),
    });
  },

  saveSharedPreviewToWorkspace: () => {
    const shared = get().sharedPreviewBoard;
    if (!shared) return;
    resetCoalesceWindow();
    const now = new Date().toISOString();
    const existingNames = new Set(get().boards.map((b) => b.name.toLowerCase()));
    const copyName = existingNames.has(shared.name.toLowerCase())
      ? `${shared.name} (Copia)`
      : shared.name;
    const savedBoard: Board = {
      ...structuredClone(shared),
      id: createId("board"),
      name: copyName,
      createdAt: now,
      updatedAt: now,
    };
    const nextBoards = [...get().boards, savedBoard];
    schedulePersist(nextBoards, savedBoard.id);
    set({
      boards: nextBoards,
      activeBoardId: savedBoard.id,
      sharedPreviewBoard: null,
      selectedNodeId: null,
      selectedEdgeId: null,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
      defaultRelationTypeId: pickDefaultRelId(savedBoard),
    });
    get().showToast(`Copia "${savedBoard.name}" guardada en tus tableros`);
  },

  exitSharedPreview: () => {
    resetCoalesceWindow();
    const { boards, activeBoardId } = get();
    const ownActive = boards.find((b) => b.id === activeBoardId) ?? boards[0];
    set({
      sharedPreviewBoard: null,
      selectedNodeId: null,
      selectedEdgeId: null,
      hoveredNodeId: null,
      connectMode: false,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
      defaultRelationTypeId: pickDefaultRelId(ownActive),
    });
    get().showToast("Volviste a tus tableros");
  },

  setViewMode: (viewMode) => set({ viewMode, connectMode: false }),

  selectNode: (nodeId, panTo = false, ensureVisible = false) => {
    let clearedFilters = false;
    let nextFilters = get().filters;

    if (nodeId && ensureVisible) {
      const board = getActiveBoard(get());
      const { visibleNodeIds } = filterBoard(board, nextFilters);
      if (!visibleNodeIds.has(nodeId)) {
        nextFilters = {
          ...DEFAULT_FILTERS,
          focusMode: nextFilters.focusMode,
          focusDepth: nextFilters.focusDepth,
          impactDirection: nextFilters.impactDirection,
        };
        clearedFilters = true;
      }
    }

    set((state) => ({
      selectedNodeId: nodeId,
      selectedEdgeId: null,
      filters: clearedFilters ? nextFilters : state.filters,
      focusRequestCounter: panTo && nodeId ? state.focusRequestCounter + 1 : state.focusRequestCounter,
      focusRequestNodeId: panTo && nodeId ? nodeId : state.focusRequestNodeId,
    }));

    if (clearedFilters) {
      get().showToast("Filtros limpiados para mostrar la idea seleccionada");
    }
  },

  selectEdge: (edgeId) => set({ selectedEdgeId: edgeId, selectedNodeId: null }),

  clearSelection: () => set({ selectedNodeId: null, selectedEdgeId: null }),

  setHoveredNode: (hoveredNodeId) => set({ hoveredNodeId }),

  setDefaultRelationType: (defaultRelationTypeId) => set({ defaultRelationTypeId }),

  setConnectMode: (connectMode) => set({ connectMode }),

  updatePhysics: (partial) =>
    set((state) => ({ physics: { ...state.physics, ...partial } })),

  reheatGraph: () =>
    set((state) => ({
      physics: { ...state.physics, paused: false },
      reheatCounter: state.reheatCounter + 1,
    })),

  setCompactCards: (compactCards) => set({ compactCards }),

  setShowMiniMap: (showMiniMap) => set({ showMiniMap }),

  updateFilters: (partial) =>
    set((state) => ({ filters: { ...state.filters, ...partial } })),

  resetFilters: () => set({ filters: DEFAULT_FILTERS }),

  addNode: (input) => {
    const now = new Date().toISOString();
    const state = get();
    const board = getActiveBoard(state);
    const offset = board.nodes.length * 28;
    const defaultPos = {
      x: Math.round(((offset % 280) - 140) + (Math.random() - 0.5) * 60),
      y: Math.round((((offset * 1.4) % 220) - 110) + (Math.random() - 0.5) * 60),
    };

    const newNode: IdeaNode = {
      id: createId("node"),
      title: input.title.trim() || "Nueva idea",
      notes: input.notes ?? "",
      tagIds: input.tagIds ?? [],
      status: input.status ?? "idea",
      featured: input.featured ?? false,
      canvasPos: input.canvasPos ?? defaultPos,
      graphPos: input.graphPos ?? defaultPos,
      pinned: input.pinned ?? false,
      createdAt: now,
      updatedAt: now,
    };

    const relId = pickDefaultRelId(board, input.relationTypeId ?? state.defaultRelationTypeId);
    const extraEdges: IdeaEdge[] = [];
    if (input.connectFromId && board.nodes.some((n) => n.id === input.connectFromId)) {
      extraEdges.push({
        id: createId("edge"),
        source: input.connectFromId,
        target: newNode.id,
        relationTypeId: relId,
        createdAt: now,
      });
    }
    if (input.connectToId && board.nodes.some((n) => n.id === input.connectToId)) {
      extraEdges.push({
        id: createId("edge"),
        source: newNode.id,
        target: input.connectToId,
        relationTypeId: relId,
        createdAt: now,
      });
    }

    // Check if active filters would hide the freshly created node
    const candidateBoard: Board = {
      ...board,
      nodes: [...board.nodes, newNode],
      edges: extraEdges.length > 0 ? [...board.edges, ...extraEdges] : board.edges,
    };
    const { visibleNodeIds } = filterBoard(candidateBoard, state.filters);
    const needResetFilters = !visibleNodeIds.has(newNode.id);

    set((prev) => ({
      ...replaceActiveBoard(prev, () => candidateBoard),
      selectedNodeId: newNode.id,
      selectedEdgeId: null,
      filters: needResetFilters
        ? {
            ...DEFAULT_FILTERS,
            focusMode: prev.filters.focusMode,
            focusDepth: prev.filters.focusDepth,
            impactDirection: prev.filters.impactDirection,
          }
        : prev.filters,
      titleFocusCounter: input.autoFocusTitle
        ? prev.titleFocusCounter + 1
        : prev.titleFocusCounter,
      titleFocusNodeId: input.autoFocusTitle ? newNode.id : prev.titleFocusNodeId,
    }));

    return newNode;
  },

  updateNode: (nodeId, patch, coalesceKey) => {
    const now = new Date().toISOString();
    set((state) =>
      replaceActiveBoard(
        state,
        (b) => ({
          ...b,
          nodes: b.nodes.map((n) =>
            n.id === nodeId ? { ...n, ...patch, updatedAt: now } : n
          ),
        }),
        true,
        coalesceKey
      )
    );
  },

  deleteNode: (nodeId) => {
    set((state) => ({
      ...replaceActiveBoard(state, (b) => ({
        ...b,
        nodes: b.nodes.filter((n) => n.id !== nodeId),
        edges: b.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      })),
      selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
    }));
    get().showToast("Idea eliminada");
  },

  togglePinNode: (nodeId) => {
    set((state) =>
      replaceActiveBoard(
        state,
        (b) => ({
          ...b,
          nodes: b.nodes.map((n) =>
            n.id === nodeId ? { ...n, pinned: !n.pinned } : n
          ),
        }),
        false
      )
    );
  },

  toggleFeaturedNode: (nodeId) => {
    const board = getActiveBoard(get());
    const target = board.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const nextFeatured = !target.featured;
    set((state) => ({
      ...replaceActiveBoard(state, (b) => ({
        ...b,
        nodes: b.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                featured: nextFeatured,
                // If featuring a node that was pinned far away, unpin it so it glides cleanly to the center
                pinned: nextFeatured ? false : n.pinned,
              }
            : n
        ),
      })),
      reheatCounter: state.reheatCounter + 1,
    }));
    get().showToast(
      nextFeatured
        ? `"${target.title}" destacada en el centro del grafo`
        : `"${target.title}" quitada de nodos centrales`
    );
  },

  setAllNodesPinned: (pinned) => {
    set((state) =>
      replaceActiveBoard(
        state,
        (b) => ({
          ...b,
          nodes: b.nodes.map((n) => ({ ...n, pinned })),
        }),
        false
      )
    );
    get().showToast(pinned ? "Todos los nodos fijados" : "Todos los nodos liberados");
  },

  updateNodeCanvasPosition: (nodeId, pos, recordHistory = false) => {
    set((state) =>
      replaceActiveBoard(
        state,
        (b) => ({
          ...b,
          nodes: b.nodes.map((n) =>
            n.id === nodeId ? { ...n, canvasPos: { x: Math.round(pos.x), y: Math.round(pos.y) } } : n
          ),
        }),
        recordHistory
      )
    );
  },

  updateNodeGraphPosition: (nodeId, pos, pinned) => {
    set((state) =>
      replaceActiveBoard(
        state,
        (b) => ({
          ...b,
          nodes: b.nodes.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  graphPos: { x: Math.round(pos.x), y: Math.round(pos.y) },
                  pinned: pinned !== undefined ? pinned : n.pinned,
                }
              : n
          ),
        }),
        false
      )
    );
  },

  batchUpdateGraphPositions: (positions) => {
    if (positions.size === 0) return;
    set((state) =>
      replaceActiveBoard(
        state,
        (b) => ({
          ...b,
          nodes: b.nodes.map((n) => {
            const p = positions.get(n.id);
            return p ? { ...n, graphPos: { x: Math.round(p.x), y: Math.round(p.y) } } : n;
          }),
        }),
        false
      )
    );
  },

  syncWikiLinksForNode: (nodeId) => {
    const state = get();
    const board = getActiveBoard(state);
    const node = board.nodes.find((n) => n.id === nodeId);
    if (!node) return 0;

    const mentioned = extractWikiLinks(node.notes);
    if (mentioned.length === 0) return 0;

    const titleMap = new Map(board.nodes.map((n) => [n.title.toLowerCase(), n]));
    const relatedRelId =
      board.relationTypes.find((r) => r.id === "rel_related")?.id ??
      pickDefaultRelId(board, state.defaultRelationTypeId);

    const newEdges: IdeaEdge[] = [];
    const now = new Date().toISOString();

    for (const rawTitle of mentioned) {
      const target = titleMap.get(rawTitle.toLowerCase());
      if (!target || target.id === nodeId) continue;

      const alreadyConnected = board.edges.some(
        (e) =>
          (e.source === nodeId && e.target === target.id) ||
          (e.source === target.id && e.target === nodeId)
      );
      if (alreadyConnected) continue;

      newEdges.push({
        id: createId("edge"),
        source: nodeId,
        target: target.id,
        relationTypeId: relatedRelId,
        createdAt: now,
      });
    }

    if (newEdges.length > 0) {
      set((prev) =>
        replaceActiveBoard(prev, (b) => ({
          ...b,
          edges: [...b.edges, ...newEdges],
        }))
      );
      get().showToast(
        newEdges.length === 1
          ? "1 mención [[…]] conectada al grafo"
          : `${newEdges.length} menciones [[…]] conectadas al grafo`
      );
    }
    return newEdges.length;
  },

  syncGraphToCanvas: () => {
    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        nodes: b.nodes.map((n) => {
          const live = liveGraphPositions.get(n.id) ?? n.graphPos;
          return {
            ...n,
            graphPos: live ? { x: Math.round(live.x), y: Math.round(live.y) } : n.graphPos,
            canvasPos: live
              ? { x: Math.round(live.x * 1.85), y: Math.round(live.y * 1.55) }
              : n.canvasPos,
          };
        }),
      }))
    );
    get().showToast("Posiciones del Grafo copiadas al Lienzo");
  },

  autoArrangeCanvas: () => {
    set((state) =>
      replaceActiveBoard(state, (b) => {
        const layout = computeAutoCanvasLayout(b.nodes, b.edges);
        return {
          ...b,
          nodes: b.nodes.map((n) => ({
            ...n,
            canvasPos: layout.get(n.id) ?? n.canvasPos,
          })),
        };
      })
    );
    get().showToast("Tarjetas ordenadas automáticamente");
  },

  addEdge: (source, target, relationTypeId, note) => {
    if (source === target) return null;
    const state = get();
    const board = getActiveBoard(state);
    const relId = pickDefaultRelId(board, relationTypeId ?? state.defaultRelationTypeId);

    const duplicate = board.edges.find(
      (e) => e.source === source && e.target === target && e.relationTypeId === relId
    );
    if (duplicate) {
      set({ selectedEdgeId: duplicate.id, selectedNodeId: null });
      get().showToast("Esa conexión ya existe");
      return duplicate;
    }

    const edge: IdeaEdge = {
      id: createId("edge"),
      source,
      target,
      relationTypeId: relId,
      note: note ?? "",
      createdAt: new Date().toISOString(),
    };

    set((prev) => ({
      ...replaceActiveBoard(prev, (b) => ({
        ...b,
        edges: [...b.edges, edge],
      })),
      selectedEdgeId: edge.id,
      selectedNodeId: null,
    }));

    return edge;
  },

  updateEdge: (edgeId, patch, coalesceKey) => {
    set((state) =>
      replaceActiveBoard(
        state,
        (b) => ({
          ...b,
          edges: b.edges.map((e) => (e.id === edgeId ? { ...e, ...patch } : e)),
        }),
        true,
        coalesceKey
      )
    );
  },

  swapEdgeDirection: (edgeId) => {
    const board = getActiveBoard(get());
    const edge = board.edges.find((e) => e.id === edgeId);
    if (!edge) return;

    const wouldDuplicate = board.edges.some(
      (other) =>
        other.id !== edge.id &&
        other.source === edge.target &&
        other.target === edge.source &&
        other.relationTypeId === edge.relationTypeId
    );
    if (wouldDuplicate) {
      get().showToast("Ya existe una conexión igual en sentido contrario");
      return;
    }

    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        edges: b.edges.map((e) =>
          e.id === edgeId ? { ...e, source: e.target, target: e.source } : e
        ),
      }))
    );
  },

  deleteEdge: (edgeId) => {
    set((state) => ({
      ...replaceActiveBoard(state, (b) => ({
        ...b,
        edges: b.edges.filter((e) => e.id !== edgeId),
      })),
      selectedEdgeId: state.selectedEdgeId === edgeId ? null : state.selectedEdgeId,
    }));
    get().showToast("Conexión eliminada");
  },

  addTag: (name, color) => {
    const tag: TagDefinition = {
      id: createId("tag"),
      name: name.trim() || "Etiqueta",
      color,
    };
    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        tags: [...b.tags, tag],
      }))
    );
    get().showToast(`Etiqueta "${tag.name}" creada`);
    return tag;
  },

  updateTag: (tagId, patch) => {
    const nextPatch = {
      ...patch,
      ...(patch.name !== undefined ? { name: patch.name.trim() || "Etiqueta" } : {}),
    };
    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        tags: b.tags.map((t) => (t.id === tagId ? { ...t, ...nextPatch } : t)),
      }))
    );
    get().showToast("Etiqueta actualizada");
  },

  deleteTag: (tagId) => {
    const existing = getActiveBoard(get()).tags.find((t) => t.id === tagId);
    set((state) => ({
      ...replaceActiveBoard(state, (b) => ({
        ...b,
        tags: b.tags.filter((t) => t.id !== tagId),
        nodes: b.nodes.map((n) => ({
          ...n,
          tagIds: n.tagIds.filter((id) => id !== tagId),
        })),
      })),
      filters: {
        ...state.filters,
        tagIds: state.filters.tagIds.filter((id) => id !== tagId),
      },
    }));
    get().showToast(existing ? `Etiqueta "${existing.name}" eliminada` : "Etiqueta eliminada");
  },

  addRelationType: (input) => {
    const rel: RelationType = {
      id: createId("rel"),
      label: input.label.trim() || "Nueva relación",
      color: input.color,
      lineStyle: input.lineStyle,
      directed: input.directed,
      description: input.description?.trim(),
    };
    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        relationTypes: [...b.relationTypes, rel],
      }))
    );
    get().showToast(`Relación "${rel.label}" creada`);
    return rel;
  },

  updateRelationType: (relId, patch) => {
    const nextPatch = {
      ...patch,
      ...(patch.label !== undefined ? { label: patch.label.trim() || "Relación" } : {}),
      ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
    };
    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        relationTypes: b.relationTypes.map((r) =>
          r.id === relId ? { ...r, ...nextPatch } : r
        ),
      }))
    );
    get().showToast("Tipo de relación actualizado");
  },

  deleteRelationType: (relId) => {
    const board = getActiveBoard(get());
    if (board.relationTypes.length <= 1) {
      get().showToast("Debe quedar al menos un tipo de relación");
      return;
    }
    const existing = board.relationTypes.find((r) => r.id === relId);
    const fallbackId = board.relationTypes.find((r) => r.id !== relId)!.id;
    set((state) => ({
      ...replaceActiveBoard(state, (b) => ({
        ...b,
        relationTypes: b.relationTypes.filter((r) => r.id !== relId),
        edges: b.edges.map((e) =>
          e.relationTypeId === relId ? { ...e, relationTypeId: fallbackId } : e
        ),
      })),
      defaultRelationTypeId:
        state.defaultRelationTypeId === relId ? fallbackId : state.defaultRelationTypeId,
      filters: {
        ...state.filters,
        relationTypeIds: state.filters.relationTypeIds.filter((id) => id !== relId),
      },
    }));
    get().showToast(
      existing ? `Relación "${existing.label}" eliminada` : "Tipo de relación eliminado"
    );
  },

  undo: () => {
    const {
      past,
      future,
      boards,
      activeBoardId,
      sharedPreviewBoard,
      selectedNodeId,
      selectedEdgeId,
      defaultRelationTypeId,
    } = get();
    if (past.length === 0) return;
    resetCoalesceWindow();
    const previous = past[past.length - 1];
    const current = getActiveBoard({ boards, activeBoardId, sharedPreviewBoard });
    if (sharedPreviewBoard) {
      set({
        sharedPreviewBoard: previous,
        past: past.slice(0, -1),
        future: [structuredClone(current), ...future].slice(0, MAX_HISTORY),
        selectedNodeId:
          selectedNodeId && previous.nodes.some((n) => n.id === selectedNodeId)
            ? selectedNodeId
            : null,
        selectedEdgeId:
          selectedEdgeId && previous.edges.some((e) => e.id === selectedEdgeId)
            ? selectedEdgeId
            : null,
        defaultRelationTypeId: pickDefaultRelId(previous, defaultRelationTypeId),
      });
      return;
    }
    const nextBoards = boards.map((b) => (b.id === activeBoardId ? previous : b));
    schedulePersist(nextBoards, activeBoardId);
    set({
      boards: nextBoards,
      past: past.slice(0, -1),
      future: [structuredClone(current), ...future].slice(0, MAX_HISTORY),
      selectedNodeId:
        selectedNodeId && previous.nodes.some((n) => n.id === selectedNodeId)
          ? selectedNodeId
          : null,
      selectedEdgeId:
        selectedEdgeId && previous.edges.some((e) => e.id === selectedEdgeId)
          ? selectedEdgeId
          : null,
      defaultRelationTypeId: pickDefaultRelId(previous, defaultRelationTypeId),
    });
  },

  redo: () => {
    const {
      past,
      future,
      boards,
      activeBoardId,
      sharedPreviewBoard,
      selectedNodeId,
      selectedEdgeId,
      defaultRelationTypeId,
    } = get();
    if (future.length === 0) return;
    resetCoalesceWindow();
    const next = future[0];
    const current = getActiveBoard({ boards, activeBoardId, sharedPreviewBoard });
    if (sharedPreviewBoard) {
      set({
        sharedPreviewBoard: next,
        past: [...past, structuredClone(current)].slice(-MAX_HISTORY),
        future: future.slice(1),
        selectedNodeId:
          selectedNodeId && next.nodes.some((n) => n.id === selectedNodeId)
            ? selectedNodeId
            : null,
        selectedEdgeId:
          selectedEdgeId && next.edges.some((e) => e.id === selectedEdgeId)
            ? selectedEdgeId
            : null,
        defaultRelationTypeId: pickDefaultRelId(next, defaultRelationTypeId),
      });
      return;
    }
    const nextBoards = boards.map((b) => (b.id === activeBoardId ? next : b));
    schedulePersist(nextBoards, activeBoardId);
    set({
      boards: nextBoards,
      past: [...past, structuredClone(current)].slice(-MAX_HISTORY),
      future: future.slice(1),
      selectedNodeId:
        selectedNodeId && next.nodes.some((n) => n.id === selectedNodeId)
          ? selectedNodeId
          : null,
      selectedEdgeId:
        selectedEdgeId && next.edges.some((e) => e.id === selectedEdgeId)
          ? selectedEdgeId
          : null,
      defaultRelationTypeId: pickDefaultRelId(next, defaultRelationTypeId),
    });
  },
}));

export function selectActiveBoard(state: WorkspaceState): Board {
  if (state.sharedPreviewBoard) return state.sharedPreviewBoard;
  return state.boards.find((b) => b.id === state.activeBoardId) ?? state.boards[0];
}
