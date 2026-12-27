"use client";

import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { GitFork, Pin } from "lucide-react";
import type { NodeStatus, TagDefinition } from "@/types/graph";
import { cn } from "@/lib/cn";

export interface IdeaCardData extends Record<string, unknown> {
  title: string;
  notes: string;
  accentColor: string;
  tags: TagDefinition[];
  status?: NodeStatus;
  degree: number;
  pinned?: boolean;
  dimmed: boolean;
  impactDistance?: number;
  isSearchMatch: boolean;
}

export type IdeaCardFlowNode = Node<IdeaCardData, "ideaCard">;

const STATUS_META: Record<NodeStatus, { label: string; dot: string }> = {
  idea: { label: "Idea", dot: "bg-slate-400" },
  active: { label: "Activa", dot: "bg-emerald-400" },
  review: { label: "Revisar", dot: "bg-amber-400" },
  blocked: { label: "Conflicto", dot: "bg-rose-400" },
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
  "!h-3 !w-3 !border-2 !border-[#090b10] !bg-slate-400/80 opacity-35 transition-all group-hover:opacity-100 hover:!scale-125 hover:!bg-violet-400";

function IdeaCardNodeComponent({ data, selected }: NodeProps<IdeaCardFlowNode>) {
  const excerpt = cleanExcerpt(data.notes);
  const statusMeta = data.status ? STATUS_META[data.status] : null;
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

  return (
    <div
      className={cn(
        "group relative w-[248px] rounded-xl border bg-[#121622]/95 text-left shadow-xl transition-all duration-150",
        selected
          ? "border-violet-400/80 shadow-[0_0_0_1px_rgba(167,139,250,0.4),0_14px_34px_rgba(0,0,0,0.65)]"
          : "border-white/10 hover:border-white/25",
        data.isSearchMatch && !selected ? "ring-2 ring-amber-400/70" : "",
        impactRing,
        data.dimmed ? "opacity-20" : "opacity-100"
      )}
    >
      {/* Top color bar */}
      <div
        className="h-1.5 w-full rounded-t-[11px]"
        style={{ backgroundColor: data.accentColor }}
      />

      {/* Four directional loose handles so connections work cleanly from any side */}
      <Handle id="top" type="source" position={Position.Top} className={HANDLE_CLASS} />
      <Handle id="right" type="source" position={Position.Right} className={HANDLE_CLASS} />
      <Handle id="bottom" type="source" position={Position.Bottom} className={HANDLE_CLASS} />
      <Handle id="left" type="source" position={Position.Left} className={HANDLE_CLASS} />

      <div className="p-3.5">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-slate-100">
            {data.title}
          </h3>
          <div className="flex shrink-0 items-center gap-1">
            {data.impactDistance !== undefined ? (
              <span
                className={cn(
                  "rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold",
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
            {data.pinned ? (
              <span title="Fijada en grafo" className="text-slate-400">
                <Pin className="h-3 w-3" />
              </span>
            ) : null}
          </div>
        </div>

        {/* Excerpt */}
        {excerpt ? (
          <p className="mt-1.5 line-clamp-3 text-[11.5px] leading-relaxed text-slate-400">
            {excerpt}
          </p>
        ) : (
          <p className="mt-1.5 text-[11px] italic text-slate-600">Sin notas aún…</p>
        )}

        {/* Footer metadata */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-white/[0.06] pt-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {data.tags.slice(0, 2).map((tag) => (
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
            {data.tags.length > 2 ? (
              <span className="text-[10px] text-slate-500">+{data.tags.length - 2}</span>
            ) : null}
          </div>

          <div className="ml-auto flex items-center gap-2 text-[10.5px] text-slate-400">
            {statusMeta ? (
              <span className="inline-flex items-center gap-1" title={`Estado: ${statusMeta.label}`}>
                <span className={cn("h-1.5 w-1.5 rounded-full", statusMeta.dot)} />
              </span>
            ) : null}
            <span
              className="inline-flex items-center gap-0.5 font-mono text-[10px] text-slate-400"
              title={`${data.degree} conexiones`}
            >
              <GitFork className="h-3 w-3 text-slate-500" />
              {data.degree}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export const IdeaCardNode = memo(IdeaCardNodeComponent);
