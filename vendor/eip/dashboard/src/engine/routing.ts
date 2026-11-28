import type { RoadGraph } from "./graph.ts";
import type { NodeId, Position, RoadEdge, RoutingRequest, RoutingResult } from "./types.ts";

interface QueueEntry {
  node: NodeId;
  cost: number;
}

function precedes(a: QueueEntry, b: QueueEntry): boolean {
  return a.cost < b.cost || (a.cost === b.cost && a.node < b.node);
}

class MinHeap {
  private readonly entries: QueueEntry[] = [];

  push(entry: QueueEntry): void {
    let index = this.entries.length;
    this.entries.push(entry);
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (!precedes(entry, this.entries[parent])) break;
      this.entries[index] = this.entries[parent];
      index = parent;
    }
    this.entries[index] = entry;
  }

  pop(): QueueEntry | undefined {
    const first = this.entries[0];
    const last = this.entries.pop();
    if (!last || this.entries.length === 0) return first;

    let index = 0;
    while (2 * index + 1 < this.entries.length) {
      let child = 2 * index + 1;
      if (child + 1 < this.entries.length && precedes(this.entries[child + 1], this.entries[child])) {
        child++;
      }
      if (!precedes(this.entries[child], last)) break;
      this.entries[index] = this.entries[child];
      index = child;
    }
    this.entries[index] = last;
    return first;
  }
}

function buildRoute(origin: NodeId, destination: NodeId, previous: Map<NodeId, RoadEdge>): RoutingResult {
  const edges: RoadEdge[] = [];
  for (let edge = previous.get(destination); edge; edge = previous.get(edge.source)) {
    edges.push(edge);
  }
  edges.reverse();

  let distanceMetres = 0;
  let travelTimeSeconds: number | null = 0;
  const coordinates: Position[] = [];
  for (const edge of edges) {
    distanceMetres += edge.lengthMetres;
    travelTimeSeconds = travelTimeSeconds === null || edge.travelTimeSeconds === undefined
      ? null : travelTimeSeconds + edge.travelTimeSeconds;
    const positions = edge.geometry.coordinates;
    for (let i = coordinates.length === 0 ? 0 : 1; i < positions.length; i++) {
      coordinates.push(positions[i]);
    }
  }
  if (!Number.isFinite(distanceMetres) || (travelTimeSeconds !== null && !Number.isFinite(travelTimeSeconds))) {
    throw new RangeError("Route totals exceed numeric range");
  }
  return {
    status: "found",
    nodeIds: [origin, ...edges.map(edge => edge.target)],
    edgeIds: edges.map(edge => edge.id),
    distanceMetres,
    travelTimeSeconds,
    geometry: coordinates.length ? { type: "LineString", coordinates } : null,
  };
}

export function findRoute(graph: RoadGraph, request: RoutingRequest): RoutingResult {
  const { origin, destination, metric = "distance", excludeEdgeIds = [] } = request;
  if (!graph.node(origin) || !graph.node(destination)) throw new TypeError("Unknown routing endpoint");
  if (metric !== "distance" && metric !== "travel_time") throw new TypeError("Invalid routing metric");
  const excluded = new Set(excludeEdgeIds);
  for (const id of excluded) {
    if (!graph.edge(id)) throw new TypeError(`Unknown excluded edge: ${id}`);
  }

  const best = new Map<NodeId, number>([[origin, 0]]);
  const previous = new Map<NodeId, RoadEdge>();
  const queue = new MinHeap();
  queue.push({ node: origin, cost: 0 });

  for (let entry = queue.pop(); entry; entry = queue.pop()) {
    if (entry.cost !== best.get(entry.node)) continue;
    if (entry.node === destination) return buildRoute(origin, destination, previous);

    for (const edge of graph.outgoing(entry.node)) {
      if (excluded.has(edge.id)) continue;
      const weight = metric === "distance" ? edge.lengthMetres : edge.travelTimeSeconds;
      if (weight === undefined) continue;
      const cost = entry.cost + weight;
      if (!Number.isFinite(cost)) continue;
      if (cost >= (best.get(edge.target) ?? Infinity)) continue;
      best.set(edge.target, cost);
      previous.set(edge.target, edge);
      queue.push({ node: edge.target, cost });
    }
  }
  return { status: "unreachable" };
}
