import type {
  Board,
  FilterState,
  IdeaEdge,
  IdeaNode,
  ImpactAnalysis,
  ImpactDirection,
  Point,
  RelationType,
  TagDefinition,
} from "@/types/graph";

const WIKI_LINK_REGEX = /\[\[([^\[\]]+)\]\]/g;

export function createId(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${random}`;
}

export function extractWikiLinks(markdown: string): string[] {
  const results: string[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  WIKI_LINK_REGEX.lastIndex = 0;

  while ((match = WIKI_LINK_REGEX.exec(markdown)) !== null) {
    const raw = match[1].trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      results.push(raw);
    }
  }
  return results;
}

export function buildDegreeMap(
  nodes: IdeaNode[],
  edges: IdeaEdge[]
): Map<string, { in: number; out: number; total: number }> {
  const degrees = new Map<string, { in: number; out: number; total: number }>();
  for (const node of nodes) {
    degrees.set(node.id, { in: 0, out: 0, total: 0 });
  }
  for (const edge of edges) {
    const src = degrees.get(edge.source);
    const tgt = degrees.get(edge.target);
    if (src) {
      src.out += 1;
      src.total += 1;
    }
    if (tgt) {
      tgt.in += 1;
      tgt.total += 1;
    }
  }
  return degrees;
}

export function resolveNodeColor(
  node: IdeaNode,
  tagMap: Map<string, TagDefinition>
): string {
  if (node.color) return node.color;
  for (const tagId of node.tagIds) {
    const tag = tagMap.get(tagId);
    if (tag) return tag.color;
  }
  return "#8b5cf6";
}

export function resolveEdgeRelation(
  edge: IdeaEdge,
  relationMap: Map<string, RelationType>
): { label: string; color: string; directed: boolean; lineStyle: RelationType["lineStyle"] } {
  const rel = relationMap.get(edge.relationTypeId);
  return {
    label: edge.label?.trim() || rel?.label || "Relacionado",
    color: rel?.color || "#818cf8",
    directed: edge.directed ?? rel?.directed ?? false,
    lineStyle: rel?.lineStyle || "solid",
  };
}

export interface NodeCentralityTarget {
  tier: number;
  featured: boolean;
  anchorX: number | null;
  anchorY: number | null;
  targetRadius: number;
  degree: number;
}

/**
 * Computes radial centrality tiers and non-colliding central anchors for featured nodes.
 * - Featured nodes form Tier 0 at the exact center (or an evenly spaced inner core ring if multiple).
 * - Connected ideas orbit smoothly outward by hop distance (Tier 1, 2, 3...).
 * - Disconnected / orphan ideas sit in an outer ring instead of crashing into the central cluster.
 */
export function computeCentralityLayoutTargets(
  nodes: IdeaNode[],
  edges: IdeaEdge[],
  baseDistance: number
): Map<string, NodeCentralityTarget> {
  const result = new Map<string, NodeCentralityTarget>();
  if (nodes.length === 0) return result;

  const degrees = buildDegreeMap(nodes, edges);
  const adj = new Map<string, string[]>();
  for (const node of nodes) adj.set(node.id, []);
  for (const edge of edges) {
    adj.get(edge.source)?.push(edge.target);
    adj.get(edge.target)?.push(edge.source);
  }

  const featuredNodes = nodes
    .filter((n) => Boolean(n.featured))
    .toSorted((a, b) => (degrees.get(b.id)?.total ?? 0) - (degrees.get(a.id)?.total ?? 0));

  const tierMap = new Map<string, number>();

  if (featuredNodes.length > 0) {
    // Multi-source BFS from featured central nodes
    const queue: Array<{ id: string; tier: number }> = [];
    for (const f of featuredNodes) {
      tierMap.set(f.id, 0);
      queue.push({ id: f.id, tier: 0 });
    }
    let cursor = 0;
    while (cursor < queue.length) {
      const current = queue[cursor++];
      const neighbors = adj.get(current.id) ?? [];
      for (const nextId of neighbors) {
        if (!tierMap.has(nextId)) {
          const nextTier = Math.min(3, current.tier + 1);
          tierMap.set(nextId, nextTier);
          queue.push({ id: nextId, tier: nextTier });
        }
      }
    }
    // Unreachable nodes from featured hubs go to outer tier 4
    for (const node of nodes) {
      if (!tierMap.has(node.id)) {
        tierMap.set(node.id, 4);
      }
    }
  } else {
    // Degree-based centrality fallback when user hasn't starred a central node yet
    const maxDeg = Math.max(1, ...Array.from(degrees.values()).map((d) => d.total));
    for (const node of nodes) {
      const deg = degrees.get(node.id)?.total ?? 0;
      if (deg === 0) {
        tierMap.set(node.id, 4);
      } else if (deg >= Math.max(3, Math.ceil(maxDeg * 0.72))) {
        tierMap.set(node.id, 1);
      } else if (deg >= 2) {
        tierMap.set(node.id, 2);
      } else {
        tierMap.set(node.id, 3);
      }
    }
  }

  // Spread multiple featured nodes on a comfortable inner polygon so they never collapse on (0, 0)
  const featuredRingRadius =
    featuredNodes.length <= 1 ? 0 : Math.max(115, featuredNodes.length * 46);
  const featuredAnchorMap = new Map<string, Point>();
  featuredNodes.forEach((f, idx) => {
    if (featuredNodes.length === 1) {
      featuredAnchorMap.set(f.id, { x: 0, y: 0 });
    } else {
      const angle = (idx / featuredNodes.length) * Math.PI * 2 - Math.PI / 2;
      featuredAnchorMap.set(f.id, {
        x: Math.cos(angle) * featuredRingRadius,
        y: Math.sin(angle) * featuredRingRadius,
      });
    }
  });

  const coreOffset = featuredRingRadius;

  for (const node of nodes) {
    const tier = tierMap.get(node.id) ?? 3;
    const deg = degrees.get(node.id)?.total ?? 0;
    const anchor = featuredAnchorMap.get(node.id) ?? null;

    let targetRadius = 0;
    if (tier === 0) {
      targetRadius = featuredRingRadius;
    } else if (tier === 1) {
      targetRadius = coreOffset + (featuredNodes.length > 0 ? baseDistance * 1.25 : baseDistance * 0.55);
    } else if (tier === 2) {
      targetRadius = coreOffset + baseDistance * 2.15;
    } else if (tier === 3) {
      targetRadius = coreOffset + baseDistance * 2.95;
    } else {
      targetRadius = coreOffset + baseDistance * 3.55;
    }

    result.set(node.id, {
      tier,
      featured: Boolean(node.featured),
      anchorX: anchor ? anchor.x : null,
      anchorY: anchor ? anchor.y : null,
      targetRadius,
      degree: deg,
    });
  }

  return result;
}

/**
 * Computes visual circle radius for Organic Graph nodes.
 */
export function getGraphNodeRadius(degree: number, featured = false): number {
  const base = Math.min(22, 9.5 + Math.sqrt(degree) * 3.1);
  return featured ? Math.min(27, base + 5) : base;
}

/**
 * Computes generous anti-collapse collision radius accounting for circle size,
 * featured halo, label text footprint, and configurable padding.
 */
export function computeNodeCollisionRadius(
  node: Pick<IdeaNode, "title" | "featured">,
  degree: number,
  collisionPadding: number
): number {
  const visualRadius = getGraphNodeRadius(degree, Boolean(node.featured));
  const clampedTitleLen = Math.min(26, node.title.trim().length);
  const labelFootprint = Math.min(44, clampedTitleLen * 1.45);
  const featuredBuffer = node.featured ? 18 : 0;
  return visualRadius + collisionPadding + labelFootprint * 0.52 + featuredBuffer;
}

/**
 * BFS multi-hop neighborhood & impact chain analysis from a single origin node.
 */
export function computeImpactAnalysis(
  originId: string,
  edges: IdeaEdge[],
  relationMap: Map<string, RelationType>,
  maxDepth: 1 | 2 | 3,
  direction: ImpactDirection
): ImpactAnalysis {
  const distances = new Map<string, number>([[originId, 0]]);
  const edgeIds = new Set<string>();

  const adj = new Map<string, Array<{ nextId: string; edgeId: string }>>();

  const addNeighbor = (from: string, to: string, edgeId: string) => {
    let list = adj.get(from);
    if (!list) {
      list = [];
      adj.set(from, list);
    }
    list.push({ nextId: to, edgeId });
  };

  for (const edge of edges) {
    const rel = relationMap.get(edge.relationTypeId);
    const isDirected = edge.directed ?? rel?.directed ?? false;

    if (!isDirected) {
      addNeighbor(edge.source, edge.target, edge.id);
      addNeighbor(edge.target, edge.source, edge.id);
      continue;
    }

    if (direction === "both" || direction === "outgoing") {
      addNeighbor(edge.source, edge.target, edge.id);
    }
    if (direction === "both" || direction === "incoming") {
      addNeighbor(edge.target, edge.source, edge.id);
    }
  }

  const queue: Array<{ id: string; depth: number }> = [{ id: originId, depth: 0 }];
  let cursor = 0;

  while (cursor < queue.length) {
    const current = queue[cursor++];
    if (current.depth >= maxDepth) continue;

    const neighbors = adj.get(current.id);
    if (!neighbors) continue;

    for (const { nextId, edgeId } of neighbors) {
      const existingDist = distances.get(nextId);
      if (existingDist === undefined) {
        distances.set(nextId, current.depth + 1);
        edgeIds.add(edgeId);
        queue.push({ id: nextId, depth: current.depth + 1 });
      } else if (existingDist <= maxDepth) {
        edgeIds.add(edgeId);
      }
    }
  }

  return { originId, distances, edgeIds };
}

export interface FilteredBoardView {
  nodes: IdeaNode[];
  edges: IdeaEdge[];
  visibleNodeIds: Set<string>;
  matchingSearchIds: Set<string>;
}

export function filterBoard(board: Board, filters: FilterState): FilteredBoardView {
  const search = filters.search.trim().toLowerCase();
  const activeTagSet = new Set(filters.tagIds);
  const activeRelSet = new Set(filters.relationTypeIds);

  const candidateEdges =
    activeRelSet.size > 0
      ? board.edges.filter((e) => activeRelSet.has(e.relationTypeId))
      : board.edges;

  const degrees = buildDegreeMap(board.nodes, board.edges);
  const matchingSearchIds = new Set<string>();
  const visibleNodeIds = new Set<string>();
  const visibleNodes: IdeaNode[] = [];

  for (const node of board.nodes) {
    const deg = degrees.get(node.id)?.total ?? 0;

    if (filters.onlyOrphans && deg > 0) continue;
    if (filters.onlyPinned && !node.pinned) continue;
    if (filters.onlyFeatured && !node.featured) continue;

    if (activeTagSet.size > 0) {
      const hasTag = node.tagIds.some((t) => activeTagSet.has(t));
      if (!hasTag) continue;
    }

    if (search) {
      const inTitle = node.title.toLowerCase().includes(search);
      const inNotes = node.notes.toLowerCase().includes(search);
      if (inTitle || inNotes) {
        matchingSearchIds.add(node.id);
      } else {
        continue;
      }
    }

    visibleNodeIds.add(node.id);
    visibleNodes.push(node);
  }

  const visibleEdges = candidateEdges.filter(
    (edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)
  );

  return {
    nodes: visibleNodes,
    edges: visibleEdges,
    visibleNodeIds,
    matchingSearchIds,
  };
}

/**
 * Generates clean, collision-free concentric positions for Canvas cards,
 * honoring featured central nodes at the core and spacing every ring generously for 276×180 cards.
 */
export function computeAutoCanvasLayout(
  nodes: IdeaNode[],
  edges: IdeaEdge[]
): Map<string, Point> {
  const result = new Map<string, Point>();
  if (nodes.length === 0) return result;

  const centrality = computeCentralityLayoutTargets(nodes, edges, 180);

  // Group nodes by tier (0 = featured, 1..4 = outward orbits)
  const buckets = new Map<number, IdeaNode[]>();
  for (const node of nodes) {
    const info = centrality.get(node.id);
    const tier = info?.tier ?? 3;
    const list = buckets.get(tier) ?? [];
    list.push(node);
    buckets.set(tier, list);
  }

  const orderedTiers = Array.from(buckets.keys()).toSorted((a, b) => a - b);
  let currentRingRadiusX = 0;
  let currentRingRadiusY = 0;

  for (const tier of orderedTiers) {
    const group = (buckets.get(tier) ?? []).toSorted(
      (a, b) =>
        (centrality.get(b.id)?.degree ?? 0) - (centrality.get(a.id)?.degree ?? 0)
    );

    if (tier === 0 && group.length === 1) {
      result.set(group[0].id, { x: 0, y: 0 });
      currentRingRadiusX = 0;
      currentRingRadiusY = 0;
      continue;
    }

    if (currentRingRadiusX === 0 && group.length === 1 && orderedTiers[0] === tier) {
      result.set(group[0].id, { x: 0, y: 0 });
      continue;
    }

    // Split large tiers across sub-rings if needed so cards never collide horizontally/vertically
    let idx = 0;
    let ringStep = 0;
    while (idx < group.length) {
      currentRingRadiusX += ringStep === 0 && currentRingRadiusX === 0 ? 340 : 350;
      currentRingRadiusY += ringStep === 0 && currentRingRadiusY === 0 ? 245 : 255;

      // Estimate circumference capacity using ~330px card arc footprint
      const approxPerimeter =
        Math.PI *
        (3 * (currentRingRadiusX + currentRingRadiusY) -
          Math.sqrt(
            (3 * currentRingRadiusX + currentRingRadiusY) *
              (currentRingRadiusX + 3 * currentRingRadiusY)
          ));
      const capacity = Math.max(4, Math.floor(approxPerimeter / 335));
      const count = Math.min(capacity, group.length - idx);
      const phaseOffset = ringStep % 2 === 1 ? Math.PI / count : 0;

      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 - Math.PI / 2 + phaseOffset;
        const node = group[idx++];
        result.set(node.id, {
          x: Math.round(Math.cos(angle) * currentRingRadiusX),
          y: Math.round(Math.sin(angle) * currentRingRadiusY),
        });
      }
      ringStep += 1;
    }
  }

  return result;
}
