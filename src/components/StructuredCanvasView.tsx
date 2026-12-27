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
import { ArrowRightLeft, LayoutGrid, Plus } from "lucide-react";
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
  resolveEdgeRelation,
  resolveNodeColor,
} from "@/lib/graph-utils";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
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
          degree: degreeMap.get(node.id)?.total ?? 0,
          pinned: node.pinned,
          dimmed,
          impactDistance,
          isSearchMatch: matchingSearchIds.has(node.id),
        },
      };
    });
  }, [visibleNodes, tagMap, degreeMap, selectedNodeId, impact, matchingSearchIds]);

  const [rfNodes, setRfNodes] = useState<IdeaCardFlowNode[]>(computedFlowNodes);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (!isDraggingRef.current) {
      setRfNodes(computedFlowNodes);
    }
  }, [computedFlowNodes]);

  const rfEdges = useMemo<RelationFlowEdge[]>(() => {
    return visibleEdges.map((edge) => {
      const rel = resolveEdgeRelation(edge, relationMap);
      const impacted = impact ? impact.edgeIds.has(edge.id) : false;
      const dimmed = Boolean(impact) && !impacted;

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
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
        },
      };
    });
  }, [visibleEdges, relationMap, selectedEdgeId, impact]);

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
    void setCenter(node.canvasPos.x + 124, node.canvasPos.y + 64, {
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

  const onPaneDoubleClick = useCallback(
    (event: React.MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target || !target.classList.contains("react-flow__pane")) return;
      const flowPos = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      const created = addNode({
        title: "Nueva idea",
        canvasPos: { x: Math.round(flowPos.x - 124), y: Math.round(flowPos.y - 50) },
        graphPos: { x: Math.round(flowPos.x * 0.55), y: Math.round(flowPos.y * 0.55) },
      });
      showToast(`Creada "${created.title}"`);
    },
    [addNode, screenToFlowPosition, showToast]
  );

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
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor={(n) => {
            const d = n.data as IdeaCardFlowNode["data"] | undefined;
            return d?.accentColor ?? "#8b5cf6";
          }}
          maskColor="rgba(9, 11, 16, 0.72)"
        />
      </ReactFlow>

      {/* Canvas Quick Actions Pill (top-center inside viewport) */}
      <div className="pointer-events-none absolute bottom-4 left-16 flex flex-wrap items-center gap-2">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/10 bg-[#11141d]/92 p-1.5 shadow-xl backdrop-blur">
          <button
            type="button"
            onClick={() => {
              const created = addNode({ title: "Nueva idea" });
              showToast(`Creada "${created.title}"`);
            }}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-violet-500/20 px-2.5 text-xs font-medium text-violet-200 transition hover:bg-violet-500/30"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tarjeta</span>
          </button>
          <button
            type="button"
            onClick={() => {
              autoArrangeCanvas();
              requestAnimationFrame(() => {
                void fitView({ padding: 0.2, duration: 320 });
              });
            }}
            title="Distribuir tarjetas automáticamente por importancia"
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
