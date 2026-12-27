"use client";

import { useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  FolderPlus,
  LayoutDashboard,
  Network,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import type { Board } from "@/types/graph";
import { exportBoardAsJson, parseImportedBoardJson } from "@/lib/storage";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";

interface TopBarProps {
  board: Board;
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenQuickCapture: (tab: "capture" | "jump") => void;
  onOpenSchemaModal: () => void;
}

export function TopBar({
  board,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
  onOpenQuickCapture,
  onOpenSchemaModal,
}: TopBarProps) {
  const boards = useWorkspaceStore((s) => s.boards);
  const viewMode = useWorkspaceStore((s) => s.viewMode);
  const defaultRelationTypeId = useWorkspaceStore((s) => s.defaultRelationTypeId);
  const canUndo = useWorkspaceStore((s) => s.past.length > 0);
  const canRedo = useWorkspaceStore((s) => s.future.length > 0);

  const selectBoard = useWorkspaceStore((s) => s.selectBoard);
  const createBoard = useWorkspaceStore((s) => s.createBoard);
  const deleteBoard = useWorkspaceStore((s) => s.deleteBoard);
  const importBoard = useWorkspaceStore((s) => s.importBoard);
  const resetDemoBoards = useWorkspaceStore((s) => s.resetDemoBoards);
  const setViewMode = useWorkspaceStore((s) => s.setViewMode);
  const setDefaultRelationType = useWorkspaceStore((s) => s.setDefaultRelationType);
  const undo = useWorkspaceStore((s) => s.undo);
  const redo = useWorkspaceStore((s) => s.redo);
  const showToast = useWorkspaceStore((s) => s.showToast);

  const [boardMenuOpen, setBoardMenuOpen] = useState(false);
  const [creatingBoard, setCreatingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeRel =
    board.relationTypes.find((r) => r.id === defaultRelationTypeId) ?? board.relationTypes[0];

  const handleCreateBoard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBoardName.trim()) return;
    createBoard(newBoardName.trim());
    setNewBoardName("");
    setCreatingBoard(false);
    setBoardMenuOpen(false);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseImportedBoardJson(text);
    if (parsed) {
      importBoard(parsed);
    } else {
      showToast("Archivo JSON no válido para Brainstorm Connected");
    }
    e.target.value = "";
  };

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0e1119]/95 px-3 backdrop-blur">
      {/* Left: Brand + Sidebar toggle + Board Switcher */}
      <div className="flex min-w-0 items-center gap-2">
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
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 shadow-md shadow-violet-500/25">
            <Sparkles className="h-3.5 w-3.5 text-white" />
          </div>
          <span className="hidden text-xs font-bold tracking-tight text-slate-200 xl:inline">
            Brainstorm<span className="text-violet-400">Connected</span>
          </span>
        </div>

        <div className="h-5 w-px bg-white/10" />

        {/* Board Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setBoardMenuOpen((v) => !v)}
            className="flex max-w-[210px] items-center gap-2 rounded-lg border border-white/10 bg-[#151926] px-2.5 py-1.5 text-left text-xs font-medium text-slate-100 transition hover:border-white/20 hover:bg-[#1a1f2f] sm:max-w-[260px]"
          >
            <span className="truncate">{board.name}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          </button>

          {boardMenuOpen ? (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => {
                  setBoardMenuOpen(false);
                  setCreatingBoard(false);
                }}
              />
              <div className="absolute left-0 top-10 z-50 w-72 rounded-xl border border-white/12 bg-[#131724] p-2 shadow-2xl">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Tableros ({boards.length})
                </div>
                <div className="mt-1 max-h-56 space-y-0.5 overflow-y-auto">
                  {boards.map((b) => (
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
                          setBoardMenuOpen(false);
                        }}
                        className="flex min-w-0 flex-1 flex-col text-left"
                      >
                        <span className="truncate font-medium">{b.name}</span>
                        <span className="text-[10px] text-slate-500">
                          {b.nodes.length} ideas · {b.edges.length} conexiones
                        </span>
                      </button>
                      {boards.length > 1 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteBoard(b.id);
                          }}
                          title="Eliminar tablero"
                          className="ml-1 rounded p-1 text-slate-500 opacity-0 transition hover:bg-rose-500/20 hover:text-rose-300 group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  ))}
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
                          resetDemoBoards();
                          setBoardMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restaurar ejemplos iniciales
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
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              viewMode === "graph"
                ? "bg-violet-500 text-white shadow-md shadow-violet-500/25"
                : "text-slate-400 hover:text-slate-200"
            )}
          >
            <Network className="h-3.5 w-3.5" />
            <span>Grafo orgánico</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "canvas"}
            onClick={() => setViewMode("canvas")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              viewMode === "canvas"
                ? "bg-violet-500 text-white shadow-md shadow-violet-500/25"
                : "text-slate-400 hover:text-slate-200"
            )}
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span>Lienzo tarjetas</span>
          </button>
        </div>

        {/* Default relation type selector for new edges */}
        <div className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-[#141824] px-2 py-1 md:flex">
          <span className="text-[10px] font-medium text-slate-500">Enlace:</span>
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: activeRel?.color ?? "#818cf8" }}
          />
          <select
            aria-label="Tipo de relación por defecto al conectar"
            value={defaultRelationTypeId}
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
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onOpenQuickCapture("jump")}
          title="Buscar o saltar a una idea (Ctrl+K)"
          className="hidden h-8 items-center gap-2 rounded-lg border border-white/10 bg-[#141824] px-2.5 text-xs text-slate-400 transition hover:border-white/20 hover:text-slate-200 lg:flex"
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
          <span className="hidden sm:inline">Nueva idea</span>
        </button>

        <div className="mx-0.5 hidden h-5 w-px bg-white/10 sm:block" />

        <div className="hidden items-center gap-0.5 sm:flex">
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
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenSchemaModal}
            title="Personalizar etiquetas y tipos de relación"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              exportBoardAsJson(board);
              showToast("Tablero exportado a JSON");
            }}
            title="Exportar tablero (.json)"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Importar tablero (.json)"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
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
