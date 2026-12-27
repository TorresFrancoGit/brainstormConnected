import type { Point } from "@/types/graph";

/**
 * High-frequency live coordinate mirror for the active Organic Graph simulation.
 * Avoids React re-renders during 60fps D3 ticks while keeping "Sync to Canvas"
 * and view switches 100% up to date even before physics cools down.
 */
export const liveGraphPositions = new Map<string, Point>();
