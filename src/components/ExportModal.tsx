"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileText,
  Image as ImageIcon,
  Layers,
  X,
} from "lucide-react";
import type { Board, ViewMode } from "@/types/graph";
import {
  exportBoardToMarkdown,
  exportBoardToMermaid,
  exportBoardToObsidianCanvas,
  renderBoardToPngDataUrl,
  slugifyBoardName,
  triggerDataUrlDownload,
  triggerTextDownload,
} from "@/lib/exporters";
import { liveGraphPositions } from "@/lib/live-graph-positions";
import { exportBoardAsJson } from "@/lib/storage";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";

type ExportTab = "png" | "obsidian" | "mermaid" | "markdown" | "json";

interface ExportModalProps {
  open: boolean;
  board: Board;
  currentViewMode: ViewMode;
  onClose: () => void;
}

const TABS: Array<{ id: ExportTab; label: string; icon: typeof FileJson }> = [
  { id: "png", label: "Imagen PNG", icon: ImageIcon },
  { id: "obsidian", label: "Obsidian .canvas", icon: Layers },
  { id: "mermaid", label: "Mermaid", icon: FileCode2 },
  { id: "markdown", label: "Markdown", icon: FileText },
  { id: "json", label: "JSON", icon: FileJson },
];

export function ExportModal({
  open,
  board,
  currentViewMode,
  onClose,
}: ExportModalProps) {
  const showToast = useWorkspaceStore((s) => s.showToast);

  const [tab, setTab] = useState<ExportTab>("png");
  const [pngViewOverride, setPngViewOverride] = useState<ViewMode | null>(null);
  const [pngBackground, setPngBackground] = useState<"dark" | "transparent">("dark");
  const [mermaidDir, setMermaidDir] = useState<"TD" | "LR">("TD");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const pngViewMode = pngViewOverride ?? currentViewMode;
  const slug = useMemo(() => slugifyBoardName(board.name), [board.name]);

  const obsidianJson = useMemo(() => {
    if (!open || tab !== "obsidian") return "";
    return JSON.stringify(exportBoardToObsidianCanvas(board), null, 2);
  }, [open, tab, board]);

  const mermaidCode = useMemo(() => {
    if (!open || tab !== "mermaid") return "";
    return exportBoardToMermaid(board, mermaidDir);
  }, [open, tab, board, mermaidDir]);

  const markdownDoc = useMemo(() => {
    if (!open || tab !== "markdown") return "";
    return exportBoardToMarkdown(board);
  }, [open, tab, board]);

  const pngDataUrl = useMemo(() => {
    if (!open || tab !== "png") return null;
    return renderBoardToPngDataUrl(board, {
      viewMode: pngViewMode,
      background: pngBackground,
      liveGraphPositions,
    });
  }, [open, tab, board, pngViewMode, pngBackground]);

  if (!open) return null;

  const copyToClipboard = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(`${label} copiado al portapapeles`);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      showToast("No se pudo copiar automáticamente");
    }
  };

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
          <div>
            <h2 className="text-sm font-semibold text-white">Exportar tablero</h2>
            <p className="text-[11px] text-slate-400">
              {board.name} · {board.nodes.length} ideas · {board.edges.length} relaciones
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

        {/* Format Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-white/[0.08] bg-[#0d1018] px-4 py-2">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
                  active
                    ? "bg-violet-500 text-white shadow-sm shadow-violet-500/25"
                    : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-200"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "png" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-400">Vista:</span>
                  <div className="flex rounded-lg border border-white/10 bg-[#090b10] p-0.5">
                    <button
                      type="button"
                      onClick={() => setPngViewOverride("graph")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-medium transition",
                        pngViewMode === "graph"
                          ? "bg-violet-500 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      )}
                    >
                      Grafo orgánico
                    </button>
                    <button
                      type="button"
                      onClick={() => setPngViewOverride("canvas")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-medium transition",
                        pngViewMode === "canvas"
                          ? "bg-violet-500 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      )}
                    >
                      Lienzo fichas
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-400">Fondo:</span>
                  <div className="flex rounded-lg border border-white/10 bg-[#090b10] p-0.5">
                    <button
                      type="button"
                      onClick={() => setPngBackground("dark")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-medium transition",
                        pngBackground === "dark"
                          ? "bg-white/15 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      )}
                    >
                      Oscuro
                    </button>
                    <button
                      type="button"
                      onClick={() => setPngBackground("transparent")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-medium transition",
                        pngBackground === "transparent"
                          ? "bg-white/15 text-white"
                          : "text-slate-400 hover:text-slate-200"
                      )}
                    >
                      Transparente
                    </button>
                  </div>
                </div>
              </div>

              {/* Preview Box */}
              <div
                className="flex max-h-72 items-center justify-center overflow-hidden rounded-xl border border-white/10 p-3"
                style={
                  pngBackground === "transparent"
                    ? {
                        backgroundImage:
                          "linear-gradient(45deg, #1a1f2e 25%, transparent 25%), linear-gradient(-45deg, #1a1f2e 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1a1f2e 75%), linear-gradient(-45deg, transparent 75%, #1a1f2e 75%)",
                        backgroundSize: "16px 16px",
                        backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                        backgroundColor: "#0e1119",
                      }
                    : { backgroundColor: "#090b10" }
                }
              >
                {pngDataUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={pngDataUrl}
                    alt={`Vista previa PNG de ${board.name}`}
                    className="max-h-64 w-auto rounded-lg object-contain shadow-lg"
                  />
                ) : (
                  <p className="py-12 text-xs text-slate-500">Generando vista previa…</p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-slate-400">
                  Captura completa en alta resolución (2x) sin recortes.
                </p>
                <button
                  type="button"
                  disabled={!pngDataUrl}
                  onClick={() => {
                    if (!pngDataUrl) return;
                    triggerDataUrlDownload(
                      pngDataUrl,
                      `${slug}-${pngViewMode}-${pngBackground}.png`
                    );
                    showToast("Imagen PNG descargada");
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar PNG
                </button>
              </div>
            </div>
          ) : null}

          {tab === "obsidian" ? (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-violet-500/20 bg-violet-500/[0.06] p-3 text-xs text-slate-300">
                <p className="font-semibold text-violet-200">
                  Compatible con Obsidian (JSON Canvas 1.0)
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Conserva posiciones del Lienzo, títulos, notas, etiquetas como{" "}
                  <code className="font-mono text-slate-200">#hashtags</code>, colores y flechas
                  etiquetadas. También podés importar archivos{" "}
                  <code className="font-mono text-slate-200">.canvas</code> desde el botón Importar.
                </p>
              </div>

              <pre className="max-h-60 overflow-auto rounded-xl border border-white/10 bg-[#090b10] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                {obsidianJson}
              </pre>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void copyToClipboard(obsidianJson, "obsidian", "JSON Canvas")}
                  className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                >
                  {copiedKey === "obsidian" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copiar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerTextDownload(obsidianJson, `${slug}.canvas`, "application/json");
                    showToast(`Exportado ${slug}.canvas`);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar .canvas
                </button>
              </div>
            </div>
          ) : null}

          {tab === "mermaid" ? (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-400">
                  Diagrama <code className="font-mono text-slate-200">flowchart</code> con estilos de
                  línea (<code className="font-mono">solid</code>,{" "}
                  <code className="font-mono">dashed</code>, <code className="font-mono">dotted</code>) y colores.
                </p>
                <div className="flex rounded-lg border border-white/10 bg-[#090b10] p-0.5">
                  <button
                    type="button"
                    onClick={() => setMermaidDir("TD")}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-[11px] font-medium transition",
                      mermaidDir === "TD"
                        ? "bg-violet-500 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    )}
                  >
                    Vertical (TD)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMermaidDir("LR")}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-[11px] font-medium transition",
                      mermaidDir === "LR"
                        ? "bg-violet-500 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    )}
                  >
                    Horizontal (LR)
                  </button>
                </div>
              </div>

              <pre className="max-h-64 overflow-auto rounded-xl border border-white/10 bg-[#090b10] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                {mermaidCode}
              </pre>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void copyToClipboard(mermaidCode, "mermaid", "Diagrama Mermaid")}
                  className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                >
                  {copiedKey === "mermaid" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copiar Mermaid
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerTextDownload(mermaidCode, `${slug}.mmd`, "text/plain;charset=utf-8");
                    showToast(`Exportado ${slug}.mmd`);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar .mmd
                </button>
              </div>
            </div>
          ) : null}

          {tab === "markdown" ? (
            <div className="space-y-3.5">
              <p className="text-xs text-slate-400">
                Documento estructurado con índice, estados, etiquetas, notas con{" "}
                <code className="font-mono text-violet-300">[[wiki-links]]</code> y tabla de
                relaciones.
              </p>

              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-[#090b10] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                {markdownDoc}
              </pre>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void copyToClipboard(markdownDoc, "markdown", "Markdown")}
                  className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                >
                  {copiedKey === "markdown" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copiar Markdown
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerTextDownload(markdownDoc, `${slug}.md`, "text/markdown;charset=utf-8");
                    showToast(`Exportado ${slug}.md`);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar .md
                </button>
              </div>
            </div>
          ) : null}

          {tab === "json" ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#0b0e15] p-4">
                <p className="text-xs font-semibold text-slate-100">
                  Respaldo completo de Brainstorm Connected (schemaVersion: 1)
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  Incluye todas las posiciones independientes de Grafo y Lienzo, pines, nodos
                  centrales, estados, notas, etiquetas personalizadas y tipos de relación para
                  volver a importar sin perder ningún detalle.
                </p>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    exportBoardAsJson(board);
                    showToast("Tablero exportado a JSON");
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar .brainstorm.json
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
