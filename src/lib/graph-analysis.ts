import type { Board, IdeaNode, RelationType, TagDefinition } from "@/types/graph";
import {
  buildDegreeMap,
  computeImpactAnalysis,
  extractWikiLinks,
  resolveEdgeRelation,
} from "./graph-utils";

export interface KeyNodeMetric {
  node: IdeaNode;
  inDegree: number;
  outDegree: number;
  totalDegree: number;
  impactReach2Hops: number;
  bottleneckScore: number;
  isBottleneck: boolean;
}

export interface DirectedCycle {
  key: string;
  nodeIds: string[];
  edgeIds: string[];
}

export interface GraphCluster {
  id: string;
  nodeIds: string[];
  edgeCount: number;
  featuredCount: number;
  hubNodeId: string;
}

export type SuggestionReason = "wiki-mention" | "text-mention" | "shared-tags";

export interface MissingLinkSuggestion {
  id: string;
  sourceId: string;
  targetId: string;
  reason: SuggestionReason;
  reasonDetail: string;
  sharedTagIds: string[];
  priority: number;
}

export interface BoardDiagnostics {
  nodeCount: number;
  edgeCount: number;
  featuredCount: number;
  reviewCount: number;
  keyNodes: KeyNodeMetric[];
  blockedNodes: Array<{ node: IdeaNode; totalDegree: number }>;
  directedCycles: DirectedCycle[];
  clusters: GraphCluster[];
  orphanNodes: IdeaNode[];
  missingLinkSuggestions: MissingLinkSuggestion[];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function canonicalizeCycle(nodeIds: string[], edgeIds: string[]): { key: string; nodeIds: string[]; edgeIds: string[] } {
  let minIdx = 0;
  for (let i = 1; i < nodeIds.length; i++) {
    if (nodeIds[i] < nodeIds[minIdx]) minIdx = i;
  }
  const rotatedNodes = [...nodeIds.slice(minIdx), ...nodeIds.slice(0, minIdx)];
  const rotatedEdges = [...edgeIds.slice(minIdx), ...edgeIds.slice(0, minIdx)];
  return {
    key: rotatedNodes.join("->"),
    nodeIds: rotatedNodes,
    edgeIds: rotatedEdges,
  };
}

/**
 * Finds distinct elementary cycles on directed edges, bounded for predictable O(V+E) interactive speed.
 */
function findDirectedCycles(
  board: Board,
  relationMap: Map<string, RelationType>,
  maxCycles = 12
): DirectedCycle[] {
  const directedAdj = new Map<string, Array<{ target: string; edgeId: string }>>();
  for (const node of board.nodes) {
    directedAdj.set(node.id, []);
  }
  for (const edge of board.edges) {
    const rel = resolveEdgeRelation(edge, relationMap);
    if (!rel.directed) continue;
    directedAdj.get(edge.source)?.push({ target: edge.target, edgeId: edge.id });
  }

  const seenKeys = new Set<string>();
  const cycles: DirectedCycle[] = [];
  const nodeOrder = board.nodes.map((n) => n.id);
  const indexMap = new Map(nodeOrder.map((id, idx) => [id, idx]));

  for (const startId of nodeOrder) {
    if (cycles.length >= maxCycles) break;
    const startRank = indexMap.get(startId) ?? 0;

    const pathNodes: string[] = [startId];
    const pathEdges: string[] = [];
    const onPath = new Set<string>([startId]);
    let visitBudget = 320;

    const dfs = (currentId: string) => {
      if (cycles.length >= maxCycles || visitBudget <= 0) return;
      visitBudget -= 1;

      const neighbors = directedAdj.get(currentId) ?? [];
      for (const { target, edgeId } of neighbors) {
        if (cycles.length >= maxCycles) return;
        const targetRank = indexMap.get(target) ?? 0;
        if (targetRank < startRank) continue;

        if (target === startId && pathNodes.length >= 2) {
          const canonical = canonicalizeCycle([...pathNodes], [...pathEdges, edgeId]);
          if (!seenKeys.has(canonical.key)) {
            seenKeys.add(canonical.key);
            cycles.push(canonical);
          }
          continue;
        }

        if (!onPath.has(target) && pathNodes.length < 8) {
          onPath.add(target);
          pathNodes.push(target);
          pathEdges.push(edgeId);
          dfs(target);
          pathNodes.pop();
          pathEdges.pop();
          onPath.delete(target);
        }
      }
    };

    dfs(startId);
  }

  return cycles;
}

/**
 * Pure graph diagnostics engine for key nodes, bottlenecks, cycles, clusters, and missing links.
 */
export function analyzeBoard(board: Board): BoardDiagnostics {
  const relationMap = new Map<string, RelationType>(board.relationTypes.map((r) => [r.id, r]));
  const tagMap = new Map<string, TagDefinition>(board.tags.map((t) => [t.id, t]));
  const nodeMap = new Map<string, IdeaNode>(board.nodes.map((n) => [n.id, n]));
  const degreeMap = buildDegreeMap(board.nodes, board.edges);

  // 1. Key nodes & bottlenecks
  const keyNodes: KeyNodeMetric[] = board.nodes
    .map((node) => {
      const deg = degreeMap.get(node.id) ?? { in: 0, out: 0, total: 0 };
      const reach = computeImpactAnalysis(node.id, board.edges, relationMap, 2, "both");
      const impactReach2Hops = Math.max(0, reach.distances.size - 1);
      // Bottleneck score rewards both high connectivity AND bridge traffic (in * out)
      const bridgeProduct = deg.in * deg.out;
      const bottleneckScore =
        deg.total * 2 + bridgeProduct * 1.5 + impactReach2Hops * 0.75 + (node.featured ? 2 : 0);
      const isBottleneck = (deg.in >= 2 && deg.out >= 2) || deg.total >= 5;

      return {
        node,
        inDegree: deg.in,
        outDegree: deg.out,
        totalDegree: deg.total,
        impactReach2Hops,
        bottleneckScore,
        isBottleneck,
      };
    })
    .filter((m) => m.totalDegree > 0)
    .toSorted((a, b) => b.bottleneckScore - a.bottleneckScore)
    .slice(0, 8);

  // 2. Blocked & Review nodes
  const blockedNodes = board.nodes
    .filter((n) => n.status === "blocked")
    .map((node) => ({
      node,
      totalDegree: degreeMap.get(node.id)?.total ?? 0,
    }))
    .toSorted((a, b) => b.totalDegree - a.totalDegree);

  const reviewCount = board.nodes.filter((n) => n.status === "review").length;
  const featuredCount = board.nodes.filter((n) => Boolean(n.featured)).length;

  // 3. Directed dependency cycles
  const directedCycles = findDirectedCycles(board, relationMap);

  // 4. Undirected connected clusters & orphan nodes
  const undirectedAdj = new Map<string, string[]>();
  for (const node of board.nodes) undirectedAdj.set(node.id, []);
  for (const edge of board.edges) {
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) continue;
    undirectedAdj.get(edge.source)?.push(edge.target);
    undirectedAdj.get(edge.target)?.push(edge.source);
  }

  const visited = new Set<string>();
  const orphanNodes: IdeaNode[] = [];
  const clusters: GraphCluster[] = [];

  for (const node of board.nodes) {
    if (visited.has(node.id)) continue;
    const component: string[] = [];
    const queue: string[] = [node.id];
    visited.add(node.id);
    let cursor = 0;

    while (cursor < queue.length) {
      const curr = queue[cursor++];
      component.push(curr);
      for (const next of undirectedAdj.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }

    if (component.length === 1) {
      orphanNodes.push(node);
    } else {
      const compSet = new Set(component);
      const edgeCount = board.edges.filter(
        (e) => compSet.has(e.source) && compSet.has(e.target)
      ).length;
      const featuredInComp = component.filter((id) => nodeMap.get(id)?.featured).length;
      const hubNodeId = component.reduce((best, id) => {
        const bestDeg = degreeMap.get(best)?.total ?? 0;
        const currDeg = degreeMap.get(id)?.total ?? 0;
        return currDeg > bestDeg ? id : best;
      }, component[0]);

      clusters.push({
        id: `cluster_${clusters.length + 1}`,
        nodeIds: component,
        edgeCount,
        featuredCount: featuredInComp,
        hubNodeId,
      });
    }
  }

  clusters.sort((a, b) => b.nodeIds.length - a.nodeIds.length);

  // 5. Missing link suggestions (note mentions + shared tags)
  const connectedPairs = new Set<string>();
  for (const edge of board.edges) {
    const pairKey =
      edge.source < edge.target
        ? `${edge.source}__${edge.target}`
        : `${edge.target}__${edge.source}`;
    connectedPairs.add(pairKey);
  }

  const suggestionsMap = new Map<string, MissingLinkSuggestion>();
  const titleLookup = new Map<string, IdeaNode>();
  const plainMatchers: Array<{ node: IdeaNode; regex: RegExp }> = [];

  for (const node of board.nodes) {
    const trimmed = node.title.trim();
    if (!trimmed) continue;
    titleLookup.set(trimmed.toLowerCase(), node);
    if (trimmed.length >= 4) {
      plainMatchers.push({
        node,
        regex: new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(trimmed)}($|[^\\p{L}\\p{N}])`, "iu"),
      });
    }
  }

  // 5a. Explicit [[wiki-link]] mentions and plain-text title mentions inside notes
  for (const source of board.nodes) {
    if (!source.notes.trim()) continue;

    // Explicit [[...]] mentions
    const wikiTitles = extractWikiLinks(source.notes);
    for (const rawTitle of wikiTitles) {
      const target = titleLookup.get(rawTitle.toLowerCase());
      if (!target || target.id === source.id) continue;
      const pairKey =
        source.id < target.id ? `${source.id}__${target.id}` : `${target.id}__${source.id}`;
      if (connectedPairs.has(pairKey)) continue;

      suggestionsMap.set(pairKey, {
        id: `sug_${pairKey}`,
        sourceId: source.id,
        targetId: target.id,
        reason: "wiki-mention",
        reasonDetail: `Mencionada como [[${target.title}]] en notas`,
        sharedTagIds: [],
        priority: 100,
      });
    }

    // Plain-text mentions of other titles inside notes
    const notesWithoutWiki = source.notes.replace(/\[\[([^\[\]]+)\]\]/g, " ");
    for (const { node: target, regex } of plainMatchers) {
      if (target.id === source.id) continue;
      const pairKey =
        source.id < target.id ? `${source.id}__${target.id}` : `${target.id}__${source.id}`;
      if (connectedPairs.has(pairKey) || suggestionsMap.has(pairKey)) continue;

      if (regex.test(notesWithoutWiki)) {
        suggestionsMap.set(pairKey, {
          id: `sug_${pairKey}`,
          sourceId: source.id,
          targetId: target.id,
          reason: "text-mention",
          reasonDetail: `Referencia a "${target.title}" en notas`,
          sharedTagIds: [],
          priority: 85,
        });
      }
    }
  }

  // 5b. Unconnected ideas sharing 2+ tags
  for (let i = 0; i < board.nodes.length; i++) {
    const a = board.nodes[i];
    if (a.tagIds.length < 2) continue;
    const setA = new Set(a.tagIds);

    for (let j = i + 1; j < board.nodes.length; j++) {
      const b = board.nodes[j];
      if (b.tagIds.length < 2) continue;

      const pairKey = a.id < b.id ? `${a.id}__${b.id}` : `${b.id}__${a.id}`;
      if (connectedPairs.has(pairKey) || suggestionsMap.has(pairKey)) continue;

      const shared = b.tagIds.filter((tid) => setA.has(tid) && tagMap.has(tid));
      if (shared.length >= 2) {
        const names = shared
          .map((tid) => tagMap.get(tid)?.name)
          .filter((n): n is string => Boolean(n));
        suggestionsMap.set(pairKey, {
          id: `sug_${pairKey}`,
          sourceId: a.id,
          targetId: b.id,
          reason: "shared-tags",
          reasonDetail: `Comparten ${shared.length} etiquetas (${names.join(", ")})`,
          sharedTagIds: shared,
          priority: 50 + shared.length * 10,
        });
      }
    }
  }

  const missingLinkSuggestions = Array.from(suggestionsMap.values())
    .toSorted((a, b) => b.priority - a.priority)
    .slice(0, 16);

  return {
    nodeCount: board.nodes.length,
    edgeCount: board.edges.length,
    featuredCount,
    reviewCount,
    keyNodes,
    blockedNodes,
    directedCycles,
    clusters,
    orphanNodes,
    missingLinkSuggestions,
  };
}
