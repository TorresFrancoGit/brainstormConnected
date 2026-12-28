"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Link2,
  Network,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Unlink,
  X,
} from "lucide-react";
import type { Board, IdeaNode, TagDefinition } from "@/types/graph";
import type { BoardDiagnostics, MissingLinkSuggestion } from "@/lib/graph-analysis";
import { resolveNodeColor } from "@/lib/graph-utils";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";

type DiagnosticsTab = "bottlenecks" | "topology" | "suggestions";

interface GraphDiagnosticsModalProps {
  open: boolean;
  board: Board;
  diagnostics: BoardDiagnostics;
  onClose: () => void;
}

export function GraphDiagnosticsModal({
  open,
  board,
  diagnostics,
  onClose,
}: GraphDiagnosticsModalProps) {
  const [tab, setTab] = useState<DiagnosticsTab>("bottlenecks");
  const defaultRelationTypeId = useWorkspaceStore((s) => s.defaultRelationTypeId);
  const [suggestionRelId, setSuggestionRelId] = useState<string>(defaultRelationTypeId);

  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const addEdge = useWorkspaceStore((s) => s.addEdge);
  const showToast = useWorkspaceStore((s) => s.showToast);

  const nodeMap = useMemo(
    () => new Map<string, IdeaNode>(board.nodes.map((n) => [n.id, n])),
    [board.nodes]
  );

  const tagMap = useMemo(
    () => new Map<string, TagDefinition>(board.tags.map((t) => [t.id, t])),
    [board.tags]
  );

  if (!open) return null;

  const effectiveRelId = board.relationTypes.some((r) => r.id === suggestionRelId)
    ? suggestionRelId
    : board.relationTypes.find((r) => r.id === "rel_related")?.id ??
      board.relationTypes[0]?.id ??
      "rel_related";

  const jumpToNode = (nodeId: string) => {
    selectNode(nodeId, true, true);
    onClose();
  };

  const handleConnectSuggestion = (sug: MissingLinkSuggestion) => {
    const src = nodeMap.get(sug.sourceId);
    const tgt = nodeMap.get(sug.targetId);
    const created = addEdge(sug.sourceId, sug.targetId, effectiveRelId);
    if (created) {
      // Keep current selection tidy without closing the diagnostics modal so user can connect multiple suggestions in a row
      selectNode(sug.sourceId, false, false);
      showToast(`Conectado: ${src?.title ?? ""} → ${tgt?.title ?? ""}`);
    }
  };

  const totalIslands = diagnostics.clusters.length;
  const isUnified = totalIslands <= 1 && diagnostics.orphanNodes.length === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#121623] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/25">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Análisis y diagnóstico del grafo</h2>
              <p className="text-[11px] text-slate-400">
                {board.name} · {diagnostics.nodeCount} ideas · {diagnostics.edgeCount} relaciones
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-2 border-b border-white/[0.08] bg-[#0d1018] px-5 py-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/[0.07] bg-[#131724] px-3 py-2">
            <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Conectividad
            </span>
            <p
              className={cn(
                "mt-0.5 text-xs font-semibold",
                isUnified ? "text-emerald-300" : "text-amber-300"
              )}
            >
              {isUnified
                ? "Mapa unificado"
                : `${totalIslands} ${totalIslands === 1 ? "isla" : "islas"} · ${diagnostics.orphanNodes.length} sueltas`}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#131724] px-3 py-2">
            <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Conflictos
            </span>
            <p
              className={cn(
                "mt-0.5 font-mono text-xs font-semibold",
                diagnostics.blockedNodes.length > 0 ? "text-rose-300" : "text-slate-200"
              )}
            >
              {diagnostics.blockedNodes.length} bloqueos · {diagnostics.reviewCount} rev.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#131724] px-3 py-2">
            <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Ciclos dirigidos
            </span>
            <p
              className={cn(
                "mt-0.5 font-mono text-xs font-semibold",
                diagnostics.directedCycles.length > 0 ? "text-amber-300" : "text-emerald-300"
              )}
            >
              {diagnostics.directedCycles.length}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#131724] px-3 py-2">
            <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Sugerencias
            </span>
            <p className="mt-0.5 font-mono text-xs font-semibold text-violet-300">
              {diagnostics.missingLinkSuggestions.length} enlaces
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/[0.08] px-5 pt-2">
          <button
            type="button"
            onClick={() => setTab("bottlenecks")}
            className={cn(
              "flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition",
              tab === "bottlenecks"
                ? "border-violet-400 text-white"
                : "border-transparent text-slate-400 hover:text-slate-200"
            )}
          >
            <AlertOctagon className="h-3.5 w-3.5" />
            Claves y bloqueos
          </button>
          <button
            type="button"
            onClick={() => setTab("topology")}
            className={cn(
              "flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition",
              tab === "topology"
                ? "border-violet-400 text-white"
                : "border-transparent text-slate-400 hover:text-slate-200"
            )}
          >
            <Network className="h-3.5 w-3.5" />
            Ciclos y clústeres ({diagnostics.directedCycles.length + totalIslands})
          </button>
          <button
            type="button"
            onClick={() => setTab("suggestions")}
            className={cn(
              "flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition",
              tab === "suggestions"
                ? "border-violet-400 text-white"
                : "border-transparent text-slate-400 hover:text-slate-200"
            )}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Enlaces sugeridos ({diagnostics.missingLinkSuggestions.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {tab === "bottlenecks" ? (
            <>
              {/* Blocked nodes */}
              <section>
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                  <AlertOctagon className="h-3.5 w-3.5" />
                  Ideas en conflicto / bloqueadas ({diagnostics.blockedNodes.length})
                </h3>
                {diagnostics.blockedNodes.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] px-3 py-2.5 text-xs text-emerald-200">
                    No hay ideas marcadas en estado Conflicto / Bloqueada.
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {diagnostics.blockedNodes.map(({ node, totalDegree }) => (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => jumpToNode(node.id)}
                        className="flex w-full items-center justify-between rounded-xl border border-rose-500/25 bg-rose-500/[0.07] px-3 py-2 text-left text-xs transition hover:bg-rose-500/15"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-400" />
                          <span className="truncate font-semibold text-rose-100">{node.title}</span>
                        </div>
                        <span className="ml-2 flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] text-rose-200/80">
                          {totalDegree} enlaces
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Key nodes / Bottlenecks ranking */}
              <section>
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <GitBranch className="h-3.5 w-3.5" />
                  Ranking de nodos clave y cuellos de botella
                </h3>
                {diagnostics.keyNodes.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Agregá conexiones entre ideas para detectar nodos clave.
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {diagnostics.keyNodes.map((item, idx) => {
                      const color = resolveNodeColor(item.node, tagMap);
                      return (
                        <button
                          key={item.node.id}
                          type="button"
                          onClick={() => jumpToNode(item.node.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-left text-xs transition hover:border-white/15 hover:bg-white/[0.05]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="w-4 shrink-0 font-mono text-[10px] text-slate-500">
                              #{idx + 1}
                            </span>
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            <span className="truncate font-semibold text-slate-100">
                              {item.node.title}
                            </span>
                            {item.node.featured ? (
                              <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                            ) : null}
                            {item.isBottleneck ? (
                              <span className="shrink-0 rounded-full border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-medium text-amber-200">
                                Cuello de botella
                              </span>
                            ) : null}
                          </div>

                          <div className="flex shrink-0 items-center gap-2 font-mono text-[10.5px] text-slate-400">
                            <span title="Entrantes y salientes">
                              ←{item.inDegree} · {item.outDegree}→
                            </span>
                            <span
                              className="rounded bg-violet-500/15 px-1.5 py-0.5 text-violet-200"
                              title="Alcance a 2 saltos"
                            >
                              +{item.impactReach2Hops}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : null}

          {tab === "topology" ? (
            <>
              {/* Directed dependency cycles */}
              <section>
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  <RefreshCw className="h-3.5 w-3.5" />
                  Ciclos de dependencia dirigida ({diagnostics.directedCycles.length})
                </h3>
                {diagnostics.directedCycles.length === 0 ? (
                  <div className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] px-3 py-2.5 text-xs text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span>No se detectaron ciclos cerrados en relaciones dirigidas.</span>
                  </div>
                ) : (
                  <div className="mt-2 space-y-2">
                    {diagnostics.directedCycles.map((cycle, idx) => (
                      <div
                        key={cycle.key}
                        className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3"
                      >
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/80">
                          Ciclo #{idx + 1} · {cycle.nodeIds.length} pasos
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {[...cycle.nodeIds, cycle.nodeIds[0]].map((nodeId, stepIdx) => {
                            const node = nodeMap.get(nodeId);
                            if (!node) return null;
                            return (
                              <span key={`${nodeId}_${stepIdx}`} className="inline-flex items-center gap-1.5">
                                {stepIdx > 0 ? (
                                  <ArrowRight className="h-3 w-3 text-amber-400/70" />
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => jumpToNode(node.id)}
                                  className="rounded-md border border-amber-400/25 bg-[#0e1119] px-2 py-0.5 text-[11px] font-medium text-amber-100 hover:border-amber-300 hover:text-white"
                                >
                                  {node.title}
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Connected clusters */}
              <section>
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Network className="h-3.5 w-3.5" />
                  Clústeres / Islas conectadas ({diagnostics.clusters.length})
                </h3>
                {diagnostics.clusters.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Todavía no hay grupos conectados.</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {diagnostics.clusters.map((cluster, idx) => {
                      const hub = nodeMap.get(cluster.hubNodeId);
                      return (
                        <div
                          key={cluster.id}
                          className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-200">
                              Clúster #{idx + 1}
                              {hub ? (
                                <span className="ml-1.5 font-normal text-slate-400">
                                  (núcleo: {hub.title})
                                </span>
                              ) : null}
                            </span>
                            <span className="font-mono text-[10.5px] text-slate-400">
                              {cluster.nodeIds.length} ideas · {cluster.edgeCount} enlaces
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1">
                            {cluster.nodeIds.slice(0, 12).map((id) => {
                              const n = nodeMap.get(id);
                              if (!n) return null;
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => jumpToNode(id)}
                                  className="rounded-md border border-white/10 bg-[#0b0e16] px-2 py-0.5 text-[11px] text-slate-300 hover:border-violet-400/50 hover:text-white"
                                >
                                  {n.title}
                                </button>
                              );
                            })}
                            {cluster.nodeIds.length > 12 ? (
                              <span className="px-1.5 py-0.5 text-[10.5px] text-slate-500">
                                +{cluster.nodeIds.length - 12} más
                              </span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Orphan nodes */}
              <section>
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Unlink className="h-3.5 w-3.5" />
                  Ideas huérfanas sin conexiones ({diagnostics.orphanNodes.length})
                </h3>
                {diagnostics.orphanNodes.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Todas las ideas tienen al menos una conexión.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {diagnostics.orphanNodes.map((node) => (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => jumpToNode(node.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-2.5 py-1 text-xs text-amber-100 hover:bg-amber-500/15"
                      >
                        <span>{node.title}</span>
                        <ArrowRight className="h-3 w-3 text-amber-400" />
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}

          {tab === "suggestions" ? (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0b0e15] px-3 py-2">
                <span className="text-[11px] text-slate-400">
                  Tipo de relación al conectar sugerencias:
                </span>
                <select
                  aria-label="Relación para nuevas sugerencias"
                  value={effectiveRelId}
                  onChange={(e) => setSuggestionRelId(e.target.value)}
                  className="rounded-lg border border-white/12 bg-[#121623] px-2.5 py-1 text-xs text-slate-200 focus:border-violet-400 focus:outline-none"
                >
                  {board.relationTypes.map((rel) => (
                    <option key={rel.id} value={rel.id}>
                      {rel.label}
                    </option>
                  ))}
                </select>
              </div>

              {diagnostics.missingLinkSuggestions.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] px-4 py-4 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    No se detectaron enlaces faltantes entre menciones de notas ni etiquetas
                    compartidas.
                  </span>
                </div>
              ) : (
                <div className="space-y-2">
                  {diagnostics.missingLinkSuggestions.map((sug) => {
                    const src = nodeMap.get(sug.sourceId);
                    const tgt = nodeMap.get(sug.targetId);
                    if (!src || !tgt) return null;

                    return (
                      <div
                        key={sug.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2.5 transition hover:border-white/15"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => jumpToNode(src.id)}
                              className="font-semibold text-slate-100 hover:text-violet-300 hover:underline"
                            >
                              {src.title}
                            </button>
                            <ArrowRight className="h-3 w-3 shrink-0 text-slate-500" />
                            <button
                              type="button"
                              onClick={() => jumpToNode(tgt.id)}
                              className="font-semibold text-slate-100 hover:text-violet-300 hover:underline"
                            >
                              {tgt.title}
                            </button>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium",
                                sug.reason === "shared-tags"
                                  ? "bg-cyan-500/15 text-cyan-200"
                                  : "bg-violet-500/15 text-violet-200"
                              )}
                            >
                              <Link2 className="h-2.5 w-2.5" />
                              {sug.reason === "wiki-mention"
                                ? "Wiki-link"
                                : sug.reason === "text-mention"
                                  ? "Mención"
                                  : "Etiquetas"}
                            </span>
                            <span>{sug.reasonDetail}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleConnectSuggestion(sug)}
                          className="flex shrink-0 items-center gap-1 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-400"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Conectar
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
