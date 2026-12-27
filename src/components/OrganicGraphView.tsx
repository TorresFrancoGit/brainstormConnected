"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from "d3-zoom";
import {
  Compass,
  Crosshair,
  Link2,
  Maximize2,
  Minus,
  Pause,
  Pin,
  Play,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import type {
  Board,
  IdeaEdge,
  IdeaNode,
  ImpactAnalysis,
  Point,
  RelationType,
  TagDefinition,
} from "@/types/graph";
import {
  buildDegreeMap,
  resolveEdgeRelation,
  resolveNodeColor,
} from "@/lib/graph-utils";
import { liveGraphPositions } from "@/lib/live-graph-positions";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";

interface SimNode extends SimulationNodeDatum {
  id: string;
  x: number;
  y: number;
  fx?: number | null;
  fy?: number | null;
}

interface SimLink extends SimulationLinkDatum<SimNode> {
  id: string;
  source: string | SimNode;
  target: string | SimNode;
}

interface OrganicGraphViewProps {
  board: Board;
  visibleNodes: IdeaNode[];
  visibleEdges: IdeaEdge[];
  matchingSearchIds: Set<string>;
  impact: ImpactAnalysis | null;
}

interface RenderPropsRef {
  nodes: IdeaNode[];
  edges: IdeaEdge[];
  nodeMap: Map<string, IdeaNode>;
  tagMap: Map<string, TagDefinition>;
  relationMap: Map<string, RelationType>;
  degreeMap: Map<string, { in: number; out: number; total: number }>;
  matchingSearchIds: Set<string>;
  impact: ImpactAnalysis | null;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  hoveredNodeId: string | null;
  hoveredEdgeId: string | null;
  showLabels: "auto" | "always" | "hover";
  showEdgeLabels: "auto" | "always" | "hover";
  defaultRelColor: string;
  defaultRelLabel: string;
}

function getNodeRadius(degree: number): number {
  return Math.min(22, 9 + Math.sqrt(degree) * 3.1);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(139, 92, 246, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getQuadraticPoint(
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  tx: number,
  ty: number,
  t: number
): Point {
  const inv = 1 - t;
  return {
    x: inv * inv * sx + 2 * inv * t * cx + t * t * tx,
    y: inv * inv * sy + 2 * inv * t * cy + t * t * ty,
  };
}

function distanceToQuadratic(
  px: number,
  py: number,
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  tx: number,
  ty: number
): number {
  let min = Infinity;
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const pt = getQuadraticPoint(sx, sy, cx, cy, tx, ty, i / steps);
    const d = Math.hypot(px - pt.x, py - pt.y);
    if (d < min) min = d;
  }
  return min;
}

export function OrganicGraphView({
  board,
  visibleNodes,
  visibleEdges,
  matchingSearchIds,
  impact,
}: OrganicGraphViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const selectedEdgeId = useWorkspaceStore((s) => s.selectedEdgeId);
  const filters = useWorkspaceStore((s) => s.filters);
  const physics = useWorkspaceStore((s) => s.physics);
  const connectMode = useWorkspaceStore((s) => s.connectMode);
  const defaultRelationTypeId = useWorkspaceStore((s) => s.defaultRelationTypeId);
  const focusRequestCounter = useWorkspaceStore((s) => s.focusRequestCounter);
  const focusRequestNodeId = useWorkspaceStore((s) => s.focusRequestNodeId);

  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const selectEdge = useWorkspaceStore((s) => s.selectEdge);
  const clearSelection = useWorkspaceStore((s) => s.clearSelection);
  const addNode = useWorkspaceStore((s) => s.addNode);
  const addEdge = useWorkspaceStore((s) => s.addEdge);
  const setConnectMode = useWorkspaceStore((s) => s.setConnectMode);
  const updatePhysics = useWorkspaceStore((s) => s.updatePhysics);
  const updateFilters = useWorkspaceStore((s) => s.updateFilters);
  const resetFilters = useWorkspaceStore((s) => s.resetFilters);
  const updateNodeGraphPosition = useWorkspaceStore((s) => s.updateNodeGraphPosition);
  const batchUpdateGraphPositions = useWorkspaceStore((s) => s.batchUpdateGraphPositions);
  const showToast = useWorkspaceStore((s) => s.showToast);

  const [cursorStyle, setCursorStyle] = useState<string>("grab");

  const nodeMap = useMemo(() => {
    const map = new Map<string, IdeaNode>();
    for (const n of visibleNodes) map.set(n.id, n);
    return map;
  }, [visibleNodes]);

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

  const defaultRel = relationMap.get(defaultRelationTypeId) ?? board.relationTypes[0];

  // Structural topology key: prevents editing node titles/notes/tags from restarting physics!
  const topologyKey = useMemo(() => {
    const nKey = visibleNodes.map((n) => `${n.id}:${n.pinned ? 1 : 0}`).join("|");
    const eKey = visibleEdges.map((e) => `${e.id}:${e.source}>${e.target}`).join("|");
    return `${board.id}#${nKey}#${eKey}`;
  }, [board.id, visibleNodes, visibleEdges]);

  // Mutable high-frequency refs (zero React re-renders during physics & hover)
  const simRef = useRef<Simulation<SimNode, SimLink> | null>(null);
  const simNodesRef = useRef<Map<string, SimNode>>(new Map());
  const simLinksRef = useRef<SimLink[]>([]);
  const transformRef = useRef<ZoomTransform>(zoomIdentity);
  const zoomBehaviorRef = useRef<ZoomBehavior<HTMLCanvasElement, unknown> | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 900, height: 600 });
  const hoveredNodeRef = useRef<string | null>(null);
  const hoveredEdgeRef = useRef<string | null>(null);

  const dragStateRef = useRef<{
    mode: "none" | "move-node" | "connect-node";
    nodeId: string | null;
    startScreen: Point;
    moved: boolean;
    pointerWorld: Point;
    targetNodeId: string | null;
  }>({
    mode: "none",
    nodeId: null,
    startScreen: { x: 0, y: 0 },
    moved: false,
    pointerWorld: { x: 0, y: 0 },
    targetNodeId: null,
  });

  const connectModeRef = useRef(connectMode);
  connectModeRef.current = connectMode;
  const physicsRef = useRef(physics);
  physicsRef.current = physics;

  const renderPropsRef = useRef<RenderPropsRef>({
    nodes: visibleNodes,
    edges: visibleEdges,
    nodeMap,
    tagMap,
    relationMap,
    degreeMap,
    matchingSearchIds,
    impact,
    selectedNodeId,
    selectedEdgeId,
    hoveredNodeId: null,
    hoveredEdgeId: null,
    showLabels: physics.showLabels,
    showEdgeLabels: physics.showEdgeLabels,
    defaultRelColor: defaultRel?.color ?? "#8b5cf6",
    defaultRelLabel: defaultRel?.label ?? "Relacionado",
  });

  renderPropsRef.current = {
    nodes: visibleNodes,
    edges: visibleEdges,
    nodeMap,
    tagMap,
    relationMap,
    degreeMap,
    matchingSearchIds,
    impact,
    selectedNodeId,
    selectedEdgeId,
    hoveredNodeId: hoveredNodeRef.current,
    hoveredEdgeId: hoveredEdgeRef.current,
    showLabels: physics.showLabels,
    showEdgeLabels: physics.showEdgeLabels,
    defaultRelColor: defaultRel?.color ?? "#8b5cf6",
    defaultRelLabel: defaultRel?.label ?? "Relacionado",
  };

  // Precompute curvature offsets for parallel edges between same pair
  const edgeCurveMapRef = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    const pairBuckets = new Map<string, string[]>();
    for (const edge of visibleEdges) {
      const pairKey =
        edge.source < edge.target
          ? `${edge.source}__${edge.target}`
          : `${edge.target}__${edge.source}`;
      const list = pairBuckets.get(pairKey) ?? [];
      list.push(edge.id);
      pairBuckets.set(pairKey, list);
    }
    const curves = new Map<string, number>();
    for (const ids of pairBuckets.values()) {
      if (ids.length === 1) {
        curves.set(ids[0], 0);
      } else {
        ids.forEach((id, index) => {
          const offset = (index - (ids.length - 1) / 2) * 34;
          curves.set(id, offset);
        });
      }
    }
    edgeCurveMapRef.current = curves;
  }, [visibleEdges]);

  const flushLivePositions = useCallback(() => {
    const snapshot = new Map<string, Point>();
    for (const [id, sn] of simNodesRef.current.entries()) {
      const pt = { x: sn.x, y: sn.y };
      liveGraphPositions.set(id, pt);
      snapshot.set(id, pt);
    }
    if (snapshot.size > 0) {
      batchUpdateGraphPositions(snapshot);
    }
  }, [batchUpdateGraphPositions]);

  // Fit graph nicely into viewport
  const fitToView = useCallback(() => {
    const canvas = canvasRef.current;
    const zb = zoomBehaviorRef.current;
    if (!canvas || !zb) return;

    const { width, height } = sizeRef.current;
    const simNodes = Array.from(simNodesRef.current.values());
    if (simNodes.length === 0) {
      const identity = zoomIdentity.translate(width / 2, height / 2).scale(1);
      select(canvas).call(zb.transform, identity);
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of simNodes) {
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
    }

    const padding = 110;
    const spanX = Math.max(220, maxX - minX + padding * 2);
    const spanY = Math.max(220, maxY - minY + padding * 2);
    const scale = Math.min(1.45, Math.max(0.32, Math.min(width / spanX, height / spanY)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const nextTransform = zoomIdentity
      .translate(width / 2 - cx * scale, height / 2 - cy * scale)
      .scale(scale);

    select(canvas).call(zb.transform, nextTransform);
  }, []);

  const zoomByFactor = useCallback((factor: number) => {
    const canvas = canvasRef.current;
    const zb = zoomBehaviorRef.current;
    if (!canvas || !zb) return;
    select(canvas).call(zb.scaleBy, factor);
  }, []);

  // Synchronize board topology into D3 simulation ONLY when topology or pinning changes
  const prevBoardIdRef = useRef<string>(board.id);
  const prevTopologyKeyRef = useRef<string>("");
  useEffect(() => {
    if (prevTopologyKeyRef.current === topologyKey && simRef.current) {
      return;
    }
    prevTopologyKeyRef.current = topologyKey;

    const boardChanged = prevBoardIdRef.current !== board.id;
    prevBoardIdRef.current = board.id;

    if (boardChanged) {
      liveGraphPositions.clear();
    }

    const existing = boardChanged ? new Map<string, SimNode>() : simNodesRef.current;
    const nextMap = new Map<string, SimNode>();
    const rpNodes = renderPropsRef.current.nodes;
    const rpEdges = renderPropsRef.current.edges;

    for (const node of rpNodes) {
      const prev = existing.get(node.id);
      const x = prev ? prev.x : node.graphPos?.x ?? node.canvasPos.x * 0.55;
      const y = prev ? prev.y : node.graphPos?.y ?? node.canvasPos.y * 0.55;
      const simNode: SimNode = prev ?? { id: node.id, x, y };
      simNode.x = x;
      simNode.y = y;

      if (node.pinned) {
        simNode.fx = x;
        simNode.fy = y;
      } else if (
        dragStateRef.current.mode !== "move-node" ||
        dragStateRef.current.nodeId !== node.id
      ) {
        simNode.fx = null;
        simNode.fy = null;
      }

      nextMap.set(node.id, simNode);
      liveGraphPositions.set(node.id, { x: simNode.x, y: simNode.y });
    }

    simNodesRef.current = nextMap;
    const simNodesArray = Array.from(nextMap.values());
    const simLinksArray: SimLink[] = rpEdges
      .filter((e) => nextMap.has(e.source) && nextMap.has(e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
      }));
    simLinksRef.current = simLinksArray;

    if (!simRef.current) {
      const p = physicsRef.current;
      const sim = forceSimulation<SimNode>(simNodesArray)
        .force(
          "link",
          forceLink<SimNode, SimLink>(simLinksArray)
            .id((d) => d.id)
            .distance(p.linkDistance)
            .strength(0.55)
        )
        .force("charge", forceManyBody<SimNode>().strength(p.chargeStrength))
        .force("x", forceX<SimNode>(0).strength(p.centerStrength))
        .force("y", forceY<SimNode>(0).strength(p.centerStrength))
        .force("center", forceCenter<SimNode>(0, 0).strength(0.02))
        .force(
          "collide",
          forceCollide<SimNode>().radius((d) => {
            const deg = renderPropsRef.current.degreeMap.get(d.id)?.total ?? 0;
            return getNodeRadius(deg) + 18;
          })
        )
        .alphaDecay(0.035);

      sim.on("tick", () => {
        for (const [id, sn] of simNodesRef.current.entries()) {
          liveGraphPositions.set(id, { x: sn.x, y: sn.y });
        }
      });

      sim.on("end", () => {
        flushLivePositions();
      });

      if (p.paused) {
        sim.stop();
      }
      simRef.current = sim;
    } else {
      const sim = simRef.current;
      sim.nodes(simNodesArray);
      const linkForce = sim.force("link") as
        | ReturnType<typeof forceLink<SimNode, SimLink>>
        | undefined;
      if (linkForce) {
        linkForce.links(simLinksArray);
      }
      if (!physicsRef.current.paused) {
        sim.alpha(boardChanged ? 0.85 : 0.35).restart();
      }
    }

    if (boardChanged) {
      requestAnimationFrame(() => fitToView());
    }
  }, [board.id, topologyKey, flushLivePositions, fitToView]);

  // Pan to node when requested (declared AFTER topology sync so newly created nodes exist!)
  useEffect(() => {
    if (!focusRequestNodeId || focusRequestCounter === 0) return;
    const simNode = simNodesRef.current.get(focusRequestNodeId);
    const canvas = canvasRef.current;
    const zb = zoomBehaviorRef.current;
    if (!simNode || !canvas || !zb) return;

    const { width, height } = sizeRef.current;
    const scale = Math.max(transformRef.current.k, 1.15);
    const nextTransform = zoomIdentity
      .translate(width / 2 - simNode.x * scale, height / 2 - simNode.y * scale)
      .scale(scale);
    select(canvas).call(zb.transform, nextTransform);
  }, [focusRequestCounter, focusRequestNodeId]);

  // Apply live physics slider adjustments
  const firstPhysicsSyncRef = useRef(true);
  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    if (firstPhysicsSyncRef.current) {
      firstPhysicsSyncRef.current = false;
      return;
    }

    const linkForce = sim.force("link") as
      | ReturnType<typeof forceLink<SimNode, SimLink>>
      | undefined;
    if (linkForce) linkForce.distance(physics.linkDistance);

    const chargeForce = sim.force("charge") as ReturnType<typeof forceManyBody<SimNode>> | undefined;
    if (chargeForce) chargeForce.strength(physics.chargeStrength);

    const xForce = sim.force("x") as ReturnType<typeof forceX<SimNode>> | undefined;
    const yForce = sim.force("y") as ReturnType<typeof forceY<SimNode>> | undefined;
    if (xForce) xForce.strength(physics.centerStrength);
    if (yForce) yForce.strength(physics.centerStrength);

    if (physics.paused) {
      sim.stop();
      flushLivePositions();
    } else {
      sim.alpha(0.35).restart();
    }
  }, [
    physics.paused,
    physics.chargeStrength,
    physics.linkDistance,
    physics.centerStrength,
    flushLivePositions,
  ]);

  // Flush coordinates & cleanup simulation on unmount (e.g. when switching to Canvas view)
  useEffect(() => {
    return () => {
      simRef.current?.stop();
      const snapshot = new Map<string, Point>();
      for (const [id, sn] of simNodesRef.current.entries()) {
        liveGraphPositions.set(id, { x: sn.x, y: sn.y });
        snapshot.set(id, { x: sn.x, y: sn.y });
      }
      if (snapshot.size > 0) {
        useWorkspaceStore.getState().batchUpdateGraphPositions(snapshot);
      }
    };
  }, []);

  // Setup Canvas ResizeObserver, d3-zoom, and 60 FPS render loop
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sizeRef.current = { width: rect.width, height: rect.height };
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const screenToWorld = (clientX: number, clientY: number): Point => {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const t = transformRef.current;
      return {
        x: (sx - t.x) / t.k,
        y: (sy - t.y) / t.k,
      };
    };

    const findNodeAt = (world: Point): SimNode | null => {
      const rp = renderPropsRef.current;
      let hit: SimNode | null = null;
      let bestDist = Infinity;
      for (const sn of simNodesRef.current.values()) {
        const deg = rp.degreeMap.get(sn.id)?.total ?? 0;
        const r = getNodeRadius(deg) + 6 / Math.max(0.5, transformRef.current.k);
        const d = Math.hypot(world.x - sn.x, world.y - sn.y);
        if (d <= r && d < bestDist) {
          bestDist = d;
          hit = sn;
        }
      }
      return hit;
    };

    const findEdgeAt = (world: Point): IdeaEdge | null => {
      const rp = renderPropsRef.current;
      const threshold = 12 / Math.max(0.5, transformRef.current.k);
      let best: IdeaEdge | null = null;
      let bestDist = threshold;

      for (const edge of rp.edges) {
        const s = simNodesRef.current.get(edge.source);
        const t = simNodesRef.current.get(edge.target);
        if (!s || !t) continue;
        const curve = edgeCurveMapRef.current.get(edge.id) ?? 0;
        const mx = (s.x + t.x) / 2;
        const my = (s.y + t.y) / 2;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const len = Math.hypot(dx, dy) || 1;
        const cx = mx - (dy / len) * curve;
        const cy = my + (dx / len) * curve;

        const d = distanceToQuadratic(world.x, world.y, s.x, s.y, cx, cy, t.x, t.y);
        if (d < bestDist) {
          bestDist = d;
          best = edge;
        }
      }
      return best;
    };

    const zb = zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.2, 4])
      .filter((event: Event) => {
        if (event.type === "dblclick") return false;
        if (event.type === "wheel") return true;
        if (event.type === "mousedown" || event.type === "pointerdown") {
          const me = event as MouseEvent;
          if (me.button !== 0) return false;
          const world = screenToWorld(me.clientX, me.clientY);
          if (findNodeAt(world)) return false;
        }
        return true;
      })
      .on("zoom", (event) => {
        transformRef.current = event.transform;
      });

    zoomBehaviorRef.current = zb;
    const d3Canvas = select(canvas);
    d3Canvas.call(zb);

    // Center initial camera
    const { width, height } = sizeRef.current;
    d3Canvas.call(zb.transform, zoomIdentity.translate(width / 2, height / 2).scale(0.95));
    requestAnimationFrame(() => fitToView());

    let backgroundDownPos: Point | null = null;

    // Pointer interaction handlers
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const world = screenToWorld(e.clientX, e.clientY);
      const hitNode = findNodeAt(world);

      if (hitNode) {
        backgroundDownPos = null;
        canvas.setPointerCapture(e.pointerId);
        const startConnect = e.shiftKey || connectModeRef.current;
        dragStateRef.current = {
          mode: startConnect ? "connect-node" : "move-node",
          nodeId: hitNode.id,
          startScreen: { x: e.clientX, y: e.clientY },
          moved: false,
          pointerWorld: world,
          targetNodeId: null,
        };
        if (!startConnect) {
          hitNode.fx = hitNode.x;
          hitNode.fy = hitNode.y;
          if (!physicsRef.current.paused) {
            simRef.current?.alphaTarget(0.28).restart();
          }
          setCursorStyle("grabbing");
        } else {
          setCursorStyle("crosshair");
        }
      } else {
        backgroundDownPos = { x: e.clientX, y: e.clientY };
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const world = screenToWorld(e.clientX, e.clientY);
      const drag = dragStateRef.current;

      if (drag.mode === "move-node" && drag.nodeId) {
        const dist = Math.hypot(
          e.clientX - drag.startScreen.x,
          e.clientY - drag.startScreen.y
        );
        if (dist > 3) drag.moved = true;

        const sn = simNodesRef.current.get(drag.nodeId);
        if (sn) {
          sn.x = world.x;
          sn.y = world.y;
          sn.fx = world.x;
          sn.fy = world.y;
          liveGraphPositions.set(sn.id, { x: sn.x, y: sn.y });
        }
        return;
      }

      if (drag.mode === "connect-node" && drag.nodeId) {
        drag.moved = true;
        drag.pointerWorld = world;
        const target = findNodeAt(world);
        drag.targetNodeId = target && target.id !== drag.nodeId ? target.id : null;
        return;
      }

      // Hover detection
      const hitNode = findNodeAt(world);
      if (hitNode) {
        hoveredNodeRef.current = hitNode.id;
        hoveredEdgeRef.current = null;
        setCursorStyle(connectModeRef.current ? "crosshair" : "pointer");
      } else {
        hoveredNodeRef.current = null;
        const hitEdge = findEdgeAt(world);
        hoveredEdgeRef.current = hitEdge ? hitEdge.id : null;
        setCursorStyle(hitEdge ? "pointer" : connectModeRef.current ? "crosshair" : "grab");
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      const world = screenToWorld(e.clientX, e.clientY);

      if (drag.mode === "move-node" && drag.nodeId) {
        const sn = simNodesRef.current.get(drag.nodeId);
        const idea = renderPropsRef.current.nodeMap.get(drag.nodeId);

        if (!physicsRef.current.paused) {
          simRef.current?.alphaTarget(0);
        }

        if (sn) {
          const shouldPin = idea?.pinned || (drag.moved && e.altKey);
          if (!shouldPin) {
            sn.fx = null;
            sn.fy = null;
          }
          if (drag.moved) {
            liveGraphPositions.set(sn.id, { x: sn.x, y: sn.y });
            updateNodeGraphPosition(drag.nodeId, { x: sn.x, y: sn.y }, shouldPin);
            if (e.altKey && !idea?.pinned) {
              showToast(`"${idea?.title}" fijado en posición`);
            }
          } else {
            selectNode(drag.nodeId);
          }
        }
      } else if (drag.mode === "connect-node" && drag.nodeId) {
        const target = findNodeAt(world);
        if (target && target.id !== drag.nodeId) {
          const created = addEdge(drag.nodeId, target.id);
          if (created) {
            const srcTitle = renderPropsRef.current.nodeMap.get(drag.nodeId)?.title ?? "";
            const tgtTitle = renderPropsRef.current.nodeMap.get(target.id)?.title ?? "";
            showToast(`Conectado: ${srcTitle} → ${tgtTitle}`);
          }
        } else if (!drag.moved) {
          selectNode(drag.nodeId);
        }
      }

      dragStateRef.current = {
        mode: "none",
        nodeId: null,
        startScreen: { x: 0, y: 0 },
        moved: false,
        pointerWorld: world,
        targetNodeId: null,
      };
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
      setCursorStyle(connectModeRef.current ? "crosshair" : "grab");
    };

    const onClick = (e: MouseEvent) => {
      if (backgroundDownPos) {
        const panDist = Math.hypot(
          e.clientX - backgroundDownPos.x,
          e.clientY - backgroundDownPos.y
        );
        backgroundDownPos = null;
        if (panDist > 5) return;
      }
      const world = screenToWorld(e.clientX, e.clientY);
      const hitNode = findNodeAt(world);
      if (hitNode) return;
      const hitEdge = findEdgeAt(world);
      if (hitEdge) {
        selectEdge(hitEdge.id);
      } else {
        clearSelection();
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      e.preventDefault();
      const world = screenToWorld(e.clientX, e.clientY);
      const hitNode = findNodeAt(world);
      if (hitNode) {
        selectNode(hitNode.id, true);
        return;
      }
      const created = addNode({
        title: "Nueva idea",
        graphPos: { x: Math.round(world.x), y: Math.round(world.y) },
        canvasPos: { x: Math.round(world.x * 1.7), y: Math.round(world.y * 1.5) },
        autoFocusTitle: true,
      });
      showToast(`Creada "${created.title}"`);
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("click", onClick);
    canvas.addEventListener("dblclick", onDoubleClick);

    // 60 FPS Draw Loop
    let rafId = 0;

    const draw = (time: number) => {
      const rp = renderPropsRef.current;
      const { width, height } = sizeRef.current;
      const t = transformRef.current;

      ctx.clearRect(0, 0, width, height);

      // Background subtle dot matrix
      const dotStep = 36 * t.k;
      if (dotStep >= 14) {
        ctx.fillStyle = "rgba(148, 163, 184, 0.11)";
        const offsetX = ((t.x % dotStep) + dotStep) % dotStep;
        const offsetY = ((t.y % dotStep) + dotStep) % dotStep;
        for (let x = offsetX; x < width; x += dotStep) {
          for (let y = offsetY; y < height; y += dotStep) {
            ctx.fillRect(x, y, 1.4, 1.4);
          }
        }
      }

      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(t.k, t.k);

      // Compute active neighborhood for hover dimming (when Focus/Impact mode is off)
      const hoveredNodeId = hoveredNodeRef.current;
      const hoveredEdgeId = hoveredEdgeRef.current;
      const hoverNeighbors = new Set<string>();
      const hoverEdges = new Set<string>();

      if (!rp.impact && hoveredNodeId) {
        hoverNeighbors.add(hoveredNodeId);
        for (const edge of rp.edges) {
          if (edge.source === hoveredNodeId || edge.target === hoveredNodeId) {
            hoverEdges.add(edge.id);
            hoverNeighbors.add(edge.source);
            hoverNeighbors.add(edge.target);
          }
        }
      }

      const isDimming = Boolean(rp.impact) || Boolean(hoveredNodeId);

      // 1. Draw Edges
      for (const edge of rp.edges) {
        const s = simNodesRef.current.get(edge.source);
        const target = simNodesRef.current.get(edge.target);
        if (!s || !target) continue;

        const rel = resolveEdgeRelation(edge, rp.relationMap);
        const isSelected = rp.selectedEdgeId === edge.id;
        const isHovered = hoveredEdgeId === edge.id;
        const isImpacted = rp.impact ? rp.impact.edgeIds.has(edge.id) : false;
        const isHoverHighlighted = hoverEdges.has(edge.id);

        const highlighted = isSelected || isHovered || isImpacted || isHoverHighlighted;
        const alpha = isDimming ? (highlighted ? 0.92 : 0.1) : 0.48;

        const curve = edgeCurveMapRef.current.get(edge.id) ?? 0;
        const mx = (s.x + target.x) / 2;
        const my = (s.y + target.y) / 2;
        const dx = target.x - s.x;
        const dy = target.y - s.y;
        const len = Math.hypot(dx, dy);
        const safeLen = len || 1;
        const cx = mx - (dy / safeLen) * curve;
        const cy = my + (dx / safeLen) * curve;

        // Edge stroke
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(cx, cy, target.x, target.y);

        if (rel.lineStyle === "dashed") {
          ctx.setLineDash([7, 5]);
        } else if (rel.lineStyle === "dotted") {
          ctx.setLineDash([2.5, 4.5]);
        } else {
          ctx.setLineDash([]);
        }

        if (isImpacted && rp.impact) {
          ctx.lineDashOffset = -(time * 0.025);
        }

        ctx.strokeStyle = hexToRgba(rel.color, alpha);
        ctx.lineWidth = isSelected || isHovered ? 2.8 : highlighted ? 2.1 : 1.35;
        ctx.stroke();
        ctx.setLineDash([]);

        // Directional arrowhead stopped nicely at target node's border
        if (rel.directed && len > 2) {
          const targetDeg = rp.degreeMap.get(edge.target)?.total ?? 0;
          const targetRadius = getNodeRadius(targetDeg) + 4;
          const tEnd = Math.max(0.1, 1 - targetRadius / safeLen);
          const tip = getQuadraticPoint(s.x, s.y, cx, cy, target.x, target.y, tEnd);
          const before = getQuadraticPoint(
            s.x,
            s.y,
            cx,
            cy,
            target.x,
            target.y,
            Math.max(0, tEnd - 0.06)
          );
          const angle = Math.atan2(tip.y - before.y, tip.x - before.x);
          const headLen = highlighted ? 9 : 7.5;

          ctx.fillStyle = hexToRgba(rel.color, Math.min(1, alpha + 0.15));
          ctx.beginPath();
          ctx.moveTo(tip.x, tip.y);
          ctx.lineTo(
            tip.x - headLen * Math.cos(angle - Math.PI / 6),
            tip.y - headLen * Math.sin(angle - Math.PI / 6)
          );
          ctx.lineTo(
            tip.x - headLen * Math.cos(angle + Math.PI / 6),
            tip.y - headLen * Math.sin(angle + Math.PI / 6)
          );
          ctx.closePath();
          ctx.fill();
        }

        // Edge label pill
        const shouldShowEdgeLabel =
          isSelected ||
          isHovered ||
          isImpacted ||
          (rp.showEdgeLabels === "always" && (!isDimming || highlighted)) ||
          (rp.showEdgeLabels === "auto" &&
            (highlighted || t.k >= 1.15) &&
            (!isDimming || highlighted));

        if (shouldShowEdgeLabel) {
          const mid = getQuadraticPoint(s.x, s.y, cx, cy, target.x, target.y, 0.5);
          ctx.font = "600 9.5px 'Segoe UI', system-ui, sans-serif";
          const textWidth = ctx.measureText(rel.label).width;
          const padX = 6;
          const pillW = textWidth + padX * 2;
          const pillH = 16;

          ctx.fillStyle = "rgba(11, 13, 20, 0.9)";
          ctx.strokeStyle = hexToRgba(rel.color, highlighted ? 0.85 : 0.45);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(mid.x - pillW / 2, mid.y - pillH / 2, pillW, pillH, 999);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = highlighted ? "#f8fafc" : "#cbd5e1";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(rel.label, mid.x, mid.y + 0.5);
        }

        ctx.restore();
      }

      // 2. Draw active drag-to-connect preview line
      const drag = dragStateRef.current;
      if (drag.mode === "connect-node" && drag.nodeId) {
        const src = simNodesRef.current.get(drag.nodeId);
        if (src) {
          const endPt = drag.targetNodeId
            ? simNodesRef.current.get(drag.targetNodeId) ?? drag.pointerWorld
            : drag.pointerWorld;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(src.x, src.y);
          ctx.lineTo(endPt.x, endPt.y);
          ctx.setLineDash([6, 4]);
          ctx.strokeStyle = rp.defaultRelColor;
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.setLineDash([]);

          const mx = (src.x + endPt.x) / 2;
          const my = (src.y + endPt.y) / 2;
          ctx.font = "600 10px 'Segoe UI', system-ui, sans-serif";
          const textW = ctx.measureText(rp.defaultRelLabel).width + 14;
          ctx.fillStyle = "#11141d";
          ctx.strokeStyle = rp.defaultRelColor;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(mx - textW / 2, my - 9, textW, 18, 999);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#f8fafc";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(rp.defaultRelLabel, mx, my + 0.5);
          ctx.restore();
        }
      }

      // 3. Draw Nodes
      for (const node of rp.nodes) {
        const sn = simNodesRef.current.get(node.id);
        if (!sn) continue;

        const deg = rp.degreeMap.get(node.id)?.total ?? 0;
        const r = getNodeRadius(deg);
        const baseColor = resolveNodeColor(node, rp.tagMap);

        const isSelected = rp.selectedNodeId === node.id;
        const isHovered = hoveredNodeId === node.id;
        const isConnectTarget = drag.mode === "connect-node" && drag.targetNodeId === node.id;
        const isSearchMatch = rp.matchingSearchIds.has(node.id);
        const impactDist = rp.impact?.distances.get(node.id);
        const isInImpact = impactDist !== undefined;
        const isHoverNeighbor = hoverNeighbors.has(node.id);

        const active =
          isSelected ||
          isHovered ||
          isConnectTarget ||
          isSearchMatch ||
          isInImpact ||
          isHoverNeighbor;
        const alpha = isDimming ? (active ? 1 : 0.14) : 1;

        ctx.save();
        ctx.globalAlpha = alpha;

        if (isSelected || isHovered || isConnectTarget || impactDist === 0) {
          const pulse = impactDist === 0 ? 4 + Math.sin(time * 0.005) * 2.5 : 5;
          const grad = ctx.createRadialGradient(sn.x, sn.y, r * 0.7, sn.x, sn.y, r + pulse + 9);
          grad.addColorStop(0, hexToRgba(baseColor, 0.45));
          grad.addColorStop(1, hexToRgba(baseColor, 0));
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sn.x, sn.y, r + pulse + 9, 0, Math.PI * 2);
          ctx.fill();
        }

        if (isInImpact && impactDist > 0) {
          ctx.beginPath();
          ctx.arc(sn.x, sn.y, r + 4.5, 0, Math.PI * 2);
          ctx.strokeStyle =
            impactDist === 1
              ? "rgba(250, 204, 21, 0.85)"
              : impactDist === 2
                ? "rgba(56, 189, 248, 0.7)"
                : "rgba(167, 139, 250, 0.55)";
          ctx.lineWidth = impactDist === 1 ? 2 : 1.5;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(sn.x, sn.y, r, 0, Math.PI * 2);
        ctx.fillStyle = baseColor;
        ctx.fill();

        ctx.lineWidth = isSelected || isConnectTarget ? 2.6 : isHovered ? 2 : 1.2;
        ctx.strokeStyle =
          isSelected || isConnectTarget
            ? "#ffffff"
            : isHovered
              ? "rgba(255,255,255,0.85)"
              : "rgba(15, 23, 42, 0.75)";
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sn.x - r * 0.28, sn.y - r * 0.28, r * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
        ctx.fill();

        if (node.pinned) {
          ctx.beginPath();
          ctx.arc(sn.x + r * 0.72, sn.y - r * 0.72, 3.8, 0, Math.PI * 2);
          ctx.fillStyle = "#f8fafc";
          ctx.fill();
          ctx.strokeStyle = "#090b10";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        const showTitle =
          isSelected ||
          isHovered ||
          isSearchMatch ||
          isInImpact ||
          rp.showLabels === "always" ||
          (rp.showLabels === "auto" && (t.k >= 0.55 || deg >= 3));

        if (showTitle) {
          const fontSize = Math.max(10.5, Math.min(13, 11.5 / Math.sqrt(Math.max(0.6, t.k))));
          ctx.font = `${isSelected || isHovered ? "600" : "500"} ${fontSize}px 'Segoe UI', system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          const labelY = sn.y + r + 6;
          const label = node.title.length > 28 ? `${node.title.slice(0, 27)}…` : node.title;
          const tw = ctx.measureText(label).width;

          ctx.fillStyle = "rgba(9, 11, 16, 0.76)";
          ctx.beginPath();
          ctx.roundRect(sn.x - tw / 2 - 5, labelY - 2, tw + 10, fontSize + 5, 5);
          ctx.fill();

          ctx.fillStyle = isSelected || isHovered ? "#ffffff" : "#dde3f0";
          ctx.fillText(label, sn.x, labelY);
        }

        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("dblclick", onDoubleClick);
    };
  }, [
    addEdge,
    addNode,
    clearSelection,
    fitToView,
    selectEdge,
    selectNode,
    showToast,
    updateNodeGraphPosition,
  ]);

  const impactOrigin = impact
    ? board.nodes.find((n) => n.id === impact.originId) ?? null
    : null;

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-[#090b10]">
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none"
        style={{ cursor: cursorStyle }}
      />

      {/* Active Focus Banner */}
      {impact && impactOrigin ? (
        <div className="pointer-events-auto absolute top-4 left-4 z-20 flex items-center gap-2 rounded-xl border border-violet-400/35 bg-[#121626]/92 px-3 py-1.5 text-xs shadow-xl backdrop-blur">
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

      {/* Empty state if filters hide all nodes */}
      {visibleNodes.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="pointer-events-auto rounded-2xl border border-white/10 bg-[#11141d]/95 px-6 py-5 text-center shadow-2xl backdrop-blur">
            <p className="text-sm font-medium text-slate-200">
              No hay ideas visibles con los filtros actuales
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Probá limpiando los filtros o hacé doble clic para crear una nueva idea.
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

      {/* Floating Graph Controls (bottom-left) */}
      <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#11141d]/92 p-1.5 shadow-xl backdrop-blur">
          <button
            type="button"
            onClick={() => zoomByFactor(1.25)}
            title="Acercar"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => zoomByFactor(0.8)}
            title="Alejar"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => fitToView()}
            title="Centrar grafo"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>

          <div className="mx-0.5 h-5 w-px bg-white/10" />

          <button
            type="button"
            onClick={() => updatePhysics({ paused: !physics.paused })}
            title={physics.paused ? "Reanudar física" : "Pausar física"}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition",
              physics.paused
                ? "bg-amber-500/20 text-amber-300 hover:bg-amber-500/30"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
            )}
          >
            {physics.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{physics.paused ? "Pausada" : "Física"}</span>
          </button>

          <button
            type="button"
            onClick={() => setConnectMode(!connectMode)}
            title="Arrastrá de un nodo a otro para conectarlos (o usá Shift + arrastrar)"
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition",
              connectMode
                ? "bg-violet-500 text-white shadow-md shadow-violet-500/30"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
            )}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>{connectMode ? "Conectando…" : "Conectar"}</span>
          </button>
        </div>

        {/* Subtle interactive legend / hints */}
        <div className="pointer-events-auto hidden items-center gap-3 rounded-xl border border-white/10 bg-[#11141d]/85 px-3 py-2 text-[11px] text-slate-400 backdrop-blur lg:flex">
          <span className="flex items-center gap-1">
            <Crosshair className="h-3 w-3 text-violet-400" />
            Doble clic: nueva idea
          </span>
          <span className="text-white/15">•</span>
          <span>Shift + arrastrar: conectar</span>
          <span className="text-white/15">•</span>
          <span className="flex items-center gap-1">
            <Pin className="h-3 w-3 text-slate-300" />
            Alt + soltar: fijar
          </span>
        </div>
      </div>
    </div>
  );
}
