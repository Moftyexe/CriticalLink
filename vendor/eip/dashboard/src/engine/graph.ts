import type { EdgeId, NodeId, Position, RoadEdge, RoadNode, RoadSnapshot } from "./types.ts";

function requireValid(condition: unknown, message: string): asserts condition {
  if (!condition) throw new TypeError(message);
}

function nonEmpty(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function position(value: Position): boolean {
  return Array.isArray(value) && value.length === 2 &&
    Number.isFinite(value[0]) && Math.abs(value[0]) <= 180 &&
    Number.isFinite(value[1]) && Math.abs(value[1]) <= 90;
}

function samePosition(a: Position, b: Position): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

export class RoadGraph {
  readonly #nodes = new Map<NodeId, RoadNode>();
  readonly #edges = new Map<EdgeId, RoadEdge>();
  readonly #outgoing = new Map<NodeId, readonly RoadEdge[]>();
  readonly snapshot: RoadSnapshot;

  constructor(input: unknown) {
    const data = input as RoadSnapshot;
    requireValid(data && nonEmpty(data.datasetVersion) && nonEmpty(data.snapshotVersion) &&
      typeof data.synthetic === "boolean" && Array.isArray(data.nodes) &&
      Array.isArray(data.edges) && Array.isArray(data.services), "Invalid road snapshot");

    const nodes = (data.nodes as RoadSnapshot["nodes"]).map(node => {
      requireValid(node && nonEmpty(node.id) && position(node.position), "Invalid road node");
      requireValid(!this.#nodes.has(node.id), `Duplicate node ID: ${node.id}`);
      const copy = Object.freeze({ id: node.id, position: Object.freeze([...node.position] as Position) });
      this.#nodes.set(copy.id, copy);
      return copy;
    });

    const adjacency = new Map<NodeId, RoadEdge[]>();
    const edges = (data.edges as RoadSnapshot["edges"]).map(edge => {
      requireValid(edge && nonEmpty(edge.id) && nonEmpty(edge.assetId), "Invalid road edge identifiers");
      requireValid(!this.#edges.has(edge.id), `Duplicate edge ID: ${edge.id}`);
      const source = this.node(edge.source);
      const target = this.node(edge.target);
      requireValid(source && target, `Missing endpoint for edge: ${edge.id}`);
      requireValid(Number.isFinite(edge.lengthMetres) && edge.lengthMetres > 0,
        `Invalid length for edge: ${edge.id}`);
      requireValid(edge.travelTimeSeconds === undefined ||
        (Number.isFinite(edge.travelTimeSeconds) && edge.travelTimeSeconds > 0),
        `Invalid travel time for edge: ${edge.id}`);
      const road = edge.geometry;
      requireValid(road?.type === "LineString" && Array.isArray(road.coordinates) &&
        road.coordinates.length >= 2 && road.coordinates.every(position) &&
        samePosition(road.coordinates[0], source.position) &&
        samePosition(road.coordinates[road.coordinates.length - 1], target.position),
        `Invalid directed geometry for edge: ${edge.id}`);
      const copy = Object.freeze({
        ...edge,
        geometry: Object.freeze({
          type: "LineString" as const,
          coordinates: Object.freeze(road.coordinates.map(p => Object.freeze([p[0], p[1]] as const))),
        }),
      });
      this.#edges.set(copy.id, copy);
      const outgoing = adjacency.get(copy.source) ?? [];
      outgoing.push(copy);
      adjacency.set(copy.source, outgoing);
      return copy;
    });

    for (const [id, outgoing] of adjacency) {
      outgoing.sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id));
      this.#outgoing.set(id, Object.freeze(outgoing));
    }

    const serviceIds = new Set<string>();
    const services = (data.services as RoadSnapshot["services"]).map(service => {
      requireValid(service && nonEmpty(service.id) && nonEmpty(service.name) &&
        nonEmpty(service.kind) && this.node(service.accessNodeId) &&
        service.location?.type === "Point" && position(service.location.coordinates),
        "Invalid essential service");
      requireValid(!serviceIds.has(service.id), `Duplicate service ID: ${service.id}`);
      serviceIds.add(service.id);
      return Object.freeze({
        ...service,
        location: Object.freeze({
          type: "Point" as const,
          coordinates: Object.freeze([...service.location.coordinates] as Position),
        }),
      });
    });
    this.snapshot = Object.freeze({
      datasetVersion: data.datasetVersion,
      snapshotVersion: data.snapshotVersion,
      synthetic: data.synthetic,
      nodes: Object.freeze(nodes),
      edges: Object.freeze(edges),
      services: Object.freeze(services),
    });
  }

  static fromJSON(json: string): RoadGraph {
    return new RoadGraph(JSON.parse(json));
  }

  node(id: NodeId): RoadNode | undefined { return this.#nodes.get(id); }
  edge(id: EdgeId): RoadEdge | undefined { return this.#edges.get(id); }
  outgoing(id: NodeId): readonly RoadEdge[] { return this.#outgoing.get(id) ?? []; }
}
