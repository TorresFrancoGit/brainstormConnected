"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import { computeImpactAnalysis, filterBoard } from "@/lib/graph-utils";
import { selectActiveBoard, useWorkspaceStore } from "@/store/useWorkspaceStore";
import { TopBar } from "./TopBar";
import { LeftSidebar } from "./LeftSidebar";
import { RightInspector } from "./RightInspector";
import { QuickCaptureModal } from "./QuickCaptureModal";
import { ManageSchemaModal, type SchemaModalTab } from "./ManageSchemaModal";

const OrganicGraphView = dynamic(
  () => import("./OrganicGraphView").then((m) => m.OrganicGraphView),
  {
    ssr: false,
    loading: () => <ViewportSkeleton label="Iniciando motor de grafo…" />,
  }
);

const StructuredCanvasView = dynamic(
  () => import("./StructuredCanvasView").then((m) => m.StructuredCanvasView),
  {
    ssr: false,
    loading: () => <ViewportSkeleton label="Cargando lienzo conceptual…" />,
  }
);

function ViewportSkeleton({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#090b10] text-xs text-slate-400">
      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#11141d] px-4 py-2.5">
        <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
        <span>{label}</span>
      </div>
    </div>
  );
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function WorkspaceShell() {
  const board = useWorkspaceStore(selectActiveBoard);
  const viewMode = useWorkspaceStore((s) => s.viewMode);
  const filters = useWorkspaceStore((s) => s.filters);
  const selectedNodeId = useWorkspaceStore((s) => s.selectedNodeId);
  const selectedEdgeId = useWorkspaceStore((s) => s.selectedEdgeId);
  const toast = useWorkspaceStore((s) => s.toast);
  const titleFocusCounter = useWorkspaceStore((s) => s.titleFocusCounter);

  const hydrate = useWorkspaceStore((s) => s.hydrate);
  const setViewMode = useWorkspaceStore((s) => s.setViewMode);
  const setConnectMode = useWorkspaceStore((s) => s.setConnectMode);
  const clearSelection = useWorkspaceStore((s) => s.clearSelection);
  const deleteNode = useWorkspaceStore((s) => s.deleteNode);
  const deleteEdge = useWorkspaceStore((s) => s.deleteEdge);
  const toggleFeaturedNode = useWorkspaceStore((s) => s.toggleFeaturedNode);
  const undo = useWorkspaceStore((s) => s.undo);
  const redo = useWorkspaceStore((s) => s.redo);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [quickModal, setQuickModal] = useState<{ open: boolean; tab: "capture" | "jump" }>({
    open: false,
    tab: "capture",
  });
  const [schemaModal, setSchemaModal] = useState<{ open: boolean; tab: SchemaModalTab }>({
    open: false,
    tab: "tags",
  });

  // Hydrate persisted workspace once on mount & adapt sidebar state to narrow screens
  useEffect(() => {
    void hydrate();
    if (window.innerWidth < 1120) {
      setLeftOpen(false);
    }
    if (window.innerWidth < 860) {
      setRightOpen(false);
    }
  }, [hydrate]);

  // Auto-open right inspector when a new node is created by double-click
  useEffect(() => {
    if (titleFocusCounter > 0) {
      setRightOpen(true);
    }
  }, [titleFocusCounter]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickModal({ open: true, tab: "jump" });
        return;
      }

      if (mod && e.key.toLowerCase() === "z") {
        if (isEditableElement(e.target)) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if (mod && e.key.toLowerCase() === "y") {
        if (isEditableElement(e.target)) return;
        e.preventDefault();
        redo();
        return;
      }

      if (e.key === "Escape") {
        if (quickModal.open) {
          setQuickModal((prev) => ({ ...prev, open: false }));
          return;
        }
        if (schemaModal.open) {
          setSchemaModal((prev) => ({ ...prev, open: false }));
          return;
        }
        setConnectMode(false);
        clearSelection();
        return;
      }

      if (isEditableElement(e.target)) return;

      if (e.key.toLowerCase() === "n" && !mod && !e.altKey) {
        e.preventDefault();
        setQuickModal({ open: true, tab: "capture" });
        return;
      }

      if (e.key === "1" && !mod && !e.altKey) {
        setViewMode("graph");
        return;
      }

      if (e.key === "2" && !mod && !e.altKey) {
        setViewMode("canvas");
        return;
      }

      if (e.key.toLowerCase() === "s" && !mod && !e.altKey && selectedNodeId) {
        e.preventDefault();
        toggleFeaturedNode(selectedNodeId);
        return;
      }

      if (e.key === "Delete") {
        if (selectedNodeId) {
          deleteNode(selectedNodeId);
        } else if (selectedEdgeId) {
          deleteEdge(selectedEdgeId);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    clearSelection,
    deleteEdge,
    deleteNode,
    quickModal.open,
    redo,
    schemaModal.open,
    selectedEdgeId,
    selectedNodeId,
    setConnectMode,
    setViewMode,
    toggleFeaturedNode,
    undo,
  ]);

  // Derived filtered view + Impact chain
  const filtered = useMemo(() => filterBoard(board, filters), [board, filters]);

  const relationMap = useMemo(
    () => new Map(board.relationTypes.map((r) => [r.id, r])),
    [board.relationTypes]
  );

  const impact = useMemo(() => {
    if (!filters.focusMode || !selectedNodeId) return null;
    if (!filtered.visibleNodeIds.has(selectedNodeId)) return null;
    return computeImpactAnalysis(
      selectedNodeId,
      filtered.edges,
      relationMap,
      filters.focusDepth,
      filters.impactDirection
    );
  }, [
    filters.focusMode,
    filters.focusDepth,
    filters.impactDirection,
    selectedNodeId,
    filtered.visibleNodeIds,
    filtered.edges,
    relationMap,
  ]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090b10] text-slate-100">
      <TopBar
        board={board}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onToggleLeft={() => setLeftOpen((v) => !v)}
        onToggleRight={() => setRightOpen((v) => !v)}
        onOpenQuickCapture={(tab) => setQuickModal({ open: true, tab })}
        onOpenSchemaModal={(tab = "tags") => setSchemaModal({ open: true, tab })}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {leftOpen ? (
          <LeftSidebar
            board={board}
            visibleNodeCount={filtered.nodes.length}
            visibleEdgeCount={filtered.edges.length}
            impact={impact}
            onOpenSchemaModal={(tab) => setSchemaModal({ open: true, tab })}
          />
        ) : null}

        <main className="relative min-w-0 flex-1 overflow-hidden">
          {viewMode === "graph" ? (
            <OrganicGraphView
              board={board}
              visibleNodes={filtered.nodes}
              visibleEdges={filtered.edges}
              matchingSearchIds={filtered.matchingSearchIds}
              impact={impact}
            />
          ) : (
            <StructuredCanvasView
              board={board}
              visibleNodes={filtered.nodes}
              visibleEdges={filtered.edges}
              matchingSearchIds={filtered.matchingSearchIds}
              impact={impact}
            />
          )}

          {/* Subtle toast feedback */}
          {toast ? (
            <div className="pointer-events-none absolute top-4 left-1/2 z-40 -translate-x-1/2 rounded-full border border-violet-400/30 bg-[#141827]/95 px-4 py-1.5 text-xs font-medium text-violet-100 shadow-2xl backdrop-blur">
              {toast}
            </div>
          ) : null}
        </main>

        {rightOpen ? (
          <RightInspector
            board={board}
            impact={impact}
            onOpenSchemaModal={(tab) => setSchemaModal({ open: true, tab })}
          />
        ) : null}
      </div>

      <QuickCaptureModal
        open={quickModal.open}
        initialTab={quickModal.tab}
        board={board}
        visibleNodeIds={filtered.visibleNodeIds}
        onClose={() => setQuickModal((prev) => ({ ...prev, open: false }))}
      />

      <ManageSchemaModal
        open={schemaModal.open}
        initialTab={schemaModal.tab}
        board={board}
        onClose={() => setSchemaModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
