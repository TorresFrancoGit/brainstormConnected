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

  // Build adjacency lists once for O(V + E) traversal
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
        // Also highlight cross-edges between already-reached nodes within maxDepth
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

  // First filter edges by active relation types if any are selected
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
 * Generates clean non-overlapping positions in a radial/grid layout for new or auto-arranged Canvas cards.
 */
export function computeAutoCanvasLayout(
  nodes: IdeaNode[],
  edges: IdeaEdge[]
): Map<string, Point> {
  const result = new Map<string, Point>();
  if (nodes.length === 0) return result;

  const degrees = buildDegreeMap(nodes, edges);
  // Put highest-degree hubs near the center, expanding outward in concentric rings
  const sorted = nodes.toSorted(
    (a, b) => (degrees.get(b.id)?.total ?? 0) - (degrees.get(a.id)?.total ?? 0)
  );

  const hub = sorted[0];
  result.set(hub.id, { x: 0, y: 0 });

  let ring = 1;
  let idx = 1;
  while (idx < sorted.length) {
    const slotsInRing = ring * 6;
    const radiusX = ring * 340;
    const radiusY = ring * 230;
    const remaining = sorted.length - idx;
    const count = Math.min(slotsInRing, remaining);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      const node = sorted[idx++];
      result.set(node.id, {
        x: Math.round(Math.cos(angle) * radiusX),
        y: Math.round(Math.sin(angle) * radiusY),
      });
    }
    ring += 1;
  }

  return result;
}
