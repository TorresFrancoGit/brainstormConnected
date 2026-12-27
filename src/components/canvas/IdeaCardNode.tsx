"use client";

import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { ArrowDownLeft, ArrowUpRight, Compass, Link2, Pin, Star } from "lucide-react";
import type { NodeStatus, TagDefinition } from "@/types/graph";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";

export interface IdeaCardData extends Record<string, unknown> {
  title: string;
  notes: string;
  accentColor: string;
  tags: TagDefinition[];
  status?: NodeStatus;
  featured?: boolean;
  inDegree: number;
  outDegree: number;
  wikiLinkCount: number;
  pinned?: boolean;
  compact: boolean;
  dimmed: boolean;
  impactDistance?: number;
  isSearchMatch: boolean;
}

export type IdeaCardFlowNode = Node<IdeaCardData, "ideaCard">;

const STATUS_META: Record<
  NodeStatus,
  { label: string; dot: string; badgeClass: string }
> = {
  idea: {
    label: "Idea",
    dot: "bg-slate-400",
    badgeClass: "bg-slate-500/12 text-slate-300 border-slate-500/20",
  },
  active: {
    label: "Activa",
    dot: "bg-emerald-400",
    badgeClass: "bg-emerald-500/12 text-emerald-300 border-emerald-500/25",
  },
  review: {
    label: "Revisar",
    dot: "bg-amber-400",
    badgeClass: "bg-amber-500/12 text-amber-300 border-amber-500/25",
  },
  blocked: {
    label: "Conflicto",
    dot: "bg-rose-400",
    badgeClass: "bg-rose-500/12 text-rose-300 border-rose-500/25",
  },
};

function cleanExcerpt(notes: string): string {
  return notes
    .replace(/\[\[([^\[\]]+)\]\]/g, "$1")
    .replace(/^\s*[-*>#]+\s+/gm, "")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const HANDLE_CLASS =
  "!h-3 !w-3 !border-2 !border-[#090b10] !bg-slate-400/80 opacity-35 transition-opacity group-hover:opacity-100 hover:!bg-violet-400";

function IdeaCardNodeComponent({ id, data, selected }: NodeProps<IdeaCardFlowNode>) {
  const excerpt = data.compact ? "" : cleanExcerpt(data.notes);
  const statusMeta = data.status ? STATUS_META[data.status] : null;
  const isFeatured = Boolean(data.featured);

  const impactRing =
    data.impactDistance === 0
      ? "ring-2 ring-violet-400 shadow-[0_0_24px_rgba(139,92,246,0.4)]"
      : data.impactDistance === 1
        ? "ring-2 ring-amber-400/80 shadow-[0_0_18px_rgba(251,191,36,0.22)]"
        : data.impactDistance === 2
          ? "ring-1 ring-sky-400/75"
          : data.impactDistance === 3
            ? "ring-1 ring-violet-400/50"
            : "";

  const handleToggleFeatured = (e: React.MouseEvent) => {
    e.stopPropagation();
    useWorkspaceStore.getState().toggleFeaturedNode(id);
  };

  const handleToggleFocus = (e: React.MouseEvent) => {
    e.stopPropagation();
    const store = useWorkspaceStore.getState();
    const alreadyFocused = store.filters.focusMode && store.selectedNodeId === id;
    store.selectNode(id);
    store.updateFilters({ focusMode: !alreadyFocused });
  };

  const handleTogglePin = (e: React.MouseEvent) => {
    e.stopPropagation();
    useWorkspaceStore.getState().togglePinNode(id);
  };

  return (
    <div
      className={cn(
        "group relative rounded-xl border text-left shadow-xl transition-[border-color,opacity] duration-150",
        data.compact ? "w-[228px]" : "w-[268px]",
        isFeatured
          ? "bg-gradient-to-b from-[#1a172c]/98 to-[#121622]/96"
          : "bg-[#121622]/95",
        selected
          ? "border-violet-400/85 shadow-[0_0_0_1px_rgba(167,139,250,0.45),0_14px_34px_rgba(0,0,0,0.65)]"
          : isFeatured
            ? "border-amber-400/45 shadow-[0_0_22px_rgba(245,158,11,0.14)] hover:border-amber-400/75"
            : "border-white/10 hover:border-white/25",
        data.isSearchMatch && !selected ? "ring-2 ring-amber-400/70" : "",
        impactRing,
        data.dimmed ? "opacity-20" : "opacity-100"
      )}
    >
      {/* Top accent bar */}
      <div
        className="h-1.5 w-full rounded-t-[11px]"
        style={
          isFeatured
            ? {
                background: `linear-gradient(90deg, #f59e0b 0%, ${data.accentColor} 65%, #a78bfa 100%)`,
              }
            : { backgroundColor: data.accentColor }
        }
      />

      {/* Four directional loose handles so connections route from the nearest side */}
      <Handle id="top" type="source" position={Position.Top} className={HANDLE_CLASS} />
      <Handle id="right" type="source" position={Position.Right} className={HANDLE_CLASS} />
      <Handle id="bottom" type="source" position={Position.Bottom} className={HANDLE_CLASS} />
      <Handle id="left" type="source" position={Position.Left} className={HANDLE_CLASS} />

      {/* Floating quick actions on hover/selected */}
      <div
        className={cn(
          "nodrag nopan absolute -top-3 right-2.5 z-10 flex items-center gap-0.5 rounded-lg border border-white/12 bg-[#0d1018]/95 p-0.5 shadow-lg transition-opacity",
          selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        )}
      >
        <button
          type="button"
          onClick={handleToggleFeatured}
          title={isFeatured ? "Quitar de ideas centrales" : "Destacar como idea central"}
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded transition",
            isFeatured
              ? "bg-amber-500/20 text-amber-300"
              : "text-slate-400 hover:bg-white/10 hover:text-amber-300"
          )}
        >
          <Star className={cn("h-3 w-3", isFeatured ? "fill-amber-400" : "")} />
        </button>
        <button
          type="button"
          onClick={handleToggleFocus}
          title="Modo Foco / Impacto desde esta ficha"
          className="flex h-5 w-5 items-center justify-center rounded text-slate-400 transition hover:bg-violet-500/20 hover:text-violet-300"
        >
          <Compass className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={handleTogglePin}
          title={data.pinned ? "Liberar en grafo" : "Fijar en grafo"}
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded transition",
            data.pinned
              ? "bg-amber-500/20 text-amber-300"
              : "text-slate-400 hover:bg-white/10 hover:text-white"
          )}
        >
          <Pin className="h-3 w-3" />
        </button>
      </div>

      <div className={data.compact ? "p-2.5" : "p-3.5"}>
        {/* Top meta row: Central badge + Status badge + Impact hop */}
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          {isFeatured ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-200">
              <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
              Central
            </span>
          ) : null}

          {statusMeta ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9.5px] font-medium",
                statusMeta.badgeClass
              )}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", statusMeta.dot)} />
              {statusMeta.label}
            </span>
          ) : null}

          {data.impactDistance !== undefined ? (
            <span
              className={cn(
                "ml-auto rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-semibold",
                data.impactDistance === 0
                  ? "bg-violet-500/25 text-violet-200"
                  : data.impactDistance === 1
                    ? "bg-amber-500/20 text-amber-300"
                    : "bg-sky-500/20 text-sky-300"
              )}
            >
              {data.impactDistance === 0 ? "Foco" : `+${data.impactDistance}`}
            </span>
          ) : null}
        </div>

        {/* Title */}
        <h3
          className={cn(
            "line-clamp-2 font-semibold leading-snug",
            data.compact ? "text-[13px]" : "text-[14px]",
            isFeatured ? "text-amber-50" : "text-slate-100"
          )}
        >
          {data.title}
        </h3>

        {/* Excerpt (hidden in compact mode) */}
        {!data.compact ? (
          excerpt ? (
            <p className="mt-1.5 line-clamp-3 text-[11.5px] leading-relaxed text-slate-400">
              {excerpt}
            </p>
          ) : (
            <p className="mt-1.5 text-[11px] italic text-slate-600">Sin notas aún…</p>
          )
        ) : null}

        {/* Footer metadata: Tags + Incoming/Outgoing counts */}
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-1.5 border-t border-white/[0.06]",
            data.compact ? "mt-2 pt-2" : "mt-3 pt-2.5"
          )}
        >
          <div className="flex flex-wrap items-center gap-1">
            {data.tags.slice(0, data.compact ? 1 : 2).map((tag) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: `${tag.color}1f`,
                  color: tag.color,
                  border: `1px solid ${tag.color}38`,
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: tag.color }}
                />
                {tag.name}
              </span>
            ))}
            {data.tags.length > (data.compact ? 1 : 2) ? (
              <span className="text-[10px] text-slate-500">
                +{data.tags.length - (data.compact ? 1 : 2)}
              </span>
            ) : null}
          </div>

          <div className="ml-auto flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
            {data.wikiLinkCount > 0 && !data.compact ? (
              <span
                className="inline-flex items-center gap-0.5 rounded bg-violet-500/12 px-1 py-0.5 text-[9.5px] text-violet-300"
                title={`${data.wikiLinkCount} menciones [[…]] en notas`}
              >
                <Link2 className="h-2.5 w-2.5" />
                {data.wikiLinkCount}
              </span>
            ) : null}
            <span
              className="inline-flex items-center gap-1 rounded bg-white/[0.04] px-1.5 py-0.5"
              title={`${data.inDegree} entrantes · ${data.outDegree} salientes`}
            >
              <span className="inline-flex items-center gap-0.5 text-cyan-300/90">
                <ArrowDownLeft className="h-2.5 w-2.5" />
                {data.inDegree}
              </span>
              <span className="text-white/15">·</span>
              <span className="inline-flex items-center gap-0.5 text-amber-300/90">
                {data.outDegree}
                <ArrowUpRight className="h-2.5 w-2.5" />
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export const IdeaCardNode = memo(IdeaCardNodeComponent);
