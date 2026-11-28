import type { RoadGraph } from "./graph.ts";
import { findRoute } from "./routing.ts";
import type { EdgeId, InfrastructureStatus, InfrastructureUpdate, RoutingRequest } from "./types.ts";

export class InfrastructureState {
  readonly #graph: RoadGraph;
  readonly #updates = new Map<EdgeId, InfrastructureUpdate>();
  readonly #restrictions = new Set<EdgeId>();

  constructor(graph: RoadGraph) {
    this.#graph = graph;
  }

  /** Returns false for duplicate or older revisions. Each revision is a full edge state. */
  apply(update: InfrastructureUpdate): boolean {
    if (!this.#graph.edge(update.edgeId)) throw new TypeError(`Unknown infrastructure edge: ${update.edgeId}`);
    if (!Number.isSafeInteger(update.revision) || update.revision < 1 ||
        typeof update.updatedAt !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(update.updatedAt) ||
        !Number.isFinite(Date.parse(update.updatedAt)) ||
        typeof update.closed !== "boolean" || typeof update.synthetic !== "boolean" ||
        !["UNKNOWN", "OBSERVED_EXPOSURE", "NO_MAPPED_OVERLAP"].includes(update.exposure)) {
      throw new TypeError("Invalid infrastructure update");
    }
    if (update.revision <= (this.#updates.get(update.edgeId)?.revision ?? 0)) return false;
    const evidence = update.evidence?.map(item => Object.freeze({
      ...item,
      limitations: item.limitations && Object.freeze([...item.limitations]),
    }));
    this.#updates.set(update.edgeId, Object.freeze({
      ...update,
      evidence: evidence && Object.freeze(evidence),
    }));
    if (update.closed || update.exposure === "OBSERVED_EXPOSURE") {
      this.#restrictions.add(update.edgeId);
    } else {
      this.#restrictions.delete(update.edgeId);
    }
    return true;
  }

  get(edgeId: EdgeId): InfrastructureUpdate | undefined {
    if (!this.#graph.edge(edgeId)) throw new TypeError(`Unknown infrastructure edge: ${edgeId}`);
    return this.#updates.get(edgeId);
  }

  status(edgeId: EdgeId): InfrastructureStatus {
    const update = this.get(edgeId);
    return update?.closed ? "CLOSED" : update?.exposure ?? "UNKNOWN";
  }

  compareRoutes(request: RoutingRequest) {
    const baseline = findRoute(this.#graph, request);
    const candidate = this.#restrictions.size === 0 ? baseline : findRoute(this.#graph, {
      ...request,
      excludeEdgeIds: [...new Set([...this.#restrictions, ...request.excludeEdgeIds ?? []])],
    });
    const candidateEdges = candidate.status === "found"
      ? candidate.edgeIds.map(edgeId => ({ edgeId, status: this.status(edgeId), update: this.get(edgeId) }))
      : [];
    return { baseline, candidate, candidateEdges };
  }
}
