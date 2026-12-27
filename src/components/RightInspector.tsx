"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Compass,
  GitBranch,
  Link2,
  Pin,
  PinOff,
  Plus,
  Settings2,
  Sparkles,
  Star,
  Trash2,
  Unlink,
} from "lucide-react";
import type {
  Board,
  IdeaEdge,
  IdeaNode,
  ImpactAnalysis,
  NodeStatus,
  RelationType,
} from "@/types/graph";
import {
  buildDegreeMap,
  computeImpactAnalysis,
  extractWikiLinks,
  resolveEdgeRelation,
  resolveNodeColor,
} from "@/lib/graph-utils";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";
import type { SchemaModalTab } from "./ManageSchemaModal";

interface RightInspectorProps {
  board: Board;
  impact: ImpactAnalysis | null;
  onOpenSchemaModal: (tab: SchemaModalTab) => void;
}

const STATUS_OPTIONS: Array<{ id: NodeStatus; label: string; dot: string }> = [
  { id: "idea", label: "Idea", dot: "bg-slate-400" },
  { id: "active", label: "Activa", dot: "bg-emerald-400" },
  { id: "review", label: "Revisar", dot: "bg-amber-400" },
  { id: "blocked", label: "Conflicto", dot: "bg-rose-400" },
];

const NODE_COLOR_SWATCHES = [
  "#8b5cf6",
  "#06b6d4",
  "#10b981",
  "#f59e0b",
  "#f43f5e",
  "#ec4899",
];

export function RightInspector({ board, impact, onOpenSchemaModal }: RightInspectorProps) {
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const selectedEdgeId = useWorkspaceStore((s) => s.selectedEdgeId);
  const filters = useWorkspaceStore((s) => s.filters);
  const titleFocusCounter = useWorkspaceStore((s) => s.titleFocusCounter);
  const titleFocusNodeId = useWorkspaceStore((s) => s.titleFocusNodeId);

  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const selectEdge = useWorkspaceStore((s) => s.selectEdge);
  const addNode = useWorkspaceStore((s) => s.addNode);
  const updateNode = useWorkspaceStore((s) => s.updateNode);
  const deleteNode = useWorkspaceStore((s) => s.deleteNode);
  const togglePinNode = useWorkspaceStore((s) => s.togglePinNode);
  const toggleFeaturedNode = useWorkspaceStore((s) => s.toggleFeaturedNode);
  const syncWikiLinksForNode = useWorkspaceStore((s) => s.syncWikiLinksForNode);
  const addEdge = useWorkspaceStore((s) => s.addEdge);
  const updateEdge = useWorkspaceStore((s) => s.updateEdge);
  const swapEdgeDirection = useWorkspaceStore((s) => s.swapEdgeDirection);
  const deleteEdge = useWorkspaceStore((s) => s.deleteEdge);
  const renameBoard = useWorkspaceStore((s) => s.renameBoard);
  const updateFilters = useWorkspaceStore((s) => s.updateFilters);
  const showToast = useWorkspaceStore((s) => s.showToast);

  // Local draft for board name so trailing spaces / clearing work smoothly while typing
  const [boardNameDraft, setBoardNameDraft] = useState(board.name);
  const prevBoardIdForDraft = useRef(board.id);
  useEffect(() => {
    if (prevBoardIdForDraft.current !== board.id) {
      prevBoardIdForDraft.current = board.id;
      setBoardNameDraft(board.name);
      return;
    }
    setBoardNameDraft((prev) => (prev.trim() === board.name ? prev : board.name));
  }, [board.id, board.name]);

  const selectedNode = useMemo(
    () => board.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [board.nodes, selectedNodeId]
  );

  const selectedEdge = useMemo(
    () => board.edges.find((e) => e.id === selectedEdgeId) ?? null,
    [board.edges, selectedEdgeId]
  );

  const nodeMap = useMemo(() => {
    const map = new Map<string, IdeaNode>();
    for (const n of board.nodes) map.set(n.id, n);
    return map;
  }, [board.nodes]);

  const tagMap = useMemo(() => {
    const map = new Map(board.tags.map((t) => [t.id, t]));
    return map;
  }, [board.tags]);

  const relationMap = useMemo(() => {
    const map = new Map<string, RelationType>();
    for (const r of board.relationTypes) map.set(r.id, r);
    return map;
  }, [board.relationTypes]);

  if (selectedNode) {
    return (
      <NodeInspector
        board={board}
        node={selectedNode}
        nodeMap={nodeMap}
        relationMap={relationMap}
        focusMode={filters.focusMode}
        focusDepth={filters.focusDepth}
        impactDirection={filters.impactDirection}
        impact={impact}
        titleFocusCounter={titleFocusCounter}
        titleFocusNodeId={titleFocusNodeId}
        onSelectNode={selectNode}
        onSelectEdge={selectEdge}
        onAddNode={addNode}
        onUpdateNode={updateNode}
        onDeleteNode={deleteNode}
        onTogglePin={togglePinNode}
        onToggleFeatured={toggleFeaturedNode}
        onSyncWikiLinks={syncWikiLinksForNode}
        onAddEdge={addEdge}
        onDeleteEdge={deleteEdge}
        onToggleFocus={() => updateFilters({ focusMode: !filters.focusMode })}
        onOpenSchemaModal={onOpenSchemaModal}
        onShowToast={showToast}
      />
    );
  }

  if (selectedEdge) {
    return (
      <EdgeInspector
        board={board}
        edge={selectedEdge}
        nodeMap={nodeMap}
        relationMap={relationMap}
        onSelectNode={selectNode}
        onUpdateEdge={updateEdge}
        onSwapDirection={swapEdgeDirection}
        onDeleteEdge={deleteEdge}
        onOpenSchemaModal={onOpenSchemaModal}
      />
    );
  }

  // Board Overview when nothing is selected
  const degreeMap = buildDegreeMap(board.nodes, board.edges);
  const featuredNodes = board.nodes.filter((n) => Boolean(n.featured));
  const hubs = board.nodes
    .toSorted((a, b) => (degreeMap.get(b.id)?.total ?? 0) - (degreeMap.get(a.id)?.total ?? 0))
    .slice(0, 6);
  const orphans = board.nodes.filter((n) => (degreeMap.get(n.id)?.total ?? 0) === 0);

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-white/[0.08] bg-[#0e1119]">
      <div className="border-b border-white/[0.08] p-4">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-violet-300">
          <Sparkles className="h-3.5 w-3.5 text-violet-400" />
          <span>Resumen del tablero</span>
        </div>
        <input
          type="text"
          value={boardNameDraft}
          onChange={(e) => {
            const val = e.target.value;
            setBoardNameDraft(val);
            if (val.trim()) {
              renameBoard(board.id, val, board.description);
            }
          }}
          onBlur={() => {
            const cleaned = boardNameDraft.trim() || board.name;
            setBoardNameDraft(cleaned);
            renameBoard(board.id, cleaned, board.description);
          }}
          placeholder="Nombre del tablero…"
          aria-label="Nombre del tablero"
          className="mt-2 w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-sm font-bold text-white transition hover:border-white/10 focus:border-violet-400 focus:bg-[#090b10] focus:px-2 focus:outline-none"
        />
        <textarea
          rows={2}
          value={board.description}
          onChange={(e) => renameBoard(board.id, board.name, e.target.value)}
          placeholder="Agregá una descripción o propósito para este tablero…"
          aria-label="Descripción del tablero"
          className="mt-1.5 w-full resize-none rounded-lg border border-transparent bg-transparent px-1 py-1 text-xs leading-relaxed text-slate-400 placeholder:text-slate-600 transition hover:border-white/10 focus:border-violet-400 focus:bg-[#090b10] focus:px-2 focus:text-slate-200 focus:outline-none"
        />
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        <section>
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300/90">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            Ideas centrales ({featuredNodes.length})
          </h3>
          {featuredNodes.length > 0 ? (
            <div className="mt-2 space-y-1">
              {featuredNodes.map((node) => (
                <div
                  key={node.id}
                  className="flex items-center justify-between rounded-lg border border-amber-400/20 bg-amber-500/[0.06] px-2.5 py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => selectNode(node.id, true, true)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-amber-100 hover:text-white"
                  >
                    <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                    <span className="truncate font-semibold">{node.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFeaturedNode(node.id)}
                    title="Quitar de centrales"
                    className="ml-2 shrink-0 text-[10px] text-amber-300/70 hover:text-amber-100"
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-slate-500">
              Destacá una o más ideas (tecla <kbd className="font-mono text-slate-300">S</kbd>) para anclarlas al centro del grafo.
            </p>
          )}
        </section>

        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Ideas más conectadas (Núcleos)
          </h3>
          <div className="mt-2 space-y-1">
            {hubs.map((node) => {
              const deg = degreeMap.get(node.id)?.total ?? 0;
              const color = resolveNodeColor(node, tagMap);
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => selectNode(node.id, true, true)}
                  className="flex w-full items-center justify-between rounded-lg border border-transparent bg-white/[0.025] px-2.5 py-2 text-left text-xs transition hover:border-white/10 hover:bg-white/[0.06]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="truncate font-medium text-slate-200">{node.title}</span>
                  </span>
                  <span className="ml-2 shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                    {deg}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {orphans.length > 0 ? (
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
              Ideas sin conectar ({orphans.length})
            </h3>
            <div className="mt-2 space-y-1">
              {orphans.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => selectNode(node.id, true, true)}
                  className="flex w-full items-center justify-between rounded-lg border border-amber-500/15 bg-amber-500/[0.05] px-2.5 py-1.5 text-left text-xs text-slate-200 transition hover:bg-amber-500/15"
                >
                  <span className="truncate">{node.title}</span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-amber-400" />
                </button>
              ))}
            </div>
          </section>
        ) : null}

        <section className="rounded-xl border border-white/[0.08] bg-[#131724] p-3 text-[11px] leading-relaxed text-slate-400">
          <p className="font-semibold text-slate-200">Atajos rápidos</p>
          <ul className="mt-1.5 space-y-1">
            <li>• <kbd className="font-mono text-slate-300">Doble clic</kbd> en el mapa: crear idea</li>
            <li>• <kbd className="font-mono text-slate-300">1</kbd> / <kbd className="font-mono text-slate-300">2</kbd>: cambiar Grafo / Lienzo</li>
            <li>• <kbd className="font-mono text-amber-300">S</kbd>: destacar idea en el centro</li>
            <li>• <kbd className="font-mono text-slate-300">N</kbd>: captura rápida con enlace</li>
            <li>• <kbd className="font-mono text-slate-300">Ctrl + K</kbd>: saltar a cualquier idea</li>
            <li>• <kbd className="font-mono text-slate-300">Shift + arrastrar</kbd> en Grafo: conectar</li>
            <li>• Escribí <kbd className="font-mono text-violet-300">[[idea]]</kbd> en notas para enlazar</li>
          </ul>
        </section>
      </div>
    </aside>
  );
}

interface NodeInspectorProps {
  board: Board;
  node: IdeaNode;
  nodeMap: Map<string, IdeaNode>;
  relationMap: Map<string, RelationType>;
  focusMode: boolean;
  focusDepth: 1 | 2 | 3;
  impactDirection: "both" | "outgoing" | "incoming";
  impact: ImpactAnalysis | null;
  titleFocusCounter: number;
  titleFocusNodeId: string | null;
  onSelectNode: (id: string | null, panTo?: boolean, ensureVisible?: boolean) => void;
  onSelectEdge: (id: string | null) => void;
  onAddNode: (input: { title: string; connectFromId?: string }) => IdeaNode;
  onUpdateNode: (
    id: string,
    patch: Partial<
      Pick<IdeaNode, "title" | "notes" | "tagIds" | "status" | "color" | "pinned" | "featured">
    >,
    coalesceKey?: string
  ) => void;
  onDeleteNode: (id: string) => void;
  onTogglePin: (id: string) => void;
  onToggleFeatured: (id: string) => void;
  onSyncWikiLinks: (id: string) => number;
  onAddEdge: (source: string, target: string, relationTypeId?: string) => IdeaEdge | null;
  onDeleteEdge: (id: string) => void;
  onToggleFocus: () => void;
  onOpenSchemaModal: (tab: SchemaModalTab) => void;
  onShowToast: (msg: string) => void;
}

function NodeInspector({
  board,
  node,
  nodeMap,
  relationMap,
  focusMode,
  focusDepth,
  impactDirection,
  impact,
  titleFocusCounter,
  titleFocusNodeId,
  onSelectNode,
  onSelectEdge,
  onAddNode,
  onUpdateNode,
  onDeleteNode,
  onTogglePin,
  onToggleFeatured,
  onSyncWikiLinks,
  onAddEdge,
  onDeleteEdge,
  onToggleFocus,
  onOpenSchemaModal,
  onShowToast,
}: NodeInspectorProps) {
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [linkTargetId, setLinkTargetId] = useState<string>("");
  const [linkRelId, setLinkRelId] = useState<string>(
    board.relationTypes[2]?.id ?? board.relationTypes[0]?.id ?? "rel_related"
  );
  const [linkDir, setLinkDir] = useState<"out" | "in">("out");
  const [wikiSuggest, setWikiSuggest] = useState<{
    query: string;
    startIndex: number;
    endIndex: number;
  } | null>(null);

  // Auto-focus & select title when newly created via double-click
  useEffect(() => {
    if (titleFocusCounter > 0 && titleFocusNodeId === node.id) {
      requestAnimationFrame(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      });
    }
  }, [titleFocusCounter, titleFocusNodeId, node.id]);

  // Clear wiki autocomplete when switching selected node
  useEffect(() => {
    setWikiSuggest(null);
    setLinkTargetId("");
  }, [node.id]);

  const incidentEdges = useMemo(() => {
    const outgoing: IdeaEdge[] = [];
    const incoming: IdeaEdge[] = [];
    for (const e of board.edges) {
      if (e.source === node.id) outgoing.push(e);
      else if (e.target === node.id) incoming.push(e);
    }
    return { outgoing, incoming };
  }, [board.edges, node.id]);

  const otherNodes = useMemo(
    () =>
      board.nodes
        .filter((n) => n.id !== node.id)
        .toSorted((a, b) => a.title.localeCompare(b.title)),
    [board.nodes, node.id]
  );

  // Local impact preview even when global focusMode is off
  const localImpact = useMemo(() => {
    if (impact && impact.originId === node.id) return impact;
    return computeImpactAnalysis(node.id, board.edges, relationMap, focusDepth, impactDirection);
  }, [impact, node.id, board.edges, relationMap, focusDepth, impactDirection]);

  const indirectNodes = useMemo(() => {
    const result: Array<{ node: IdeaNode; dist: number }> = [];
    for (const [id, dist] of localImpact.distances.entries()) {
      if (dist >= 2) {
        const target = nodeMap.get(id);
        if (target) result.push({ node: target, dist });
      }
    }
    return result.toSorted((a, b) => a.dist - b.dist);
  }, [localImpact, nodeMap]);

  const wikiLinks = useMemo(() => extractWikiLinks(node.notes), [node.notes]);

  // Count mentioned existing ideas that don't yet have an edge with this node
  const unlinkedWikiCount = useMemo(() => {
    if (wikiLinks.length === 0) return 0;
    let missing = 0;
    for (const title of wikiLinks) {
      const target = board.nodes.find(
        (n) => n.id !== node.id && n.title.toLowerCase() === title.toLowerCase()
      );
      if (!target) continue;
      const connected = board.edges.some(
        (e) =>
          (e.source === node.id && e.target === target.id) ||
          (e.source === target.id && e.target === node.id)
      );
      if (!connected) missing += 1;
    }
    return missing;
  }, [wikiLinks, board.nodes, board.edges, node.id]);

  const wikiCandidates = useMemo(() => {
    if (!wikiSuggest) return [];
    const q = wikiSuggest.query.trim().toLowerCase();
    return otherNodes
      .filter((n) => !q || n.title.toLowerCase().includes(q))
      .slice(0, 6);
  }, [wikiSuggest, otherNodes]);

  const handleNotesChange = (value: string, selectionStart: number) => {
    onUpdateNode(node.id, { notes: value }, `node-notes:${node.id}`);
    const beforeCursor = value.slice(0, selectionStart);
    const openIdx = beforeCursor.lastIndexOf("[[");
    const closeIdx = beforeCursor.lastIndexOf("]]");
    if (openIdx !== -1 && openIdx > closeIdx) {
      const query = beforeCursor.slice(openIdx + 2);
      if (!query.includes("\n") && query.length <= 40) {
        setWikiSuggest({ query, startIndex: openIdx, endIndex: selectionStart });
        return;
      }
    }
    setWikiSuggest(null);
  };

  const applyWikiSuggestion = (targetTitle: string, targetId?: string) => {
    if (!wikiSuggest) return;
    const before = node.notes.slice(0, wikiSuggest.startIndex);
    const after = node.notes.slice(wikiSuggest.endIndex);
    const nextNotes = `${before}[[${targetTitle}]]${after}`;
    onUpdateNode(node.id, { notes: nextNotes });
    setWikiSuggest(null);

    const safeRelId =
      board.relationTypes.find((r) => r.id === "rel_related")?.id ??
      board.relationTypes[0]?.id;

    if (targetId) {
      onAddEdge(node.id, targetId, safeRelId);
      onSelectNode(node.id);
      onShowToast(`Enlazado con "${targetTitle}"`);
    } else {
      const created = onAddNode({ title: targetTitle, connectFromId: node.id });
      onSelectNode(node.id);
      onShowToast(`Creada y enlazada "${created.title}"`);
    }
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const effectiveLinkRelId = board.relationTypes.some((r) => r.id === linkRelId)
    ? linkRelId
    : board.relationTypes[0]?.id ?? "rel_related";

  const handleCreateConnection = () => {
    if (!linkTargetId) return;
    const src = linkDir === "out" ? node.id : linkTargetId;
    const tgt = linkDir === "out" ? linkTargetId : node.id;
    const created = onAddEdge(src, tgt, effectiveLinkRelId);
    if (created) {
      onSelectNode(node.id);
      setLinkTargetId("");
      onShowToast("Conexión agregada");
    }
  };

  const toggleTag = (tagId: string) => {
    const exists = node.tagIds.includes(tagId);
    onUpdateNode(node.id, {
      tagIds: exists ? node.tagIds.filter((t) => t !== tagId) : [...node.tagIds, tagId],
    });
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-white/[0.08] bg-[#0e1119]">
      {/* Header actions */}
      <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
          Idea seleccionada
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleFeatured(node.id)}
            title={
              node.featured
                ? "Quitar de ideas centrales (tecla S)"
                : "Destacar y llevar al centro del grafo (tecla S)"
            }
            className={cn(
              "flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition",
              node.featured
                ? "bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50"
                : "bg-white/[0.05] text-slate-300 hover:bg-white/10 hover:text-amber-200"
            )}
          >
            <Star className={cn("h-3.5 w-3.5", node.featured ? "fill-amber-400 text-amber-400" : "")} />
            <span>{node.featured ? "Central" : "Destacar"}</span>
          </button>
          <button
            type="button"
            onClick={onToggleFocus}
            title="Activar/desactivar Modo Foco en esta idea"
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-md transition",
              focusMode
                ? "bg-violet-500 text-white"
                : "bg-white/[0.05] text-slate-300 hover:bg-white/10"
            )}
          >
            <Compass className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onTogglePin(node.id)}
            title={node.pinned ? "Liberar posición en grafo" : "Fijar posición en grafo"}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-md transition",
              node.pinned
                ? "bg-amber-500/20 text-amber-300"
                : "text-slate-400 hover:bg-white/10 hover:text-white"
            )}
          >
            {node.pinned ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onDeleteNode(node.id)}
            title="Eliminar idea (Supr)"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Title */}
        <div>
          <input
            ref={titleInputRef}
            type="text"
            value={node.title}
            onChange={(e) =>
              onUpdateNode(node.id, { title: e.target.value }, `node-title:${node.id}`)
            }
            placeholder="Título de la idea…"
            className="w-full rounded-lg border border-transparent bg-transparent px-1 py-1 text-base font-bold text-white transition hover:border-white/10 focus:border-violet-400 focus:bg-[#090b10] focus:px-2.5 focus:outline-none"
          />
        </div>

        {/* Status */}
        <div>
          <label className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
            Estado
          </label>
          <div className="mt-1.5 grid grid-cols-4 gap-1">
            {STATUS_OPTIONS.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onUpdateNode(node.id, { status: st.id })}
                className={cn(
                  "flex items-center justify-center gap-1 rounded-lg border py-1 text-[10.5px] font-medium transition",
                  node.status === st.id
                    ? "border-white/20 bg-white/10 text-white"
                    : "border-white/[0.06] bg-white/[0.02] text-slate-400 hover:text-slate-200"
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", st.dot)} />
                <span>{st.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Tags + Optional Color Override */}
        <div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <label className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                Etiquetas
              </label>
              <button
                type="button"
                onClick={() => onOpenSchemaModal("tags")}
                title="Gestionar etiquetas (crear, editar, eliminar)"
                className="rounded p-0.5 text-slate-500 transition hover:bg-white/10 hover:text-violet-300"
              >
                <Settings2 className="h-3 w-3" />
              </button>
            </div>
            <div className="flex items-center gap-1" title="Color personalizado (opcional)">
              <button
                type="button"
                onClick={() => onUpdateNode(node.id, { color: undefined })}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[9.5px] font-medium transition",
                  !node.color
                    ? "bg-white/15 text-white"
                    : "text-slate-500 hover:text-slate-300"
                )}
              >
                Auto
              </button>
              {NODE_COLOR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdateNode(node.id, { color: c })}
                  className={cn(
                    "h-3.5 w-3.5 rounded-full transition",
                    node.color === c ? "scale-110 ring-2 ring-white" : "opacity-65 hover:opacity-100"
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {board.tags.map((tag) => {
              const selected = node.tagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition",
                    selected
                      ? "text-white"
                      : "border-white/10 bg-white/[0.02] text-slate-400 hover:text-slate-200"
                  )}
                  style={
                    selected
                      ? {
                          borderColor: tag.color,
                          backgroundColor: `${tag.color}2a`,
                          color: "#f8fafc",
                        }
                      : undefined
                  }
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: tag.color }}
                  />
                  {tag.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notes with [[wiki-link]] autocomplete */}
        <div className="relative">
          <div className="flex items-center justify-between">
            <label className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
              Notas y detalle
            </label>
            <span className="font-mono text-[10px] text-slate-500">[[enlazar]]</span>
          </div>
          <textarea
            ref={textareaRef}
            rows={5}
            value={node.notes}
            onChange={(e) => handleNotesChange(e.target.value, e.target.selectionStart)}
            onBlur={() => {
              // Slight delay so mousedown on suggestion item fires first
              setTimeout(() => setWikiSuggest(null), 150);
            }}
            placeholder="Escribí detalles, reglas o usá [[otra idea]] para crear vínculos rápidos…"
            className="mt-1.5 w-full resize-y rounded-xl border border-white/10 bg-[#090b10] p-2.5 text-xs leading-relaxed text-slate-200 placeholder:text-slate-600 focus:border-violet-400 focus:outline-none"
          />

          {/* Wiki-link autocomplete popover */}
          {wikiSuggest ? (
            <div className="absolute left-0 right-0 z-30 mt-1 rounded-xl border border-violet-400/30 bg-[#151a28] p-1.5 shadow-2xl">
              <div className="px-2 py-1 text-[10px] font-medium text-violet-300">
                Enlazar idea con [[…]]
              </div>
              {wikiCandidates.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyWikiSuggestion(cand.title, cand.id);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs text-slate-200 hover:bg-violet-500/20"
                >
                  <span className="truncate">{cand.title}</span>
                  <Link2 className="h-3 w-3 shrink-0 text-violet-400" />
                </button>
              ))}
              {wikiSuggest.query.trim() &&
              !board.nodes.some(
                (n) => n.title.toLowerCase() === wikiSuggest.query.trim().toLowerCase()
              ) ? (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyWikiSuggestion(wikiSuggest.query.trim());
                  }}
                  className="mt-0.5 flex w-full items-center gap-1.5 rounded-lg border-t border-white/10 px-2 py-1.5 text-left text-xs font-medium text-emerald-300 hover:bg-emerald-500/15"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Crear y enlazar &ldquo;{wikiSuggest.query.trim()}&rdquo;
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Clickable wiki-links extracted from notes */}
          {wikiLinks.length > 0 ? (
            <div className="mt-2 space-y-1.5">
              <div className="flex flex-wrap gap-1">
                {wikiLinks.map((title) => {
                  const match = board.nodes.find(
                    (n) => n.title.toLowerCase() === title.toLowerCase()
                  );
                  return (
                    <button
                      key={title}
                      type="button"
                      onClick={() => {
                        if (match) {
                          onSelectNode(match.id, true, true);
                        } else {
                          const created = onAddNode({ title, connectFromId: node.id });
                          onSelectNode(created.id, true, true);
                          onShowToast(`Creada "${created.title}" desde [[enlace]]`);
                        }
                      }}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10.5px] transition",
                        match
                          ? "bg-violet-500/15 text-violet-200 hover:bg-violet-500/30"
                          : "border border-dashed border-emerald-400/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                      )}
                    >
                      <span>[[{title}]]</span>
                      {!match ? <Plus className="h-2.5 w-2.5" /> : null}
                    </button>
                  );
                })}
              </div>

              {unlinkedWikiCount > 0 ? (
                <button
                  type="button"
                  onClick={() => onSyncWikiLinks(node.id)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-violet-500/25 bg-violet-500/10 py-1.5 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/20"
                >
                  <Link2 className="h-3 w-3" />
                  Conectar {unlinkedWikiCount}{" "}
                  {unlinkedWikiCount === 1 ? "mención sin enlace" : "menciones sin enlace"}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Connections manager */}
        <div className="border-t border-white/[0.08] pt-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <GitBranch className="h-3.5 w-3.5" />
              Conexiones ({incidentEdges.outgoing.length + incidentEdges.incoming.length})
            </h3>
          </div>

          {/* Quick add connection form */}
          <div className="mt-2 space-y-1.5 rounded-xl border border-white/[0.08] bg-[#131724] p-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={linkDir}
                onChange={(e) => setLinkDir(e.target.value as "out" | "in")}
                className="rounded-lg border border-white/10 bg-[#090b10] px-2 py-1.5 text-[11px] text-slate-200 focus:border-violet-400 focus:outline-none"
              >
                <option value="out">Esta → Otra</option>
                <option value="in">Otra → Esta</option>
              </select>
              <select
                value={effectiveLinkRelId}
                onChange={(e) => setLinkRelId(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#090b10] px-2 py-1.5 text-[11px] text-slate-200 focus:border-violet-400 focus:outline-none"
              >
                {board.relationTypes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-1.5">
              <select
                value={linkTargetId}
                onChange={(e) => setLinkTargetId(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#090b10] px-2 py-1.5 text-xs text-slate-200 focus:border-violet-400 focus:outline-none"
              >
                <option value="">Elegir idea destino…</option>
                {otherNodes.map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!linkTargetId}
                onClick={handleCreateConnection}
                className="flex shrink-0 items-center justify-center rounded-lg bg-violet-500 px-2.5 text-xs font-medium text-white transition hover:bg-violet-400 disabled:opacity-35"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Outgoing & Incoming edge list */}
          <div className="mt-2.5 space-y-1.5">
            {incidentEdges.outgoing.map((edge) => {
              const target = nodeMap.get(edge.target);
              if (!target) return null;
              const rel = resolveEdgeRelation(edge, relationMap);
              return (
                <div
                  key={edge.id}
                  className="group flex items-center justify-between gap-1 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs hover:border-white/15"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
                    <button
                      type="button"
                      onClick={() => onSelectEdge(edge.id)}
                      title="Editar relación"
                      className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold transition hover:brightness-125"
                      style={{ backgroundColor: `${rel.color}24`, color: rel.color }}
                    >
                      {rel.label}
                    </button>
                    <ArrowRight className="h-3 w-3 shrink-0 text-slate-500" />
                    <button
                      type="button"
                      onClick={() => onSelectNode(target.id, true, true)}
                      className="truncate text-slate-200 hover:text-violet-300 hover:underline"
                    >
                      {target.title}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteEdge(edge.id)}
                    title="Quitar conexión"
                    className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-rose-500/20 hover:text-rose-300 group-hover:opacity-100"
                  >
                    <Unlink className="h-3 w-3" />
                  </button>
                </div>
              );
            })}

            {incidentEdges.incoming.map((edge) => {
              const source = nodeMap.get(edge.source);
              if (!source) return null;
              const rel = resolveEdgeRelation(edge, relationMap);
              return (
                <div
                  key={edge.id}
                  className="group flex items-center justify-between gap-1 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs hover:border-white/15"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
                    <button
                      type="button"
                      onClick={() => onSelectNode(source.id, true, true)}
                      className="truncate text-slate-200 hover:text-violet-300 hover:underline"
                    >
                      {source.title}
                    </button>
                    <ArrowRight className="h-3 w-3 shrink-0 text-slate-500" />
                    <button
                      type="button"
                      onClick={() => onSelectEdge(edge.id)}
                      title="Editar relación"
                      className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold transition hover:brightness-125"
                      style={{ backgroundColor: `${rel.color}24`, color: rel.color }}
                    >
                      {rel.label}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteEdge(edge.id)}
                    title="Quitar conexión"
                    className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-rose-500/20 hover:text-rose-300 group-hover:opacity-100"
                  >
                    <Unlink className="h-3 w-3" />
                  </button>
                </div>
              );
            })}

            {incidentEdges.outgoing.length === 0 && incidentEdges.incoming.length === 0 ? (
              <p className="py-2 text-center text-[11px] text-slate-500">
                Esta idea todavía no tiene conexiones.
              </p>
            ) : null}
          </div>
        </div>

        {/* Indirect Chain Impact Preview */}
        {indirectNodes.length > 0 ? (
          <div className="border-t border-white/[0.08] pt-3">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
              Efecto en cadena ({indirectNodes.length} indirectas)
            </h3>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {indirectNodes.slice(0, 10).map(({ node: n, dist }) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onSelectNode(n.id, true, true)}
                  className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-300 hover:border-sky-400/50 hover:text-white"
                >
                  <span className="font-mono text-[9.5px] text-sky-400">+{dist}</span>
                  <span>{n.title}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

interface EdgeInspectorProps {
  board: Board;
  edge: IdeaEdge;
  nodeMap: Map<string, IdeaNode>;
  relationMap: Map<string, RelationType>;
  onSelectNode: (id: string | null, panTo?: boolean, ensureVisible?: boolean) => void;
  onUpdateEdge: (
    id: string,
    patch: Partial<Pick<IdeaEdge, "relationTypeId" | "label" | "note" | "directed">>,
    coalesceKey?: string
  ) => void;
  onSwapDirection: (id: string) => void;
  onDeleteEdge: (id: string) => void;
  onOpenSchemaModal: (tab: SchemaModalTab) => void;
}

function EdgeInspector({
  board,
  edge,
  nodeMap,
  relationMap,
  onSelectNode,
  onUpdateEdge,
  onSwapDirection,
  onDeleteEdge,
  onOpenSchemaModal,
}: EdgeInspectorProps) {
  const source = nodeMap.get(edge.source);
  const target = nodeMap.get(edge.target);
  const resolved = resolveEdgeRelation(edge, relationMap);

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-white/[0.08] bg-[#0e1119]">
      <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
          Conexión seleccionada
        </span>
        <button
          type="button"
          onClick={() => onDeleteEdge(edge.id)}
          title="Eliminar conexión (Supr)"
          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Source -> Target summary */}
        <div className="rounded-xl border border-white/10 bg-[#131724] p-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => source && onSelectNode(source.id, true, true)}
              className="truncate text-xs font-semibold text-slate-100 hover:text-violet-300"
            >
              {source?.title ?? "Origen"}
            </button>
            <button
              type="button"
              onClick={() => onSwapDirection(edge.id)}
              title="Invertir dirección"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => target && onSelectNode(target.id, true, true)}
              className="truncate text-right text-xs font-semibold text-slate-100 hover:text-violet-300"
            >
              {target?.title ?? "Destino"}
            </button>
          </div>
        </div>

        {/* Relation Type picker */}
        <div>
          <div className="flex items-center justify-between">
            <label className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
              Tipo de relación
            </label>
            <button
              type="button"
              onClick={() => onOpenSchemaModal("relations")}
              title="Gestionar tipos de relación (crear, editar, eliminar)"
              className="rounded p-0.5 text-slate-500 transition hover:bg-white/10 hover:text-violet-300"
            >
              <Settings2 className="h-3 w-3" />
            </button>
          </div>
          <div className="mt-1.5 space-y-1.5">
            {board.relationTypes.map((rel) => {
              const selected = edge.relationTypeId === rel.id;
              return (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() =>
                    onUpdateEdge(edge.id, {
                      relationTypeId: rel.id,
                      directed: undefined,
                    })
                  }
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition",
                    selected
                      ? "text-white"
                      : "border-white/[0.07] bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]"
                  )}
                  style={
                    selected
                      ? { borderColor: rel.color, backgroundColor: `${rel.color}22` }
                      : undefined
                  }
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span
                      className="inline-block w-4 border-t-2"
                      style={{ borderColor: rel.color, borderStyle: rel.lineStyle }}
                    />
                    {rel.label}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {rel.directed ? "Dirigida →" : "Mutua ↔"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Directionality override */}
        <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2">
          <span className="text-xs text-slate-300">Mostrar flecha direccional</span>
          <button
            type="button"
            role="switch"
            aria-checked={resolved.directed}
            onClick={() => onUpdateEdge(edge.id, { directed: !resolved.directed })}
            className={cn(
              "relative h-5 w-9 rounded-full transition",
              resolved.directed ? "bg-violet-500" : "bg-white/15"
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform",
                resolved.directed ? "translate-x-4" : "translate-x-0"
              )}
            />
          </button>
        </div>

        {/* Custom label override */}
        <div>
          <label className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
            Etiqueta personalizada (opcional)
          </label>
          <input
            type="text"
            value={edge.label ?? ""}
            onChange={(e) =>
              onUpdateEdge(edge.id, { label: e.target.value }, `edge-label:${edge.id}`)
            }
            placeholder={`Por defecto: "${resolved.label}"`}
            className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#090b10] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-violet-400 focus:outline-none"
          />
        </div>

        {/* Interaction note */}
        <div>
          <label className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
            ¿Cómo interactúan?
          </label>
          <textarea
            rows={4}
            value={edge.note ?? ""}
            onChange={(e) =>
              onUpdateEdge(edge.id, { note: e.target.value }, `edge-note:${edge.id}`)
            }
            placeholder="Explicá la causa-efecto, condición o riesgo de esta relación…"
            className="mt-1.5 w-full resize-y rounded-xl border border-white/10 bg-[#090b10] p-2.5 text-xs leading-relaxed text-slate-200 placeholder:text-slate-600 focus:border-violet-400 focus:outline-none"
          />
        </div>
      </div>
    </aside>
  );
}
