"use client";

import { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from "@xyflow/react";
import type { LineStyle } from "@/types/graph";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { cn } from "@/lib/cn";

export interface RelationEdgeData extends Record<string, unknown> {
  label: string;
  color: string;
  lineStyle: LineStyle;
  dimmed: boolean;
  impacted: boolean;
  hasNote: boolean;
  parallelOffset?: number;
}

export type RelationFlowEdge = Edge<RelationEdgeData, "relationEdge">;

function RelationEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  selected,
  data,
}: EdgeProps<RelationFlowEdge>) {
  const offset = data?.parallelOffset ?? 0;

  let edgePath: string;
  let labelX: number;
  let labelY: number;

  if (offset !== 0) {
    // Smooth quadratic offset curve so parallel edges between the same two cards never overlap
    const mx = (sourceX + targetX) / 2;
    const my = (sourceY + targetY) / 2;
    const dx = targetX - sourceX;
    const dy = targetY - sourceY;
    const len = Math.hypot(dx, dy) || 1;
    const cx = mx - (dy / len) * offset;
    const cy = my + (dx / len) * offset;
    edgePath = `M ${sourceX} ${sourceY} Q ${cx} ${cy} ${targetX} ${targetY}`;
    labelX = 0.25 * sourceX + 0.5 * cx + 0.25 * targetX;
    labelY = 0.25 * sourceY + 0.5 * cy + 0.25 * targetY;
  } else {
    [edgePath, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
    });
  }

  const color = data?.color ?? "#818cf8";
  const lineStyle = data?.lineStyle ?? "solid";
  const dimmed = data?.dimmed ?? false;
  const impacted = data?.impacted ?? false;

  const dashArray =
    lineStyle === "dashed"
      ? "7 5"
      : lineStyle === "dotted"
        ? "2.5 4.5"
        : undefined;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        className={cn(impacted ? "edge-impact-animated" : "")}
        style={{
          stroke: color,
          strokeWidth: selected ? 2.8 : impacted ? 2.4 : 1.7,
          strokeDasharray: impacted ? undefined : dashArray,
          opacity: dimmed ? 0.12 : selected || impacted ? 1 : 0.72,
          transition: "opacity 150ms ease, stroke-width 150ms ease",
        }}
      />
      <EdgeLabelRenderer>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            useWorkspaceStore.getState().selectEdge(id);
          }}
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: "all",
            borderColor: selected ? color : `${color}55`,
          }}
          title="Hacé clic para editar esta relación"
          className={cn(
            "nodrag nopan cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-tight backdrop-blur transition-all",
            dimmed ? "opacity-15" : "opacity-100",
            selected
              ? "scale-105 bg-[#171c2b] text-white shadow-lg"
              : "bg-[#0d1018]/92 text-slate-200 hover:scale-105 hover:bg-[#161b29]"
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: color }}
            />
            {data?.label ?? "Relacionado"}
            {data?.hasNote ? (
              <span className="text-[9px] text-slate-400" title="Tiene nota explicativa">
                •
              </span>
            ) : null}
          </span>
        </button>
      </EdgeLabelRenderer>
    </>
  );
}

export const RelationEdge = memo(RelationEdgeComponent);
