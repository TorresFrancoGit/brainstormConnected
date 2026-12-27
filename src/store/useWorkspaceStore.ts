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
import { computeAutoCanvasLayout, createId } from "@/lib/graph-utils";
import { createBlankBoard, createInitialWorkspace } from "@/lib/seed-data";
import { workspaceRepository } from "@/lib/storage";

const MAX_HISTORY = 40;

const DEFAULT_PHYSICS: PhysicsSettings = {
  paused: false,
  chargeStrength: -360,
  linkDistance: 155,
  centerStrength: 0.055,
  showLabels: "auto",
  showEdgeLabels: "auto",
};

const DEFAULT_FILTERS: FilterState = {
  search: "",
  tagIds: [],
  relationTypeIds: [],
  onlyOrphans: false,
  onlyPinned: false,
  focusMode: false,
  focusDepth: 1,
  impactDirection: "both",
};

interface AddNodeInput {
  title: string;
  notes?: string;
  tagIds?: string[];
  status?: NodeStatus;
  canvasPos?: Point;
  graphPos?: Point;
  pinned?: boolean;
  connectFromId?: string;
  connectToId?: string;
  relationTypeId?: string;
}

interface WorkspaceState {
  hydrated: boolean;
  boards: Board[];
  activeBoardId: string;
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

  // Lifecycle
  hydrate: () => Promise<void>;
  showToast: (message: string) => void;

  // Board management
  selectBoard: (boardId: string) => void;
  createBoard: (name: string, description?: string) => void;
  renameBoard: (boardId: string, name: string, description?: string) => void;
  deleteBoard: (boardId: string) => void;
  importBoard: (board: Board) => void;
  resetDemoBoards: () => void;

  // View & UI
  setViewMode: (mode: ViewMode) => void;
  selectNode: (nodeId: string | null, panTo?: boolean) => void;
  selectEdge: (edgeId: string | null) => void;
  clearSelection: () => void;
  setHoveredNode: (nodeId: string | null) => void;
  setDefaultRelationType: (relationTypeId: string) => void;
  setConnectMode: (enabled: boolean) => void;
  updatePhysics: (partial: Partial<PhysicsSettings>) => void;
  updateFilters: (partial: Partial<FilterState>) => void;
  resetFilters: () => void;

  // Nodes
  addNode: (input: AddNodeInput) => IdeaNode;
  updateNode: (
    nodeId: string,
    patch: Partial<Pick<IdeaNode, "title" | "notes" | "tagIds" | "status" | "color" | "pinned">>
  ) => void;
  deleteNode: (nodeId: string) => void;
  togglePinNode: (nodeId: string) => void;
  setAllNodesPinned: (pinned: boolean) => void;
  updateNodeCanvasPosition: (nodeId: string, pos: Point, recordHistory?: boolean) => void;
  updateNodeGraphPosition: (nodeId: string, pos: Point, pinned?: boolean) => void;
  batchUpdateGraphPositions: (positions: Map<string, Point>) => void;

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
    patch: Partial<Pick<IdeaEdge, "relationTypeId" | "label" | "note" | "directed">>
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

function getActiveBoard(state: { boards: Board[]; activeBoardId: string }): Board {
  return state.boards.find((b) => b.id === state.activeBoardId) ?? state.boards[0];
}

function replaceActiveBoard(
  state: WorkspaceState,
  updater: (board: Board) => Board,
  recordHistory = true
): Partial<WorkspaceState> {
  const current = getActiveBoard(state);
  const nextBoard = {
    ...updater(current),
    updatedAt: new Date().toISOString(),
  };
  const nextBoards = state.boards.map((b) => (b.id === current.id ? nextBoard : b));
  schedulePersist(nextBoards, state.activeBoardId);

  if (!recordHistory) {
    return { boards: nextBoards };
  }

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
  viewMode: "graph",
  selectedNodeId: null,
  selectedEdgeId: null,
  hoveredNodeId: null,
  defaultRelationTypeId: "rel_affects",
  connectMode: false,
  physics: DEFAULT_PHYSICS,
  filters: DEFAULT_FILTERS,
  past: [],
  future: [],
  toast: null,
  focusRequestCounter: 0,
  focusRequestNodeId: null,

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
        defaultRelationTypeId: activeBoard.relationTypes[0]?.id ?? "rel_related",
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
    schedulePersist(get().boards, boardId);
    set({
      activeBoardId: boardId,
      selectedNodeId: null,
      selectedEdgeId: null,
      hoveredNodeId: null,
      connectMode: false,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
      defaultRelationTypeId: board.relationTypes[2]?.id ?? board.relationTypes[0]?.id ?? "rel_related",
    });
  },

  createBoard: (name, description = "") => {
    const board = createBlankBoard(name, description);
    const nextBoards = [...get().boards, board];
    schedulePersist(nextBoards, board.id);
    set({
      boards: nextBoards,
      activeBoardId: board.id,
      selectedNodeId: board.nodes[0]?.id ?? null,
      selectedEdgeId: null,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
      defaultRelationTypeId: board.relationTypes[0]?.id ?? "rel_related",
    });
    get().showToast(`Tablero "${board.name}" creado`);
  },

  renameBoard: (boardId, name, description) => {
    const trimmed = name.trim();
    if (!trimmed) return;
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
    const nextBoards = boards.filter((b) => b.id !== boardId);
    const nextActive = activeBoardId === boardId ? nextBoards[0].id : activeBoardId;
    schedulePersist(nextBoards, nextActive);
    set({
      boards: nextBoards,
      activeBoardId: nextActive,
      selectedNodeId: null,
      selectedEdgeId: null,
      past: [],
      future: [],
    });
    get().showToast("Tablero eliminado");
  },

  importBoard: (incoming) => {
    const now = new Date().toISOString();
    const cloned: Board = {
      ...structuredClone(incoming),
      id: createId("board"),
      name: incoming.name || "Tablero importado",
      updatedAt: now,
    };
    const nextBoards = [...get().boards, cloned];
    schedulePersist(nextBoards, cloned.id);
    set({
      boards: nextBoards,
      activeBoardId: cloned.id,
      selectedNodeId: null,
      selectedEdgeId: null,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
    });
    get().showToast(`Importado "${cloned.name}"`);
  },

  resetDemoBoards: () => {
    const fresh = createInitialWorkspace();
    schedulePersist(fresh.boards, fresh.activeBoardId);
    set({
      boards: fresh.boards,
      activeBoardId: fresh.activeBoardId,
      selectedNodeId: null,
      selectedEdgeId: null,
      filters: DEFAULT_FILTERS,
      past: [],
      future: [],
    });
    get().showToast("Ejemplos iniciales restaurados");
  },

  setViewMode: (viewMode) => set({ viewMode, connectMode: false }),

  selectNode: (nodeId, panTo = false) =>
    set((state) => ({
      selectedNodeId: nodeId,
      selectedEdgeId: null,
      focusRequestCounter: panTo && nodeId ? state.focusRequestCounter + 1 : state.focusRequestCounter,
      focusRequestNodeId: panTo && nodeId ? nodeId : state.focusRequestNodeId,
    })),

  selectEdge: (edgeId) => set({ selectedEdgeId: edgeId, selectedNodeId: null }),

  clearSelection: () => set({ selectedNodeId: null, selectedEdgeId: null }),

  setHoveredNode: (hoveredNodeId) => set({ hoveredNodeId }),

  setDefaultRelationType: (defaultRelationTypeId) => set({ defaultRelationTypeId }),

  setConnectMode: (connectMode) => set({ connectMode }),

  updatePhysics: (partial) =>
    set((state) => ({ physics: { ...state.physics, ...partial } })),

  updateFilters: (partial) =>
    set((state) => ({ filters: { ...state.filters, ...partial } })),

  resetFilters: () => set({ filters: DEFAULT_FILTERS }),

  addNode: (input) => {
    const now = new Date().toISOString();
    const board = getActiveBoard(get());
    const offset = board.nodes.length * 24;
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
      canvasPos: input.canvasPos ?? defaultPos,
      graphPos: input.graphPos ?? defaultPos,
      pinned: input.pinned ?? false,
      createdAt: now,
      updatedAt: now,
    };

    const relId = input.relationTypeId ?? get().defaultRelationTypeId;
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

    set((state) => ({
      ...replaceActiveBoard(state, (b) => ({
        ...b,
        nodes: [...b.nodes, newNode],
        edges: extraEdges.length > 0 ? [...b.edges, ...extraEdges] : b.edges,
      })),
      selectedNodeId: newNode.id,
      selectedEdgeId: null,
    }));

    return newNode;
  },

  updateNode: (nodeId, patch) => {
    const now = new Date().toISOString();
    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        nodes: b.nodes.map((n) =>
          n.id === nodeId ? { ...n, ...patch, updatedAt: now } : n
        ),
      }))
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

  syncGraphToCanvas: () => {
    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        nodes: b.nodes.map((n) => ({
          ...n,
          canvasPos: n.graphPos
            ? { x: Math.round(n.graphPos.x * 1.85), y: Math.round(n.graphPos.y * 1.55) }
            : n.canvasPos,
        })),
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
    const board = getActiveBoard(get());
    const relId = relationTypeId ?? get().defaultRelationTypeId ?? board.relationTypes[0]?.id ?? "rel_related";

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

    set((state) => ({
      ...replaceActiveBoard(state, (b) => ({
        ...b,
        edges: [...b.edges, edge],
      })),
      selectedEdgeId: edge.id,
      selectedNodeId: null,
    }));

    return edge;
  },

  updateEdge: (edgeId, patch) => {
    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        edges: b.edges.map((e) => (e.id === edgeId ? { ...e, ...patch } : e)),
      }))
    );
  },

  swapEdgeDirection: (edgeId) => {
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
    return tag;
  },

  updateTag: (tagId, patch) => {
    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        tags: b.tags.map((t) => (t.id === tagId ? { ...t, ...patch } : t)),
      }))
    );
  },

  deleteTag: (tagId) => {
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
    return rel;
  },

  updateRelationType: (relId, patch) => {
    set((state) =>
      replaceActiveBoard(state, (b) => ({
        ...b,
        relationTypes: b.relationTypes.map((r) => (r.id === relId ? { ...r, ...patch } : r)),
      }))
    );
  },

  deleteRelationType: (relId) => {
    const board = getActiveBoard(get());
    if (board.relationTypes.length <= 1) {
      get().showToast("Debe quedar al menos un tipo de relación");
      return;
    }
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
  },

  undo: () => {
    const { past, future, boards, activeBoardId } = get();
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    const current = getActiveBoard({ boards, activeBoardId });
    const nextBoards = boards.map((b) => (b.id === activeBoardId ? previous : b));
    schedulePersist(nextBoards, activeBoardId);
    set({
      boards: nextBoards,
      past: past.slice(0, -1),
      future: [structuredClone(current), ...future].slice(0, MAX_HISTORY),
    });
  },

  redo: () => {
    const { past, future, boards, activeBoardId } = get();
    if (future.length === 0) return;
    const next = future[0];
    const current = getActiveBoard({ boards, activeBoardId });
    const nextBoards = boards.map((b) => (b.id === activeBoardId ? next : b));
    schedulePersist(nextBoards, activeBoardId);
    set({
      boards: nextBoards,
      past: [...past, structuredClone(current)].slice(-MAX_HISTORY),
      future: future.slice(1),
    });
  },
}));

export function selectActiveBoard(state: WorkspaceState): Board {
  return state.boards.find((b) => b.id === state.activeBoardId) ?? state.boards[0];
}
