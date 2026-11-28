export type NodeId = string;
export type EdgeId = string;
export type AssetId = string;
export type Timestamp = string;
export type Position = readonly [longitude: number, latitude: number];

export interface RoadGeometry {
  readonly type: "LineString";
  readonly coordinates: readonly Position[];
}

export interface RoadNode {
  readonly id: NodeId;
  readonly position: Position;
}

export interface RoadEdge {
  readonly id: EdgeId;
  readonly assetId: AssetId;
  readonly source: NodeId;
  readonly target: NodeId;
  readonly geometry: RoadGeometry;
  readonly lengthMetres: number;
  readonly travelTimeSeconds?: number;
}

export interface EssentialService {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly accessNodeId: NodeId;
  readonly location: { readonly type: "Point"; readonly coordinates: Position };
}

export interface RoadSnapshot {
  readonly datasetVersion: string;
  readonly snapshotVersion: string;
  readonly synthetic: boolean;
  readonly nodes: readonly RoadNode[];
  readonly edges: readonly RoadEdge[];
  readonly services: readonly EssentialService[];
}

export type ExposureStatus = "OBSERVED_EXPOSURE" | "NO_MAPPED_OVERLAP" | "UNKNOWN";
export type InfrastructureStatus = "CLOSED" | ExposureStatus;

export interface EvidenceReference {
  readonly id: string;
  readonly observedAt: Timestamp | null;
  readonly availableAt?: Timestamp | null;
  readonly retrievedAt?: Timestamp | null;
  readonly limitations?: readonly string[];
  readonly synthetic?: boolean;
}

export interface InfrastructureUpdate {
  readonly edgeId: EdgeId;
  readonly revision: number;
  readonly updatedAt: Timestamp;
  readonly closed: boolean;
  readonly exposure: ExposureStatus;
  readonly evidence?: readonly EvidenceReference[];
  readonly synthetic: boolean;
}

export interface RoutingRequest {
  readonly origin: NodeId;
  readonly destination: NodeId;
  readonly metric?: "distance" | "travel_time";
  readonly excludeEdgeIds?: readonly EdgeId[];
}

export type RoutingResult =
  | { readonly status: "unreachable" }
  | {
      readonly status: "found";
      readonly nodeIds: readonly NodeId[];
      readonly edgeIds: readonly EdgeId[];
      readonly distanceMetres: number;
      readonly travelTimeSeconds: number | null;
      readonly geometry: RoadGeometry | null;
    };
