"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Plus, Search, Sparkles, Star, X } from "lucide-react";
import type { Board } from "@/types/graph";
import { resolveNodeColor } from "@/lib/graph-utils";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";

interface QuickCaptureModalProps {
  open: boolean;
  initialTab: "capture" | "jump";
  board: Board;
  visibleNodeIds: Set<string>;
  onClose: () => void;
}

export function QuickCaptureModal({
  open,
  initialTab,
  board,
  visibleNodeIds,
  onClose,
}: QuickCaptureModalProps) {
  if (!open) return null;
  return (
    <QuickCaptureModalContent
      key={initialTab}
      initialTab={initialTab}
      board={board}
      visibleNodeIds={visibleNodeIds}
      onClose={onClose}
    />
  );
}

function QuickCaptureModalContent({
  initialTab,
  board,
  visibleNodeIds,
  onClose,
}: Omit<QuickCaptureModalProps, "open">) {
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const defaultRelationTypeId = useWorkspaceStore((s) => s.defaultRelationTypeId);
  const addNode = useWorkspaceStore((s) => s.addNode);
  const selectNode = useWorkspaceStore((s) => s.selectNode);
  const showToast = useWorkspaceStore((s) => s.showToast);

  const [tab, setTab] = useState<"capture" | "jump">(initialTab);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [featured, setFeatured] = useState(false);
  const [tagId, setTagId] = useState<string>("");
  const [connectToId, setConnectToId] = useState<string>(selectedNodeId ?? "");
  const [relationTypeId, setRelationTypeId] = useState<string>(
    defaultRelationTypeId || board.relationTypes[0]?.id || "rel_related"
  );
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const tagMap = useMemo(() => new Map(board.tags.map((t) => [t.id, t])), [board.tags]);

  const filteredNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return board.nodes.slice(0, 12);
    return board.nodes
      .filter(
        (n) => n.title.toLowerCase().includes(q) || n.notes.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [board.nodes, query]);

  const handleCapture = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const created = addNode({
      title: title.trim(),
      notes: notes.trim(),
      featured,
      tagIds: tagId ? [tagId] : [],
      connectFromId: connectToId || undefined,
      relationTypeId,
    });
    selectNode(created.id, true, true);
    showToast(
      connectToId ? `Creada y conectada "${created.title}"` : `Creada "${created.title}"`
    );
    onClose();
  };

  const handleJump = (nodeId: string) => {
    selectNode(nodeId, true, true);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-[#121623] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Tabs */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-3 py-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-[#0a0d14] p-1">
            <button
              type="button"
              onClick={() => {
                setTab("capture");
                setActiveIndex(0);
              }}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition",
                tab === "capture"
                  ? "bg-violet-500 text-white"
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Captura rápida
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("jump");
                setActiveIndex(0);
              }}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition",
                tab === "jump"
                  ? "bg-violet-500 text-white"
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              <Search className="h-3.5 w-3.5" />
              Saltar a idea
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {tab === "capture" ? (
          <form onSubmit={handleCapture} className="space-y-3.5 p-4">
            <div>
              <input
                autoFocus
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="¿Qué idea, mecánica o concepto querés capturar?"
                className="w-full rounded-xl border border-white/12 bg-[#090b10] px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
              />
            </div>

            <div>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Nota rápida opcional…"
                className="w-full resize-none rounded-xl border border-white/10 bg-[#090b10] px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:border-violet-400 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="text-[10.5px] font-medium uppercase tracking-wider text-slate-500">
                  Etiqueta (opcional)
                </label>
                <select
                  value={tagId}
                  onChange={(e) => setTagId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#090b10] px-2.5 py-2 text-xs text-slate-200 focus:border-violet-400 focus:outline-none"
                >
                  <option value="">Sin etiqueta</option>
                  {board.tags.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10.5px] font-medium uppercase tracking-wider text-slate-500">
                  Conectar desde (opcional)
                </label>
                <select
                  value={connectToId}
                  onChange={(e) => setConnectToId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#090b10] px-2.5 py-2 text-xs text-slate-200 focus:border-violet-400 focus:outline-none"
                >
                  <option value="">Idea suelta</option>
                  {board.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {connectToId ? (
              <div>
                <label className="text-[10.5px] font-medium uppercase tracking-wider text-slate-500">
                  Tipo de relación
                </label>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {board.relationTypes.map((rel) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => setRelationTypeId(rel.id)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                        relationTypeId === rel.id
                          ? "text-white"
                          : "border-white/10 bg-white/[0.02] text-slate-400"
                      )}
                      style={
                        relationTypeId === rel.id
                          ? { borderColor: rel.color, backgroundColor: `${rel.color}28` }
                          : undefined
                      }
                    >
                      {rel.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-amber-200/90">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="accent-amber-400"
                />
                <Star className="h-3.5 w-3.5 text-amber-400" />
                <span>Destacar en el centro</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!title.trim()}
                  className="flex items-center gap-1.5 rounded-lg bg-violet-500 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar al mapa
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" && filteredNodes.length > 0) {
                    e.preventDefault();
                    setActiveIndex((i) => (i + 1) % filteredNodes.length);
                  } else if (e.key === "ArrowUp" && filteredNodes.length > 0) {
                    e.preventDefault();
                    setActiveIndex((i) => (i - 1 + filteredNodes.length) % filteredNodes.length);
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    const chosen = filteredNodes[activeIndex] ?? filteredNodes[0];
                    if (chosen) {
                      handleJump(chosen.id);
                    } else if (query.trim()) {
                      const created = addNode({ title: query.trim() });
                      handleJump(created.id);
                    }
                  }
                }}
                placeholder="Buscar idea por título o nota… (↑ ↓ Enter)"
                className="w-full rounded-xl border border-white/12 bg-[#090b10] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
              />
            </div>

            <div className="mt-2.5 max-h-72 space-y-1 overflow-y-auto">
              {filteredNodes.map((n, index) => {
                const isHidden = !visibleNodeIds.has(n.id);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleJump(n.id)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition",
                      index === activeIndex
                        ? "bg-violet-500/20 ring-1 ring-violet-400/40"
                        : "hover:bg-white/[0.06]"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: resolveNodeColor(n, tagMap) }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {n.featured ? (
                            <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                          ) : null}
                          <p className="truncate text-xs font-semibold text-slate-100">{n.title}</p>
                          {isHidden ? (
                            <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] text-amber-300">
                              oculta por filtro
                            </span>
                          ) : null}
                        </div>
                        {n.notes ? (
                          <p className="truncate text-[11px] text-slate-500">{n.notes}</p>
                        ) : null}
                      </div>
                    </div>
                    <ArrowRight className="ml-2 h-3.5 w-3.5 shrink-0 text-slate-500" />
                  </button>
                );
              })}
              {filteredNodes.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-xs text-slate-500">Sin resultados para &ldquo;{query}&rdquo;</p>
                  {query.trim() ? (
                    <button
                      type="button"
                      onClick={() => {
                        const created = addNode({ title: query.trim() });
                        handleJump(created.id);
                      }}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg bg-violet-500/20 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/30"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Crear &ldquo;{query.trim()}&rdquo;
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
