"use client";

import { useRef, useState } from "react";
import {
  Activity,
  Check,
  ChevronDown,
  Download,
  FolderPlus,
  LayoutDashboard,
  Network,
  PanelLeft,
  PanelRight,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import type { Board } from "@/types/graph";
import { liveGraphPositions } from "@/lib/live-graph-positions";
import { encodeBoardToShareUrl } from "@/lib/share";
import { parseImportedBoardJson } from "@/lib/storage";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";
import type { SchemaModalTab } from "./ManageSchemaModal";

interface TopBarProps {
  board: Board;
  leftOpen: boolean;
  rightOpen: boolean;
  diagnosticsAlertCount: number;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenQuickCapture: (tab: "capture" | "jump") => void;
  onOpenSchemaModal: (tab?: SchemaModalTab) => void;
  onOpenExportModal: () => void;
  onOpenDiagnosticsModal: () => void;
}

export function TopBar({
  board,
  leftOpen,
  rightOpen,
  diagnosticsAlertCount,
  onToggleLeft,
  onToggleRight,
  onOpenQuickCapture,
  onOpenSchemaModal,
  onOpenExportModal,
  onOpenDiagnosticsModal,
}: TopBarProps) {
  const boards = useWorkspaceStore((s) => s.boards);
  const viewMode = useWorkspaceStore((s) => s.viewMode);
  const defaultRelationTypeId = useWorkspaceStore((s) => s.defaultRelationTypeId);
  const canUndo = useWorkspaceStore((s) => s.past.length > 0);
  const canRedo = useWorkspaceStore((s) => s.future.length > 0);

  const selectBoard = useWorkspaceStore((s) => s.selectBoard);
  const createBoard = useWorkspaceStore((s) => s.createBoard);
  const renameBoard = useWorkspaceStore((s) => s.renameBoard);
  const deleteBoard = useWorkspaceStore((s) => s.deleteBoard);
  const importBoard = useWorkspaceStore((s) => s.importBoard);
  const restoreDemoBoards = useWorkspaceStore((s) => s.restoreDemoBoards);
  const setViewMode = useWorkspaceStore((s) => s.setViewMode);
  const setDefaultRelationType = useWorkspaceStore((s) => s.setDefaultRelationType);
  const undo = useWorkspaceStore((s) => s.undo);
  const redo = useWorkspaceStore((s) => s.redo);
  const showToast = useWorkspaceStore((s) => s.showToast);

  const [boardMenuOpen, setBoardMenuOpen] = useState(false);
  const [creatingBoard, setCreatingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const [renamingBoardId, setRenamingBoardId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeRel =
    board.relationTypes.find((r) => r.id === defaultRelationTypeId) ?? board.relationTypes[0];

  const closeBoardMenu = () => {
    setBoardMenuOpen(false);
    setCreatingBoard(false);
    setRenamingBoardId(null);
    setConfirmDeleteId(null);
  };

  const handleCreateBoard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBoardName.trim()) return;
    createBoard(newBoardName.trim());
    setNewBoardName("");
    closeBoardMenu();
  };

  const handleRenameSubmit = (e: React.FormEvent, boardId: string) => {
    e.preventDefault();
    if (!renameValue.trim()) return;
    renameBoard(boardId, renameValue.trim());
    setRenamingBoardId(null);
    showToast("Tablero renombrado");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseImportedBoardJson(text, file.name);
    if (parsed) {
      importBoard(parsed);
    } else {
      showToast("Archivo no válido (se aceptan .json de Brainstorm o .canvas de Obsidian)");
    }
    e.target.value = "";
  };

  const handleShareBoard = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      // Snapshot latest live graph positions into the shared board copy
      const snapshotBoard: Board = {
        ...board,
        nodes: board.nodes.map((n) => {
          const live = liveGraphPositions.get(n.id);
          return live
            ? { ...n, graphPos: { x: Math.round(live.x), y: Math.round(live.y) } }
            : n;
        }),
      };
      const result = await encodeBoardToShareUrl(snapshotBoard);
      if (!result.ok) {
        showToast(result.error ?? "El tablero excede el límite seguro para enlace");
        return;
      }

      let copied = false;
      try {
        await navigator.clipboard.writeText(result.url);
        copied = true;
      } catch {
        const ta = document.createElement("textarea");
        ta.value = result.url;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand("copy");
        ta.remove();
      }

      if (result.warning) {
        showToast(copied ? `Enlace copiado · ${result.warning}` : result.warning);
      } else {
        showToast(
          copied
            ? "Enlace de vista previa copiado al portapapeles"
            : "No se pudo copiar el enlace al portapapeles"
        );
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0e1119]/95 px-2.5 backdrop-blur sm:gap-3 sm:px-3">
      {/* Left: Sidebar toggle + Brand + Board Switcher */}
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onToggleLeft}
          title={leftOpen ? "Ocultar panel de filtros" : "Mostrar panel de filtros"}
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition",
            leftOpen
              ? "border-white/10 bg-white/[0.06] text-slate-200"
              : "border-transparent text-slate-400 hover:bg-white/[0.06] hover:text-slate-200"
          )}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="hidden items-center gap-2 pr-1 sm:flex">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-violet-400/40 bg-[#141229] shadow-md shadow-violet-500/20">
            <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
              <line x1="16" y1="16" x2="8" y2="9" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" />
              <line x1="16" y1="16" x2="24" y2="9.5" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
              <line x1="16" y1="16" x2="23" y2="23.5" stroke="#10b981" strokeWidth="2" strokeLinecap="round" />
              <line x1="16" y1="16" x2="8.5" y2="23" stroke="#a78bfa" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="8" cy="9" r="2.7" fill="#22d3ee" />
              <circle cx="24" cy="9.5" r="2.7" fill="#f59e0b" />
              <circle cx="23" cy="23.5" r="2.7" fill="#10b981" />
              <circle cx="8.5" cy="23" r="2.2" fill="#c084fc" />
              <circle cx="16" cy="16" r="4.2" fill="#8b5cf6" stroke="#ffffff" strokeWidth="1.4" />
            </svg>
          </div>
          <span className="hidden text-xs font-bold tracking-tight text-slate-200 xl:inline">
            Brainstorm<span className="text-violet-400">Connected</span>
          </span>
        </div>

        <div className="hidden h-5 w-px bg-white/10 sm:block" />

        {/* Board Dropdown */}
        <div className="relative min-w-0">
          <button
            type="button"
            onClick={() => (boardMenuOpen ? closeBoardMenu() : setBoardMenuOpen(true))}
            className="flex max-w-[155px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#151926] px-2.5 py-1.5 text-left text-xs font-medium text-slate-100 transition hover:border-white/20 hover:bg-[#1a1f2f] sm:max-w-[240px]"
          >
            <span className="truncate">{board.name}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          </button>

          {boardMenuOpen ? (
            <>
              <div className="fixed inset-0 z-40" onClick={closeBoardMenu} />
              <div className="absolute left-0 top-10 z-50 w-80 rounded-xl border border-white/12 bg-[#131724] p-2 shadow-2xl">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Tableros ({boards.length})
                </div>
                <div className="mt-1 max-h-60 space-y-1 overflow-y-auto">
                  {boards.map((b) => {
                    const isRenaming = renamingBoardId === b.id;
                    const isConfirmingDelete = confirmDeleteId === b.id;

                    if (isRenaming) {
                      return (
                        <form
                          key={b.id}
                          onSubmit={(e) => handleRenameSubmit(e, b.id)}
                          className="flex items-center gap-1 rounded-lg bg-[#0b0e16] p-1"
                        >
                          <input
                            autoFocus
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="min-w-0 flex-1 rounded px-2 py-1 text-xs text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            title="Guardar nombre"
                            className="rounded bg-violet-500 p-1 text-white hover:bg-violet-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingBoardId(null)}
                            className="rounded p-1 text-slate-400 hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      );
                    }

                    if (isConfirmingDelete) {
                      return (
                        <div
                          key={b.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate text-rose-200">¿Eliminar &ldquo;{b.name}&rdquo;?</span>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteBoard(b.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded bg-rose-500 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-400"
                            >
                              Sí
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-white/20"
                            >
                              No
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={b.id}
                        className={cn(
                          "group flex items-center justify-between rounded-lg px-2 py-1.5 text-xs transition",
                          b.id === board.id
                            ? "bg-violet-500/15 text-violet-200"
                            : "text-slate-300 hover:bg-white/[0.06]"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            selectBoard(b.id);
                            closeBoardMenu();
                          }}
                          className="flex min-w-0 flex-1 flex-col text-left"
                        >
                          <span className="truncate font-medium">{b.name}</span>
                          <span className="text-[10px] text-slate-500">
                            {b.nodes.length} ideas · {b.edges.length} conexiones
                          </span>
                        </button>
                        <div className="ml-1 flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                              setRenamingBoardId(b.id);
                              setRenameValue(b.name);
                            }}
                            title="Renombrar tablero"
                            className="rounded p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          {boards.length > 1 ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRenamingBoardId(null);
                                setConfirmDeleteId(b.id);
                              }}
                              title="Eliminar tablero"
                              className="rounded p-1 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-2 border-t border-white/[0.08] pt-2">
                  {creatingBoard ? (
                    <form onSubmit={handleCreateBoard} className="space-y-1.5 px-1">
                      <input
                        autoFocus
                        type="text"
                        value={newBoardName}
                        onChange={(e) => setNewBoardName(e.target.value)}
                        placeholder="Nombre del nuevo tablero…"
                        className="w-full rounded-lg border border-white/15 bg-[#0b0e16] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCreatingBoard(false)}
                          className="rounded-md px-2 py-1 text-[11px] text-slate-400 hover:text-slate-200"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="rounded-md bg-violet-500 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-violet-400"
                        >
                          Crear
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => setCreatingBoard(true)}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-violet-300 transition hover:bg-violet-500/15"
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        Nuevo tablero en blanco
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          restoreDemoBoards();
                          closeBoardMenu();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restaurar ejemplos (conserva los tuyos)
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* Center: Hybrid View Mode Toggle + Default Relation Picker */}
      <div className="flex items-center gap-2">
        <div
          className="flex items-center rounded-xl border border-white/10 bg-[#0a0d14] p-1"
          role="tablist"
          aria-label="Modo de visualización"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "graph"}
            onClick={() => setViewMode("graph")}
            title="Vista Grafo orgánico (tecla 1)"
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:px-3",
              viewMode === "graph"
                ? "bg-violet-500 text-white shadow-md shadow-violet-500/25"
                : "text-slate-400 hover:text-slate-200"
            )}
          >
            <Network className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Grafo orgánico</span>
            <span className="sm:hidden">Grafo</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "canvas"}
            onClick={() => setViewMode("canvas")}
            title="Vista Lienzo tarjetas (tecla 2)"
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:px-3",
              viewMode === "canvas"
                ? "bg-violet-500 text-white shadow-md shadow-violet-500/25"
                : "text-slate-400 hover:text-slate-200"
            )}
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Lienzo tarjetas</span>
            <span className="sm:hidden">Lienzo</span>
          </button>
        </div>

        {/* Default relation type selector for new edges */}
        <div className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-[#141824] px-2 py-1 lg:flex">
          <span className="text-[10px] font-medium text-slate-500">Enlace:</span>
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: activeRel?.color ?? "#818cf8" }}
          />
          <select
            aria-label="Tipo de relación por defecto al conectar"
            value={activeRel?.id ?? defaultRelationTypeId}
            onChange={(e) => setDefaultRelationType(e.target.value)}
            className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none"
          >
            {board.relationTypes.map((rel) => (
              <option key={rel.id} value={rel.id} className="bg-[#141824] text-slate-100">
                {rel.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Right: Quick Capture, Search, Undo/Redo, Export/Import, Schema, Inspector Toggle */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onOpenQuickCapture("jump")}
          title="Buscar o saltar a una idea (Ctrl+K)"
          className="hidden h-8 items-center gap-2 rounded-lg border border-white/10 bg-[#141824] px-2.5 text-xs text-slate-400 transition hover:border-white/20 hover:text-slate-200 xl:flex"
        >
          <Search className="h-3.5 w-3.5" />
          <span>Ir a…</span>
          <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            Ctrl K
          </kbd>
        </button>

        <button
          type="button"
          onClick={() => onOpenQuickCapture("capture")}
          title="Captura rápida de idea (N)"
          className="flex h-8 items-center gap-1.5 rounded-lg bg-violet-500 px-2.5 text-xs font-semibold text-white shadow-md shadow-violet-500/25 transition hover:bg-violet-400"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Nueva idea</span>
        </button>

        <div className="mx-0.5 hidden h-5 w-px bg-white/10 sm:block" />

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            title="Deshacer (Ctrl+Z)"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            title="Rehacer (Ctrl+Y)"
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-30 sm:flex"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenDiagnosticsModal}
            title="Análisis y diagnóstico del grafo"
            className="relative flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
          >
            <Activity className="h-3.5 w-3.5" />
            {diagnosticsAlertCount > 0 ? (
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-amber-400" />
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => onOpenSchemaModal("tags")}
            title="Personalizar etiquetas y tipos de relación"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={sharing}
            onClick={() => void handleShareBoard()}
            title="Compartir tablero por enlace comprimido"
            className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-300 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Compartir</span>
          </button>
          <button
            type="button"
            onClick={onOpenExportModal}
            title="Exportar tablero (PNG, Obsidian .canvas, Mermaid, Markdown, JSON)"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Importar tablero (.json o Obsidian .canvas)"
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white md:flex"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.canvas,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        <button
          type="button"
          onClick={onToggleRight}
          title={rightOpen ? "Ocultar inspector" : "Mostrar inspector"}
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition",
            rightOpen
              ? "border-white/10 bg-white/[0.06] text-slate-200"
              : "border-transparent text-slate-400 hover:bg-white/[0.06] hover:text-slate-200"
          )}
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
