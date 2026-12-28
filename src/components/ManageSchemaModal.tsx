"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import type { Board, LineStyle, RelationType, TagDefinition } from "@/types/graph";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";

export type SchemaModalTab = "tags" | "relations";

const COLOR_SWATCHES = [
  "#8b5cf6",
  "#6366f1",
  "#06b6d4",
  "#10b981",
  "#84cc16",
  "#f59e0b",
  "#f97316",
  "#f43f5e",
  "#ec4899",
  "#94a3b8",
];

interface ManageSchemaModalProps {
  open: boolean;
  initialTab?: SchemaModalTab;
  board: Board;
  onClose: () => void;
}

export function ManageSchemaModal({
  open,
  initialTab = "tags",
  board,
  onClose,
}: ManageSchemaModalProps) {
  if (!open) return null;
  return (
    <ManageSchemaModalContent
      key={initialTab}
      initialTab={initialTab}
      board={board}
      onClose={onClose}
    />
  );
}

function ManageSchemaModalContent({
  initialTab,
  board,
  onClose,
}: {
  initialTab: SchemaModalTab;
  board: Board;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<SchemaModalTab>(initialTab);

  // Create new Tag state
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState(COLOR_SWATCHES[0]);

  // Inline edit Tag state
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editTagName, setEditTagName] = useState("");
  const [editTagColor, setEditTagColor] = useState(COLOR_SWATCHES[0]);
  const [confirmDeleteTagId, setConfirmDeleteTagId] = useState<string | null>(null);

  // Create new Relation Type state
  const [newRelLabel, setNewRelLabel] = useState("");
  const [newRelDesc, setNewRelDesc] = useState("");
  const [newRelColor, setNewRelColor] = useState(COLOR_SWATCHES[2]);
  const [newRelStyle, setNewRelStyle] = useState<LineStyle>("solid");
  const [newRelDirected, setNewRelDirected] = useState(true);

  // Inline edit Relation Type state
  const [editingRelId, setEditingRelId] = useState<string | null>(null);
  const [editRelLabel, setEditRelLabel] = useState("");
  const [editRelDesc, setEditRelDesc] = useState("");
  const [editRelColor, setEditRelColor] = useState(COLOR_SWATCHES[2]);
  const [editRelStyle, setEditRelStyle] = useState<LineStyle>("solid");
  const [editRelDirected, setEditRelDirected] = useState(true);
  const [confirmDeleteRelId, setConfirmDeleteRelId] = useState<string | null>(null);

  const addTag = useWorkspaceStore((s) => s.addTag);
  const updateTag = useWorkspaceStore((s) => s.updateTag);
  const deleteTag = useWorkspaceStore((s) => s.deleteTag);
  const addRelationType = useWorkspaceStore((s) => s.addRelationType);
  const updateRelationType = useWorkspaceStore((s) => s.updateRelationType);
  const deleteRelationType = useWorkspaceStore((s) => s.deleteRelationType);
  const showToast = useWorkspaceStore((s) => s.showToast);

  // Intercept Escape to cancel active inline edit before closing modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (editingTagId || editingRelId || confirmDeleteTagId || confirmDeleteRelId) {
        e.stopPropagation();
        setEditingTagId(null);
        setEditingRelId(null);
        setConfirmDeleteTagId(null);
        setConfirmDeleteRelId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [editingTagId, editingRelId, confirmDeleteTagId, confirmDeleteRelId]);

  const usageCounts = useMemo(() => {
    const tagUsage = new Map<string, number>();
    const relUsage = new Map<string, number>();
    for (const node of board.nodes) {
      for (const tid of node.tagIds) {
        tagUsage.set(tid, (tagUsage.get(tid) ?? 0) + 1);
      }
    }
    for (const edge of board.edges) {
      relUsage.set(edge.relationTypeId, (relUsage.get(edge.relationTypeId) ?? 0) + 1);
    }
    return { tagUsage, relUsage };
  }, [board.nodes, board.edges]);

  // Tag handlers
  const startEditTag = (tag: TagDefinition) => {
    setConfirmDeleteTagId(null);
    setEditingTagId(tag.id);
    setEditTagName(tag.name);
    setEditTagColor(tag.color);
  };

  const handleSaveTagEdit = (e: React.FormEvent, tagId: string) => {
    e.preventDefault();
    const trimmed = editTagName.trim();
    if (!trimmed) return;
    const duplicate = board.tags.some(
      (t) => t.id !== tagId && t.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      showToast(`Ya existe una etiqueta llamada "${trimmed}"`);
      return;
    }
    updateTag(tagId, { name: trimmed, color: editTagColor });
    setEditingTagId(null);
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    const duplicate = board.tags.some(
      (t) => t.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      showToast(`Ya existe la etiqueta "${trimmed}"`);
      return;
    }
    addTag(trimmed, newTagColor);
    setNewTagName("");
  };

  const handleRequestDeleteTag = (tagId: string) => {
    const usedBy = usageCounts.tagUsage.get(tagId) ?? 0;
    if (usedBy > 0) {
      setEditingTagId(null);
      setConfirmDeleteTagId(tagId);
    } else {
      deleteTag(tagId);
    }
  };

  // Relation Type handlers
  const startEditRel = (rel: RelationType) => {
    setConfirmDeleteRelId(null);
    setEditingRelId(rel.id);
    setEditRelLabel(rel.label);
    setEditRelDesc(rel.description ?? "");
    setEditRelColor(rel.color);
    setEditRelStyle(rel.lineStyle);
    setEditRelDirected(rel.directed);
  };

  const handleSaveRelEdit = (e: React.FormEvent, relId: string) => {
    e.preventDefault();
    const trimmed = editRelLabel.trim();
    if (!trimmed) return;
    const duplicate = board.relationTypes.some(
      (r) => r.id !== relId && r.label.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      showToast(`Ya existe una relación llamada "${trimmed}"`);
      return;
    }
    updateRelationType(relId, {
      label: trimmed,
      description: editRelDesc,
      color: editRelColor,
      lineStyle: editRelStyle,
      directed: editRelDirected,
    });
    setEditingRelId(null);
  };

  const handleAddRel = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRelLabel.trim();
    if (!trimmed) return;
    const duplicate = board.relationTypes.some(
      (r) => r.label.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      showToast(`Ya existe la relación "${trimmed}"`);
      return;
    }
    addRelationType({
      label: trimmed,
      description: newRelDesc,
      color: newRelColor,
      lineStyle: newRelStyle,
      directed: newRelDirected,
    });
    setNewRelLabel("");
    setNewRelDesc("");
  };

  const handleRequestDeleteRel = (relId: string) => {
    const usedBy = usageCounts.relUsage.get(relId) ?? 0;
    if (usedBy > 0) {
      setEditingRelId(null);
      setConfirmDeleteRelId(relId);
    } else {
      deleteRelationType(relId);
    }
  };

  const styleLabels: Record<LineStyle, string> = {
    solid: "Continua",
    dashed: "Discontinua",
    dotted: "Punteada",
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
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Personalizar tablero</h2>
            <p className="text-[11px] text-slate-400">
              Creá, editá o eliminá etiquetas y tipos de relación sin saturar el lienzo.
            </p>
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

        {/* Tabs */}
        <div className="flex border-b border-white/[0.08] px-4 pt-2">
          <button
            type="button"
            onClick={() => {
              setTab("tags");
              setEditingRelId(null);
              setConfirmDeleteRelId(null);
            }}
            className={cn(
              "border-b-2 px-3 py-2 text-xs font-semibold transition",
              tab === "tags"
                ? "border-violet-400 text-white"
                : "border-transparent text-slate-400 hover:text-slate-200"
            )}
          >
            Etiquetas ({board.tags.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("relations");
              setEditingTagId(null);
              setConfirmDeleteTagId(null);
            }}
            className={cn(
              "border-b-2 px-3 py-2 text-xs font-semibold transition",
              tab === "relations"
                ? "border-violet-400 text-white"
                : "border-transparent text-slate-400 hover:text-slate-200"
            )}
          >
            Tipos de relación ({board.relationTypes.length})
          </button>
        </div>

        <div className="p-4">
          {tab === "tags" ? (
            <div className="space-y-4">
              {/* Tag list with inline Edit & Delete */}
              <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                {board.tags.length === 0 ? (
                  <p className="py-5 text-center text-xs text-slate-500">
                    Este tablero todavía no tiene etiquetas. Creá la primera abajo.
                  </p>
                ) : (
                  board.tags.map((tag) => {
                    const usedBy = usageCounts.tagUsage.get(tag.id) ?? 0;

                    if (editingTagId === tag.id) {
                      return (
                        <form
                          key={tag.id}
                          onSubmit={(e) => handleSaveTagEdit(e, tag.id)}
                          className="space-y-2.5 rounded-xl border border-violet-400/40 bg-[#0b0e16] p-3"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              autoFocus
                              type="text"
                              value={editTagName}
                              onChange={(e) => setEditTagName(e.target.value)}
                              placeholder="Nombre de la etiqueta…"
                              className="flex-1 rounded-lg border border-white/12 bg-[#121623] px-2.5 py-1.5 text-xs text-white focus:border-violet-400 focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={!editTagName.trim()}
                              title="Guardar cambios"
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500 text-white hover:bg-violet-400 disabled:opacity-40"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTagId(null)}
                              title="Cancelar"
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-slate-300 hover:bg-white/10"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <ColorPickerRow value={editTagColor} onChange={setEditTagColor} />
                        </form>
                      );
                    }

                    if (confirmDeleteTagId === tag.id) {
                      return (
                        <div
                          key={tag.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs"
                        >
                          <span className="text-rose-200">
                            <strong>{tag.name}</strong> está en {usedBy}{" "}
                            {usedBy === 1 ? "idea" : "ideas"}. ¿Eliminarla?
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                deleteTag(tag.id);
                                setConfirmDeleteTagId(null);
                              }}
                              className="rounded-md bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-400"
                            >
                              Eliminar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTagId(null)}
                              className="rounded-md bg-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/20"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={tag.id}
                        className="group flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 transition hover:border-white/15"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/10"
                            style={{ backgroundColor: tag.color }}
                          />
                          <span className="truncate text-xs font-semibold text-slate-100">
                            {tag.name}
                          </span>
                          <span className="shrink-0 rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                            {usedBy} {usedBy === 1 ? "idea" : "ideas"}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditTag(tag)}
                            title="Editar etiqueta"
                            className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteTag(tag.id)}
                            title="Eliminar etiqueta"
                            className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Create new Tag form */}
              <form
                onSubmit={handleAddTag}
                className="space-y-3 rounded-xl border border-white/10 bg-[#0b0e15] p-3"
              >
                <p className="text-[11px] font-semibold text-slate-300">Nueva etiqueta</p>
                <input
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="Ej: Personaje, Plugin, Hipótesis, Urgente…"
                  className="w-full rounded-lg border border-white/10 bg-[#121623] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                />
                <ColorPickerRow value={newTagColor} onChange={setNewTagColor} />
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
          ) : (
            <div className="space-y-4">
              {/* Relation Type list with inline Edit & Delete */}
              <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                {board.relationTypes.map((rel) => {
                  const usedBy = usageCounts.relUsage.get(rel.id) ?? 0;

                  if (editingRelId === rel.id) {
                    return (
                      <form
                        key={rel.id}
                        onSubmit={(e) => handleSaveRelEdit(e, rel.id)}
                        className="space-y-2.5 rounded-xl border border-violet-400/40 bg-[#0b0e16] p-3"
                      >
                        <div className="flex gap-2">
                          <input
                            autoFocus
                            type="text"
                            value={editRelLabel}
                            onChange={(e) => setEditRelLabel(e.target.value)}
                            placeholder="Nombre de la relación…"
                            className="flex-1 rounded-lg border border-white/12 bg-[#121623] px-2.5 py-1.5 text-xs text-white focus:border-violet-400 focus:outline-none"
                          />
                          <select
                            value={editRelStyle}
                            onChange={(e) => setEditRelStyle(e.target.value as LineStyle)}
                            className="rounded-lg border border-white/12 bg-[#121623] px-2 py-1.5 text-xs text-slate-200 focus:outline-none"
                          >
                            <option value="solid">Continua</option>
                            <option value="dashed">Discontinua</option>
                            <option value="dotted">Punteada</option>
                          </select>
                        </div>

                        <input
                          type="text"
                          value={editRelDesc}
                          onChange={(e) => setEditRelDesc(e.target.value)}
                          placeholder="Descripción breve (opcional)…"
                          className="w-full rounded-lg border border-white/10 bg-[#121623] px-2.5 py-1.5 text-[11px] text-slate-200 placeholder:text-slate-600 focus:border-violet-400 focus:outline-none"
                        />

                        <ColorPickerRow value={editRelColor} onChange={setEditRelColor} />

                        <div className="flex items-center justify-between pt-0.5">
                          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
                            <input
                              type="checkbox"
                              checked={editRelDirected}
                              onChange={(e) => setEditRelDirected(e.target.checked)}
                              className="accent-violet-500"
                            />
                            Dirigida (con flecha)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingRelId(null)}
                              className="rounded-md px-2.5 py-1 text-[11px] text-slate-400 hover:text-slate-200"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              disabled={!editRelLabel.trim()}
                              className="flex items-center gap-1 rounded-md bg-violet-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-400 disabled:opacity-40"
                            >
                              <Check className="h-3 w-3" />
                              Guardar
                            </button>
                          </div>
                        </div>
                      </form>
                    );
                  }

                  if (confirmDeleteRelId === rel.id) {
                    return (
                      <div
                        key={rel.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs"
                      >
                        <span className="text-rose-200">
                          Usada en {usedBy} {usedBy === 1 ? "enlace" : "enlaces"} (se reasignarán).
                          ¿Eliminar?
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              deleteRelationType(rel.id);
                              setConfirmDeleteRelId(null);
                            }}
                            className="rounded-md bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-400"
                          >
                            Eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRelId(null)}
                            className="rounded-md bg-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/20"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={rel.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 transition hover:border-white/15"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="inline-block w-5 shrink-0 border-t-2"
                          style={{ borderColor: rel.color, borderStyle: rel.lineStyle }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-semibold text-slate-100">
                              {rel.label}
                            </p>
                            <span className="shrink-0 rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                              {usedBy}
                            </span>
                          </div>
                          <p className="truncate text-[10.5px] text-slate-500">
                            {rel.directed ? "Dirigida →" : "Mutua ↔"} · {styleLabels[rel.lineStyle]}
                            {rel.description ? ` · ${rel.description}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditRel(rel)}
                          title="Editar tipo de relación"
                          className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {board.relationTypes.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteRel(rel.id)}
                            title="Eliminar tipo de relación"
                            className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Create new Relation Type form */}
              <form
                onSubmit={handleAddRel}
                className="space-y-3 rounded-xl border border-white/10 bg-[#0b0e15] p-3"
              >
                <p className="text-[11px] font-semibold text-slate-300">
                  Nuevo tipo de relación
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
                    className="rounded-lg border border-white/10 bg-[#121623] px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                  >
                    <option value="solid">Continua</option>
                    <option value="dashed">Discontinua</option>
                    <option value="dotted">Punteada</option>
                  </select>
                </div>

                <input
                  type="text"
                  value={newRelDesc}
                  onChange={(e) => setNewRelDesc(e.target.value)}
                  placeholder="Descripción breve (opcional)…"
                  className="w-full rounded-lg border border-white/10 bg-[#121623] px-2.5 py-1.5 text-[11px] text-slate-200 placeholder:text-slate-600 focus:border-violet-400 focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ColorPickerRow value={newRelColor} onChange={setNewRelColor} />
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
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
          )}
        </div>
      </div>
    </div>
  );
}

function ColorPickerRow({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {COLOR_SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          aria-label={`Color ${c}`}
          className={cn(
            "h-5 w-5 rounded-full transition",
            value.toLowerCase() === c.toLowerCase()
              ? "scale-110 ring-2 ring-white"
              : "opacity-75 hover:opacity-100"
          )}
          style={{ backgroundColor: c }}
        />
      ))}
      <label
        title="Elegir color personalizado"
        className={cn(
          "relative flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full border transition",
          !COLOR_SWATCHES.some((c) => c.toLowerCase() === value.toLowerCase())
            ? "scale-110 border-white ring-2 ring-white"
            : "border-white/25 bg-white/[0.06] hover:border-white/50"
        )}
        style={{
          backgroundColor: COLOR_SWATCHES.some(
            (c) => c.toLowerCase() === value.toLowerCase()
          )
            ? undefined
            : value,
        }}
      >
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
        <span className="text-[10px] font-bold text-white/80">+</span>
      </label>
    </div>
  );
}
