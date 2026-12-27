"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type OnNodeDrag,
  type OnNodesChange,
} from "@xyflow/react";
import {
  ArrowRightLeft,
  Compass,
  LayoutGrid,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Star,
  X,
} from "lucide-react";
import type {
  Board,
  IdeaEdge,
  IdeaNode,
  ImpactAnalysis,
  RelationType,
  TagDefinition,
} from "@/types/graph";
import {
  buildDegreeMap,
  extractWikiLinks,
  resolveEdgeRelation,
  resolveNodeColor,
} from "@/lib/graph-utils";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";
import { IdeaCardNode, type IdeaCardFlowNode } from "./canvas/IdeaCardNode";
import { RelationEdge, type RelationFlowEdge } from "./canvas/RelationEdge";

// Hoisted static maps to avoid React Flow warning & re-renders
const NODE_TYPES = { ideaCard: IdeaCardNode };
const EDGE_TYPES = { relationEdge: RelationEdge };

interface StructuredCanvasViewProps {
  board: Board;
  visibleNodes: IdeaNode[];
  visibleEdges: IdeaEdge[];
  matchingSearchIds: Set<string>;
  impact: ImpactAnalysis | null;
}

function StructuredCanvasInner({
  board,
  visibleNodes,
  visibleEdges,
  matchingSearchIds,
  impact,
}: StructuredCanvasViewProps) {
  const { screenToFlowPosition, setCenter, fitView } = useReactFlow();

  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const selectedEdgeId = useWorkspaceStore((s) => s.selectedEdgeId);
  const filters = useWorkspaceStore((s) => s.filters);
  const compactCards = useWorkspaceStore((s) => s.compactCards);
  const showMiniMap = useWorkspaceStore((s) => s.showMiniMap);
  const focusRequestCounter = useWorkspaceStore((s) => s.focusRequestCounter);
  const focusRequestNodeId = useWorkspaceStore((s) => s.focusRequestNodeId);

  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const selectEdge = useWorkspaceStore((s) => s.selectEdge);
  const clearSelection = useWorkspaceStore((s) => s.clearSelection);
  const addNode = useWorkspaceStore((s) => s.addNode);
  const addEdge = useWorkspaceStore((s) => s.addEdge);
  const updateNodeCanvasPosition = useWorkspaceStore((s) => s.updateNodeCanvasPosition);
  const syncGraphToCanvas = useWorkspaceStore((s) => s.syncGraphToCanvas);
  const autoArrangeCanvas = useWorkspaceStore((s) => s.autoArrangeCanvas);
  const setCompactCards = useWorkspaceStore((s) => s.setCompactCards);
  const setShowMiniMap = useWorkspaceStore((s) => s.setShowMiniMap);
  const updateFilters = useWorkspaceStore((s) => s.updateFilters);
  const resetFilters = useWorkspaceStore((s) => s.resetFilters);
  const showToast = useWorkspaceStore((s) => s.showToast);

  const tagMap = useMemo(() => {
    const map = new Map<string, TagDefinition>();
    for (const t of board.tags) map.set(t.id, t);
    return map;
  }, [board.tags]);

  const relationMap = useMemo(() => {
    const map = new Map<string, RelationType>();
    for (const r of board.relationTypes) map.set(r.id, r);
    return map;
  }, [board.relationTypes]);

  const degreeMap = useMemo(
    () => buildDegreeMap(visibleNodes, visibleEdges),
    [visibleNodes, visibleEdges]
  );

  const computedFlowNodes = useMemo<IdeaCardFlowNode[]>(() => {
    return visibleNodes.map((node) => {
      const accentColor = resolveNodeColor(node, tagMap);
      const tags = node.tagIds
        .map((id) => tagMap.get(id))
        .filter((t): t is TagDefinition => Boolean(t));
      const impactDistance = impact?.distances.get(node.id);
      const dimmed = Boolean(impact) && impactDistance === undefined;
      const deg = degreeMap.get(node.id);

      return {
        id: node.id,
        type: "ideaCard",
        position: { x: node.canvasPos.x, y: node.canvasPos.y },
        selected: selectedNodeId === node.id,
        data: {
          title: node.title,
          notes: node.notes,
          accentColor,
          tags,
          status: node.status,
          featured: Boolean(node.featured),
          inDegree: deg?.in ?? 0,
          outDegree: deg?.out ?? 0,
          wikiLinkCount: extractWikiLinks(node.notes).length,
          pinned: node.pinned,
          compact: compactCards,
          dimmed,
          impactDistance,
          isSearchMatch: matchingSearchIds.has(node.id),
        },
      };
    });
  }, [
    visibleNodes,
    tagMap,
    degreeMap,
    selectedNodeId,
    impact,
    matchingSearchIds,
    compactCards,
  ]);

  const [rfNodes, setRfNodes] = useState<IdeaCardFlowNode[]>(computedFlowNodes);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (!isDraggingRef.current) {
      setRfNodes(computedFlowNodes);
    }
  }, [computedFlowNodes]);

  const rfNodePosMap = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    for (const n of rfNodes) map.set(n.id, n.position);
    return map;
  }, [rfNodes]);

  // Compute curvature offset for parallel edges between the same pair of cards
  const parallelOffsetMap = useMemo(() => {
    const buckets = new Map<string, string[]>();
    for (const e of visibleEdges) {
      const pairKey =
        e.source < e.target ? `${e.source}__${e.target}` : `${e.target}__${e.source}`;
      const list = buckets.get(pairKey) ?? [];
      list.push(e.id);
      buckets.set(pairKey, list);
    }
    const offsets = new Map<string, number>();
    for (const ids of buckets.values()) {
      if (ids.length === 1) {
        offsets.set(ids[0], 0);
      } else {
        ids.forEach((id, idx) => {
          offsets.set(id, (idx - (ids.length - 1) / 2) * 56);
        });
      }
    }
    return offsets;
  }, [visibleEdges]);

  const rfEdges = useMemo<RelationFlowEdge[]>(() => {
    return visibleEdges.map((edge) => {
      const rel = resolveEdgeRelation(edge, relationMap);
      const impacted = impact ? impact.edgeIds.has(edge.id) : false;
      const dimmed = Boolean(impact) && !impacted;

      const sPos = rfNodePosMap.get(edge.source);
      const tPos = rfNodePosMap.get(edge.target);
      let sourceHandle = "right";
      let targetHandle = "left";
      if (sPos && tPos) {
        const dx = tPos.x - sPos.x;
        const dy = tPos.y - sPos.y;
        if (Math.abs(dx) >= Math.abs(dy)) {
          sourceHandle = dx >= 0 ? "right" : "left";
          targetHandle = dx >= 0 ? "left" : "right";
        } else {
          sourceHandle = dy >= 0 ? "bottom" : "top";
          targetHandle = dy >= 0 ? "top" : "bottom";
        }
      }

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle,
        targetHandle,
        type: "relationEdge",
        selected: selectedEdgeId === edge.id,
        markerEnd: rel.directed
          ? {
              type: MarkerType.ArrowClosed,
              color: rel.color,
              width: 18,
              height: 18,
            }
          : undefined,
        data: {
          label: rel.label,
          color: rel.color,
          lineStyle: rel.lineStyle,
          dimmed,
          impacted,
          hasNote: Boolean(edge.note?.trim()),
          parallelOffset: parallelOffsetMap.get(edge.id) ?? 0,
        },
      };
    });
  }, [visibleEdges, relationMap, selectedEdgeId, impact, rfNodePosMap, parallelOffsetMap]);

  // Fit view when board switches
  const prevBoardIdRef = useRef(board.id);
  useEffect(() => {
    if (prevBoardIdRef.current !== board.id) {
      prevBoardIdRef.current = board.id;
      requestAnimationFrame(() => {
        void fitView({ padding: 0.2, duration: 280 });
      });
    }
  }, [board.id, fitView]);

  // Focus specific node when triggered from search/inspector
  useEffect(() => {
    if (!focusRequestNodeId || focusRequestCounter === 0) return;
    const node = visibleNodes.find((n) => n.id === focusRequestNodeId);
    if (!node) return;
    void setCenter(node.canvasPos.x + 134, node.canvasPos.y + 70, {
      zoom: 1.05,
      duration: 320,
    });
  }, [focusRequestCounter, focusRequestNodeId, visibleNodes, setCenter]);

  const onNodesChange: OnNodesChange<IdeaCardFlowNode> = useCallback((changes) => {
    setRfNodes((nds) => changes.applyTo(nds));
  }, []);

  const onNodeDragStart = useCallback(() => {
    isDraggingRef.current = true;
  }, []);

  const onNodeDragStop: OnNodeDrag<IdeaCardFlowNode> = useCallback(
    (_, node) => {
      isDraggingRef.current = false;
      updateNodeCanvasPosition(node.id, node.position, true);
    },
    [updateNodeCanvasPosition]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const created = addEdge(connection.source, connection.target);
      if (created) {
        showToast("Conexión creada en el Lienzo");
      }
    },
    [addEdge, showToast]
  );

  const onNodeDoubleClick = useCallback((_: React.MouseEvent, node: IdeaCardFlowNode) => {
    useWorkspaceStore.setState((s) => ({
      selectedNodeId: node.id,
      selectedEdgeId: null,
      titleFocusCounter: s.titleFocusCounter + 1,
      titleFocusNodeId: node.id,
    }));
  }, []);

  const onPaneDoubleClick = useCallback(
    (event: React.MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest(
          ".react-flow__node, .react-flow__edge, .react-flow__controls, .react-flow__minimap, button, input, select, textarea"
        )
      ) {
        return;
      }
      const flowPos = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      const created = addNode({
        title: "Nueva idea",
        canvasPos: { x: Math.round(flowPos.x - 134), y: Math.round(flowPos.y - 55) },
        graphPos: { x: Math.round(flowPos.x * 0.55), y: Math.round(flowPos.y * 0.55) },
        autoFocusTitle: true,
      });
      showToast(`Creada "${created.title}"`);
    },
    [addNode, screenToFlowPosition, showToast]
  );

  const impactOrigin = impact
    ? board.nodes.find((n) => n.id === impact.originId) ?? null
    : null;
  const featuredCount = visibleNodes.filter((n) => n.featured).length;

  return (
    <div
      className="relative h-full w-full bg-[#090b10]"
      onDoubleClick={onPaneDoubleClick}
    >
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        connectionMode={ConnectionMode.Loose}
        onNodesChange={onNodesChange}
        onNodeDragStart={onNodeDragStart}
        onNodeDragStop={onNodeDragStop}
        onConnect={onConnect}
        onNodeClick={(_, node) => selectNode(node.id)}
        onNodeDoubleClick={onNodeDoubleClick}
        onEdgeClick={(_, edge) => selectEdge(edge.id)}
        onPaneClick={() => clearSelection()}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.2}
        maxZoom={2.2}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={26}
          size={1.3}
          color="rgba(148, 163, 184, 0.16)"
        />
        <Controls position="bottom-left" showInteractive={false} />
        {showMiniMap ? (
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            nodeColor={(n) => {
              const d = n.data as IdeaCardFlowNode["data"] | undefined;
              return d?.featured ? "#f59e0b" : d?.accentColor ?? "#8b5cf6";
            }}
            maskColor="rgba(9, 11, 16, 0.72)"
          />
        ) : null}
      </ReactFlow>

      {/* Top-left floating badges */}
      <div className="pointer-events-none absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2">
        {impact && impactOrigin ? (
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-violet-400/35 bg-[#121626]/92 px-3 py-1.5 text-xs shadow-xl backdrop-blur">
            <Compass className="h-3.5 w-3.5 text-violet-400" />
            <span className="text-slate-300">
              Foco: <strong className="text-white">{impactOrigin.title}</strong>
            </span>
            <span className="rounded bg-violet-500/20 px-1.5 py-0.5 font-mono text-[10px] text-violet-200">
              {filters.focusDepth} {filters.focusDepth === 1 ? "salto" : "saltos"} ·{" "}
              {Math.max(0, impact.distances.size - 1)} alcanzadas
            </span>
            <button
              type="button"
              onClick={() => updateFilters({ focusMode: false })}
              title="Salir del Modo Foco"
              className="ml-1 rounded p-0.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {featuredCount > 0 ? (
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-amber-400/25 bg-[#161322]/88 px-2.5 py-1.5 text-[11px] text-amber-200 shadow-lg backdrop-blur">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            <span>
              {featuredCount === 1
                ? "1 ficha central"
                : `${featuredCount} fichas centrales`}
            </span>
          </div>
        ) : null}
      </div>

      {/* Empty state if filters hide all cards */}
      {visibleNodes.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="pointer-events-auto rounded-2xl border border-white/10 bg-[#11141d]/95 px-6 py-5 text-center shadow-2xl backdrop-blur">
            <p className="text-sm font-medium text-slate-200">
              No hay tarjetas visibles con los filtros actuales
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Limpiá los filtros o hacé doble clic para crear una nueva idea.
            </p>
            {board.nodes.length > 0 ? (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Limpiar filtros
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Canvas Quick Actions Pill */}
      <div className="pointer-events-none absolute bottom-4 left-16 z-20 flex flex-wrap items-center gap-2">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/10 bg-[#11141d]/92 p-1.5 shadow-xl backdrop-blur">
          <button
            type="button"
            onClick={() => {
              const created = addNode({ title: "Nueva idea", autoFocusTitle: true });
              showToast(`Creada "${created.title}"`);
            }}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-violet-500/20 px-2.5 text-xs font-medium text-violet-200 transition hover:bg-violet-500/30"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Ficha</span>
          </button>
          <button
            type="button"
            onClick={() => setCompactCards(!compactCards)}
            title={compactCards ? "Mostrar notas completas en fichas" : "Modo compacto de fichas"}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition",
              compactCards
                ? "bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
            )}
          >
            {compactCards ? (
              <Maximize2 className="h-3.5 w-3.5" />
            ) : (
              <Minimize2 className="h-3.5 w-3.5" />
            )}
            <span>{compactCards ? "Detalladas" : "Compactas"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMiniMap(!showMiniMap)}
            title={showMiniMap ? "Ocultar minimapa" : "Mostrar minimapa"}
            aria-pressed={showMiniMap}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition",
              showMiniMap
                ? "bg-white/10 text-slate-100 hover:bg-white/15"
                : "text-slate-400 hover:bg-white/10 hover:text-white"
            )}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>Minimapa</span>
          </button>
          <button
            type="button"
            onClick={() => {
              autoArrangeCanvas();
              requestAnimationFrame(() => {
                void fitView({ padding: 0.2, duration: 320 });
              });
            }}
            title="Distribuir fichas por centralidad sin superponerlas"
            className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Auto-ordenar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              syncGraphToCanvas();
              requestAnimationFrame(() => {
                void fitView({ padding: 0.2, duration: 320 });
              });
            }}
            title="Copiar la distribución descubierta por la física del Grafo al Lienzo"
            className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            <span>Traer del Grafo</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function StructuredCanvasView(props: StructuredCanvasViewProps) {
  return (
    <ReactFlowProvider>
      <StructuredCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
