"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { Board, LineStyle } from "@/types/graph";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";

const COLOR_SWATCHES = [
  "#8b5cf6",
  "#6366f1",
  "#06b6d4",
  "#10b981",
  "#f59e0b",
  "#f97316",
  "#f43f5e",
  "#ec4899",
];

interface ManageSchemaModalProps {
  open: boolean;
  board: Board;
  onClose: () => void;
}

export function ManageSchemaModal({ open, board, onClose }: ManageSchemaModalProps) {
  const [tab, setTab] = useState<"relations" | "tags">("relations");

  const [newRelLabel, setNewRelLabel] = useState("");
  const [newRelColor, setNewRelColor] = useState(COLOR_SWATCHES[2]);
  const [newRelStyle, setNewRelStyle] = useState<LineStyle>("solid");
  const [newRelDirected, setNewRelDirected] = useState(true);

  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState(COLOR_SWATCHES[0]);

  const addRelationType = useWorkspaceStore((s) => s.addRelationType);
  const deleteRelationType = useWorkspaceStore((s) => s.deleteRelationType);
  const addTag = useWorkspaceStore((s) => s.addTag);
  const deleteTag = useWorkspaceStore((s) => s.deleteTag);

  if (!open) return null;

  const handleAddRel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRelLabel.trim()) return;
    addRelationType({
      label: newRelLabel.trim(),
      color: newRelColor,
      lineStyle: newRelStyle,
      directed: newRelDirected,
    });
    setNewRelLabel("");
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    addTag(newTagName.trim(), newTagColor);
    setNewTagName("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-[#121623] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Personalizar tablero</h2>
            <p className="text-[11px] text-slate-400">
              Adaptá etiquetas y relaciones a cualquier temática o disciplina.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/[0.08] px-4 pt-2">
          <button
            type="button"
            onClick={() => setTab("relations")}
            className={cn(
              "border-b-2 px-3 py-2 text-xs font-semibold transition",
              tab === "relations"
                ? "border-violet-400 text-white"
                : "border-transparent text-slate-400 hover:text-slate-200"
            )}
          >
            Tipos de relación ({board.relationTypes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("tags")}
            className={cn(
              "border-b-2 px-3 py-2 text-xs font-semibold transition",
              tab === "tags"
                ? "border-violet-400 text-white"
                : "border-transparent text-slate-400 hover:text-slate-200"
            )}
          >
            Etiquetas ({board.tags.length})
          </button>
        </div>

        <div className="p-4">
          {tab === "relations" ? (
            <div className="space-y-4">
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {board.relationTypes.map((rel) => (
                  <div
                    key={rel.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="inline-block w-5 border-t-2"
                        style={{ borderColor: rel.color, borderStyle: rel.lineStyle }}
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-100">{rel.label}</p>
                        <p className="text-[10.5px] text-slate-500">
                          {rel.directed ? "Dirigida (con flecha)" : "Bidireccional"} · {rel.lineStyle}
                        </p>
                      </div>
                    </div>
                    {board.relationTypes.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => deleteRelationType(rel.id)}
                        className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddRel}
                className="space-y-3 rounded-xl border border-white/10 bg-[#0b0e15] p-3"
              >
                <p className="text-[11px] font-semibold text-slate-300">
                  Crear nuevo tipo de relación
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newRelLabel}
                    onChange={(e) => setNewRelLabel(e.target.value)}
                    placeholder="Ej: Balancea a, Inspira, Contradice…"
                    className="flex-1 rounded-lg border border-white/10 bg-[#121623] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                  />
                  <select
                    value={newRelStyle}
                    onChange={(e) => setNewRelStyle(e.target.value as LineStyle)}
                    className="rounded-lg border border-white/10 bg-[#121623] px-2 py-1.5 text-xs text-slate-200 focus:outline-none"
                  >
                    <option value="solid">Continua</option>
                    <option value="dashed">Discontinua</option>
                    <option value="dotted">Punteada</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewRelColor(c)}
                        className={cn(
                          "h-5 w-5 rounded-full transition",
                          newRelColor === c ? "scale-110 ring-2 ring-white" : "opacity-75 hover:opacity-100"
                        )}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={newRelDirected}
                      onChange={(e) => setNewRelDirected(e.target.checked)}
                      className="accent-violet-500"
                    />
                    Con flecha
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={!newRelLabel.trim()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-500 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar relación
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto pr-1">
                {board.tags.map((tag) => (
                  <div
                    key={tag.id}
                    className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-slate-200"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: tag.color }}
                    />
                    <span>{tag.name}</span>
                    <button
                      type="button"
                      onClick={() => deleteTag(tag.id)}
                      className="text-slate-500 hover:text-rose-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddTag}
                className="space-y-3 rounded-xl border border-white/10 bg-[#0b0e15] p-3"
              >
                <p className="text-[11px] font-semibold text-slate-300">Crear nueva etiqueta</p>
                <input
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="Ej: Personaje, Plugin, Hipótesis, Urgente…"
                  className="w-full rounded-lg border border-white/10 bg-[#121623] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                />
                <div className="flex items-center gap-1.5">
                  {COLOR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewTagColor(c)}
                      className={cn(
                        "h-5 w-5 rounded-full transition",
                        newTagColor === c ? "scale-110 ring-2 ring-white" : "opacity-75 hover:opacity-100"
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={!newTagName.trim()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-500 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar etiqueta
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
