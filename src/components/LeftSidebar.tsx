"use client";

import { useMemo } from "react";
import {
  Activity,
  ArrowRightLeft,
  Compass,
  Filter,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Sliders,
  Star,
  X,
} from "lucide-react";
import type { Board, ImpactAnalysis, ImpactDirection } from "@/types/graph";
import type { BoardDiagnostics } from "@/lib/graph-analysis";
import { buildDegreeMap } from "@/lib/graph-utils";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";
import type { SchemaModalTab } from "./ManageSchemaModal";

interface LeftSidebarProps {
  board: Board;
  visibleNodeCount: number;
  visibleEdgeCount: number;
  impact: ImpactAnalysis | null;
  diagnostics: BoardDiagnostics;
  onOpenSchemaModal: (tab: SchemaModalTab) => void;
  onOpenDiagnosticsModal: () => void;
}

export function LeftSidebar({
  board,
  visibleNodeCount,
  visibleEdgeCount,
  impact,
  diagnostics,
  onOpenSchemaModal,
  onOpenDiagnosticsModal,
}: LeftSidebarProps) {
  const viewMode = useWorkspaceStore((s) => s.viewMode);
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const filters = useWorkspaceStore((s) => s.filters);
  const physics = useWorkspaceStore((s) => s.physics);

  const updateFilters = useWorkspaceStore((s) => s.updateFilters);
  const resetFilters = useWorkspaceStore((s) => s.resetFilters);
  const updatePhysics = useWorkspaceStore((s) => s.updatePhysics);
  const reheatGraph = useWorkspaceStore((s) => s.reheatGraph);
  const setAllNodesPinned = useWorkspaceStore((s) => s.setAllNodesPinned);
  const syncGraphToCanvas = useWorkspaceStore((s) => s.syncGraphToCanvas);

  const stats = useMemo(() => {
    const deg = buildDegreeMap(board.nodes, board.edges);
    let orphans = 0;
    let pinned = 0;
    let featured = 0;
    const tagCounts = new Map<string, number>();
    const relCounts = new Map<string, number>();

    for (const node of board.nodes) {
      if ((deg.get(node.id)?.total ?? 0) === 0) orphans += 1;
      if (node.pinned) pinned += 1;
      if (node.featured) featured += 1;
      for (const tid of node.tagIds) {
        tagCounts.set(tid, (tagCounts.get(tid) ?? 0) + 1);
      }
    }
    for (const edge of board.edges) {
      relCounts.set(edge.relationTypeId, (relCounts.get(edge.relationTypeId) ?? 0) + 1);
    }
    return { orphans, pinned, featured, tagCounts, relCounts };
  }, [board.nodes, board.edges]);

  const selectedNode = useMemo(
    () => board.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [board.nodes, selectedNodeId]
  );

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    filters.tagIds.length > 0 ||
    filters.relationTypeIds.length > 0 ||
    filters.onlyOrphans ||
    filters.onlyPinned ||
    filters.onlyFeatured ||
    filters.focusMode;

  const toggleTagFilter = (tagId: string) => {
    const exists = filters.tagIds.includes(tagId);
    updateFilters({
      tagIds: exists
        ? filters.tagIds.filter((id) => id !== tagId)
        : [...filters.tagIds, tagId],
    });
  };

  const toggleRelFilter = (relId: string) => {
    const exists = filters.relationTypeIds.includes(relId);
    updateFilters({
      relationTypeIds: exists
        ? filters.relationTypeIds.filter((id) => id !== relId)
        : [...filters.relationTypeIds, relId],
    });
  };

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-white/[0.08] bg-[#0e1119] select-none">
      <div className="flex-1 space-y-5 overflow-y-auto p-3.5">
        {/* Search */}
        <div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => updateFilters({ search: e.target.value })}
              placeholder="Filtrar por texto…"
              className="w-full rounded-lg border border-white/10 bg-[#090b10] py-2 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
            />
            {filters.search ? (
              <button
                type="button"
                onClick={() => updateFilters({ search: "" })}
                className="absolute right-2 top-2 rounded p-0.5 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Focus / Impact Chain Analysis */}
        <section className="rounded-xl border border-violet-500/20 bg-violet-500/[0.06] p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-200">
              <Compass className="h-3.5 w-3.5 text-violet-400" />
              <span>Modo Foco / Impacto</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={filters.focusMode}
              onClick={() => updateFilters({ focusMode: !filters.focusMode })}
              className={cn(
                "relative h-5 w-9 rounded-full transition",
                filters.focusMode ? "bg-violet-500" : "bg-white/15"
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform",
                  filters.focusMode ? "translate-x-4" : "translate-x-0"
                )}
              />
            </button>
          </div>

          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
            {selectedNode
              ? `Analizando cadena desde "${selectedNode.title}".`
              : filters.focusMode
                ? "Foco activo: hacé clic en cualquier idea del mapa para rastrear su cadena."
                : "Seleccioná una idea para rastrear cómo impacta en el resto."}
          </p>

          {/* Depth */}
          <div className="mt-2.5">
            <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Profundidad
            </span>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {([1, 2, 3] as const).map((depth) => (
                <button
                  key={depth}
                  type="button"
                  onClick={() => updateFilters({ focusDepth: depth, focusMode: true })}
                  className={cn(
                    "rounded-md py-1 text-[11px] font-medium transition",
                    filters.focusDepth === depth
                      ? "bg-violet-500 text-white"
                      : "bg-white/[0.05] text-slate-300 hover:bg-white/10"
                  )}
                >
                  {depth} {depth === 1 ? "salto" : "saltos"}
                </button>
              ))}
            </div>
          </div>

          {/* Direction */}
          <div className="mt-2.5">
            <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Dirección
            </span>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {(
                [
                  { id: "both", label: "Ambos" },
                  { id: "outgoing", label: "Afecta →" },
                  { id: "incoming", label: "← Entra" },
                ] as Array<{ id: ImpactDirection; label: string }>
              ).map((dir) => (
                <button
                  key={dir.id}
                  type="button"
                  onClick={() => updateFilters({ impactDirection: dir.id, focusMode: true })}
                  className={cn(
                    "rounded-md py-1 text-[10.5px] font-medium transition",
                    filters.impactDirection === dir.id
                      ? "bg-violet-500/30 text-violet-100 ring-1 ring-violet-400/60"
                      : "bg-white/[0.05] text-slate-400 hover:bg-white/10 hover:text-slate-200"
                  )}
                >
                  {dir.label}
                </button>
              ))}
            </div>
          </div>

          {impact ? (
            <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[#090b10]/70 px-2.5 py-1.5 text-[11px]">
              <span className="text-slate-400">Ideas alcanzadas</span>
              <span className="font-mono font-semibold text-amber-300">
                {Math.max(0, impact.distances.size - 1)}
              </span>
            </div>
          ) : null}
        </section>

        {/* Quick State Filters */}
        <section>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Filter className="h-3 w-3" />
              Filtros
            </h2>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="flex items-center gap-1 text-[10.5px] text-violet-300 hover:text-violet-200"
              >
                <RotateCcw className="h-3 w-3" />
                Limpiar
              </button>
            ) : null}
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => updateFilters({ onlyFeatured: !filters.onlyFeatured })}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition",
                filters.onlyFeatured
                  ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
              )}
            >
              <Star className="h-3 w-3" />
              Centrales ({stats.featured})
            </button>
            <button
              type="button"
              onClick={() => updateFilters({ onlyOrphans: !filters.onlyOrphans })}
              className={cn(
                "rounded-lg border px-2 py-1 text-[11px] font-medium transition",
                filters.onlyOrphans
                  ? "border-violet-400/50 bg-violet-500/20 text-violet-200"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
              )}
            >
              Sin conectar ({stats.orphans})
            </button>
            <button
              type="button"
              onClick={() => updateFilters({ onlyPinned: !filters.onlyPinned })}
              className={cn(
                "rounded-lg border px-2 py-1 text-[11px] font-medium transition",
                filters.onlyPinned
                  ? "border-violet-400/50 bg-violet-500/20 text-violet-200"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
              )}
            >
              Fijadas ({stats.pinned})
            </button>
          </div>
        </section>

        {/* Tags */}
        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Etiquetas
            </h2>
            <button
              type="button"
              onClick={() => onOpenSchemaModal("tags")}
              title="Gestionar etiquetas (crear, editar, eliminar)"
              className="text-[10.5px] text-slate-500 hover:text-violet-300"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {board.tags.map((tag) => {
              const active = filters.tagIds.includes(tag.id);
              const count = stats.tagCounts.get(tag.id) ?? 0;
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTagFilter(tag.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                    active
                      ? "bg-white/10 text-white"
                      : "border-white/10 bg-white/[0.02] text-slate-300 hover:border-white/20"
                  )}
                  style={
                    active
                      ? { borderColor: tag.color, backgroundColor: `${tag.color}28` }
                      : undefined
                  }
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: tag.color }}
                  />
                  <span>{tag.name}</span>
                  <span className="font-mono text-[10px] text-slate-500">{count}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Relation Types */}
        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Relaciones
            </h2>
            <button
              type="button"
              onClick={() => onOpenSchemaModal("relations")}
              title="Gestionar tipos de relación (crear, editar, eliminar)"
              className="text-[10.5px] text-slate-500 hover:text-violet-300"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2 space-y-1">
            {board.relationTypes.map((rel) => {
              const active = filters.relationTypeIds.includes(rel.id);
              const count = stats.relCounts.get(rel.id) ?? 0;
              return (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => toggleRelFilter(rel.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs transition",
                    active
                      ? "text-white"
                      : "border-transparent bg-white/[0.02] text-slate-300 hover:bg-white/[0.06]"
                  )}
                  style={
                    active
                      ? { borderColor: `${rel.color}88`, backgroundColor: `${rel.color}1e` }
                      : undefined
                  }
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="inline-block w-4 border-t-2"
                      style={{
                        borderColor: rel.color,
                        borderStyle: rel.lineStyle,
                      }}
                    />
                    <span className="truncate">{rel.label}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">{count}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Physics controls (Organic Graph mode) */}
        {viewMode === "graph" ? (
          <section className="border-t border-white/[0.08] pt-4">
            <h2 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Sliders className="h-3 w-3" />
              Física del Grafo
            </h2>

            <div className="mt-3 space-y-3">
              <div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Centralidad radial</span>
                  <span className="font-mono text-amber-300">
                    {Math.round(physics.centralityStrength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(physics.centralityStrength * 100)}
                  onChange={(e) =>
                    updatePhysics({ centralityStrength: Number(e.target.value) / 100 })
                  }
                  className="mt-1 h-1.5 w-full accent-amber-400"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Espaciado anti-colapso</span>
                  <span className="font-mono text-slate-300">{physics.collisionPadding}px</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={64}
                  step={2}
                  value={physics.collisionPadding}
                  onChange={(e) =>
                    updatePhysics({ collisionPadding: Number(e.target.value) })
                  }
                  className="mt-1 h-1.5 w-full accent-violet-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Repulsión</span>
                  <span className="font-mono text-slate-300">{Math.abs(physics.chargeStrength)}</span>
                </div>
                <input
                  type="range"
                  min={140}
                  max={950}
                  step={10}
                  value={Math.abs(physics.chargeStrength)}
                  onChange={(e) =>
                    updatePhysics({ chargeStrength: -Number(e.target.value) })
                  }
                  className="mt-1 h-1.5 w-full accent-violet-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Distancia de enlace</span>
                  <span className="font-mono text-slate-300">{physics.linkDistance}</span>
                </div>
                <input
                  type="range"
                  min={90}
                  max={300}
                  step={5}
                  value={physics.linkDistance}
                  onChange={(e) =>
                    updatePhysics({ linkDistance: Number(e.target.value) })
                  }
                  className="mt-1 h-1.5 w-full accent-violet-500"
                />
              </div>

              <div>
                <span className="text-[11px] text-slate-400">Etiquetas de nodos</span>
                <div className="mt-1 grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: "auto", label: "Auto" },
                      { id: "always", label: "Siempre" },
                      { id: "hover", label: "Hover" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePhysics({ showLabels: opt.id })}
                      className={cn(
                        "rounded-md py-1 text-[10.5px] font-medium transition",
                        physics.showLabels === opt.id
                          ? "bg-white/15 text-white"
                          : "bg-white/[0.04] text-slate-400 hover:text-slate-200"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] text-slate-400">Etiquetas de enlaces</span>
                <div className="mt-1 grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: "auto", label: "Auto" },
                      { id: "always", label: "Siempre" },
                      { id: "hover", label: "Hover" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePhysics({ showEdgeLabels: opt.id })}
                      className={cn(
                        "rounded-md py-1 text-[10.5px] font-medium transition",
                        physics.showEdgeLabels === opt.id
                          ? "bg-white/15 text-white"
                          : "bg-white/[0.04] text-slate-400 hover:text-slate-200"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setAllNodesPinned(true)}
                  className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] py-1.5 text-[11px] text-slate-300 transition hover:bg-white/[0.08]"
                >
                  <Pin className="h-3 w-3" />
                  Fijar todos
                </button>
                <button
                  type="button"
                  onClick={() => setAllNodesPinned(false)}
                  className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] py-1.5 text-[11px] text-slate-300 transition hover:bg-white/[0.08]"
                >
                  <PinOff className="h-3 w-3" />
                  Liberar
                </button>
              </div>

              <button
                type="button"
                onClick={reheatGraph}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 py-1.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Re-estabilizar centralidad
              </button>

              <button
                type="button"
                onClick={syncGraphToCanvas}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-violet-500/25 bg-violet-500/10 py-1.5 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/20"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Copiar layout al Lienzo
              </button>
            </div>
          </section>
        ) : null}
      </div>

      {/* Compact Diagnostics entry + Footer stats bar */}
      <div className="border-t border-white/[0.08] bg-[#0b0e15] p-2.5">
        <button
          type="button"
          onClick={onOpenDiagnosticsModal}
          className="flex w-full items-center justify-between rounded-lg border border-white/[0.08] bg-[#121623] px-2.5 py-2 text-left transition hover:border-violet-400/40 hover:bg-[#171c2c]"
        >
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
            <Activity className="h-3.5 w-3.5 text-violet-400" />
            Diagnóstico
          </span>
          <span className="flex items-center gap-1 font-mono text-[10px]">
            {diagnostics.blockedNodes.length > 0 ? (
              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-300" title="Bloqueos">
                {diagnostics.blockedNodes.length}!
              </span>
            ) : null}
            {diagnostics.directedCycles.length > 0 ? (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-300" title="Ciclos">
                {diagnostics.directedCycles.length}↻
              </span>
            ) : null}
            {diagnostics.missingLinkSuggestions.length > 0 ? (
              <span
                className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200"
                title="Enlaces sugeridos"
              >
                +{diagnostics.missingLinkSuggestions.length}
              </span>
            ) : null}
            {diagnostics.blockedNodes.length === 0 &&
            diagnostics.directedCycles.length === 0 &&
            diagnostics.missingLinkSuggestions.length === 0 ? (
              <span className="text-emerald-400">OK</span>
            ) : null}
          </span>
        </button>

        <div className="mt-2 flex items-center justify-between px-1 text-[11px] text-slate-400">
          <span>
            <strong className="font-mono text-slate-200">{visibleNodeCount}</strong>/{board.nodes.length}{" "}
            ideas
          </span>
          <span>
            <strong className="font-mono text-slate-200">{visibleEdgeCount}</strong> enlaces
          </span>
        </div>
      </div>
    </aside>
  );
}
