export type ViewMode = "graph" | "canvas";

export type NodeStatus = "idea" | "active" | "review" | "blocked";

export type LineStyle = "solid" | "dashed" | "dotted";

export type ImpactDirection = "both" | "outgoing" | "incoming";

export interface Point {
  x: number;
  y: number;
}

export interface TagDefinition {
  id: string;
  name: string;
  color: string;
}

export interface RelationType {
  id: string;
  label: string;
  color: string;
  lineStyle: LineStyle;
  directed: boolean;
  description?: string;
}

export interface IdeaNode {
  id: string;
  title: string;
  notes: string;
  tagIds: string[];
  status?: NodeStatus;
  color?: string;
  featured?: boolean;
  canvasPos: Point;
  graphPos?: Point;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IdeaEdge {
  id: string;
  source: string;
  target: string;
  relationTypeId: string;
  label?: string;
  note?: string;
  directed?: boolean;
  createdAt: string;
}

export interface Board {
  id: string;
  name: string;
  description: string;
  nodes: IdeaNode[];
  edges: IdeaEdge[];
  tags: TagDefinition[];
  relationTypes: RelationType[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceDocument {
  schemaVersion: 1;
  activeBoardId: string;
  boards: Board[];
}

export interface PhysicsSettings {
  paused: boolean;
  chargeStrength: number;
  linkDistance: number;
  centerStrength: number;
  centralityStrength: number;
  collisionPadding: number;
  showLabels: "auto" | "always" | "hover";
  showEdgeLabels: "auto" | "always" | "hover";
}

export interface FilterState {
  search: string;
  tagIds: string[];
  relationTypeIds: string[];
  onlyOrphans: boolean;
  onlyPinned: boolean;
  onlyFeatured: boolean;
  focusMode: boolean;
  focusDepth: 1 | 2 | 3;
  impactDirection: ImpactDirection;
}

export interface ImpactAnalysis {
  originId: string;
  distances: Map<string, number>;
  edgeIds: Set<string>;
}
