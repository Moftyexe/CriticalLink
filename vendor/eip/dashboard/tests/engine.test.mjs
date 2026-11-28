import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { adaptEipAssessment, findRoute, InfrastructureState, RoadGraph } from "../src/engine/index.ts";

const json = readFileSync(new URL("../src/engine/fixtures/synthetic-network.json", import.meta.url), "utf8");
const request = { origin: "origin", destination: "clinic" };
const setup = () => {
  const graph = RoadGraph.fromJSON(json);
  return { graph, state: new InfrastructureState(graph) };
};
const update = (edgeId, revision, state = {}) => ({
  edgeId, revision, updatedAt: "2026-01-01T00:00:00Z",
  closed: false, exposure: "UNKNOWN", synthetic: true, ...state,
});
const bridgePath = ["bridge", "bridge-exit"];
const detourPath = ["detour-in", "detour-out"];

test("finds shortest distance, ordered topology, and joined geometry", () => {
  const { graph } = setup();
  assert.deepEqual(findRoute(graph, request), {
    status: "found",
    nodeIds: ["origin", "bridge-end", "clinic"],
    edgeIds: bridgePath,
    distanceMetres: 224,
    travelTimeSeconds: 60,
    geometry: { type: "LineString", coordinates: [[0, 0], [0.001, 0], [0.002, 0]] },
  });
  assert.equal(graph.snapshot.services[0].accessNodeId, "clinic");
});

test("uses only edges with estimates for travel-time routing", () => {
  const data = JSON.parse(json);
  const fastest = { ...request, metric: "travel_time" };
  assert.deepEqual(findRoute(new RoadGraph(data), fastest).edgeIds, detourPath);
  delete data.edges.find(edge => edge.id === "detour-in").travelTimeSeconds;
  const graph = new RoadGraph(data);
  assert.deepEqual(findRoute(graph, fastest).edgeIds, bridgePath);
  const detour = { ...request, excludeEdgeIds: ["bridge", "parallel"] };
  assert.equal(findRoute(graph, detour).travelTimeSeconds, null);
  assert.equal(findRoute(graph, { ...detour, metric: "travel_time" }).status, "unreachable");
});

test("honours explicit exclusions, parallel edges, and one-way direction", () => {
  const { graph } = setup();
  assert.deepEqual(findRoute(graph, { ...request, excludeEdgeIds: ["bridge"] }).edgeIds,
    ["parallel", "bridge-exit"]);
  assert.deepEqual(findRoute(graph, { origin: "clinic", destination: "origin" }), { status: "unreachable" });
});

test("handles disconnected and zero-edge routes", () => {
  const { graph } = setup();
  assert.deepEqual(findRoute(graph, { ...request, destination: "isolated" }), { status: "unreachable" });
  assert.deepEqual(findRoute(graph, { ...request, destination: "origin" }), {
    status: "found", nodeIds: ["origin"], edgeIds: [], geometry: null, distanceMetres: 0, travelTimeSeconds: 0,
  });
});

test("rejects invalid local graph data and unknown routing IDs", () => {
  for (const corrupt of [
    data => { data.nodes[0].position = [0, 91]; },
    data => { data.nodes[0].position = ["0", 0]; },
    data => { data.nodes.push(data.nodes[0]); },
    data => { data.edges[0].source = "missing"; },
    data => { data.edges.push(data.edges[0]); },
    data => { data.edges[0].lengthMetres = 0; },
    data => { data.edges[0].travelTimeSeconds = Infinity; },
    data => { data.edges[0].geometry.coordinates.reverse(); },
    data => { data.services[0].accessNodeId = "missing"; },
  ]) {
    const data = JSON.parse(json);
    corrupt(data);
    assert.throws(() => new RoadGraph(data), TypeError);
  }
  const { graph } = setup();
  assert.throws(() => findRoute(graph, { ...request, destination: "missing" }), /endpoint/);
  assert.throws(() => findRoute(graph, { ...request, excludeEdgeIds: ["missing"] }), /excluded edge/);
});

test("breaks ties deterministically even if input edges and nodes are reordered", () => {
  const data = JSON.parse(json);
  data.edges.find(edge => edge.id === "parallel").lengthMetres = 112;
  data.edges.find(edge => edge.id === "detour-in").lengthMetres = 112;
  data.edges.find(edge => edge.id === "detour-out").lengthMetres = 112;
  const first = findRoute(new RoadGraph(data), request);
  data.nodes.reverse();
  data.edges.reverse();
  assert.deepEqual(findRoute(new RoadGraph(data), request), first);
  assert.deepEqual(first.edgeIds, bridgePath);
});

test("excludes closures and exposure independently, preserves the graph, and recalculates", () => {
  const { graph, state } = setup();
  const before = JSON.stringify(graph.snapshot);
  state.apply(update("bridge", 1, { closed: true }));
  state.apply(update("parallel", 1, { exposure: "OBSERVED_EXPOSURE" }));
  const routes = state.compareRoutes(request);
  assert.equal(state.status("bridge"), "CLOSED");
  assert.equal(state.status("parallel"), "OBSERVED_EXPOSURE");
  assert.deepEqual(routes.baseline.edgeIds, bridgePath);
  assert.deepEqual(routes.candidate.edgeIds, detourPath);
  assert.deepEqual(routes.candidateEdges.map(edge => edge.status), ["UNKNOWN", "UNKNOWN"]);
  assert.equal(state.compareRoutes({ ...request, excludeEdgeIds: ["detour-in"] }).candidate.status, "unreachable");
  assert.equal(state.apply(update("bridge", 1)), false);
  assert.equal(state.apply(update("bridge", 2, { exposure: "OBSERVED_EXPOSURE" })), true);
  assert.deepEqual(state.compareRoutes(request).candidate.edgeIds, detourPath);
  state.apply(update("bridge", 3, { exposure: "NO_MAPPED_OVERLAP" }));
  assert.equal(state.apply(update("bridge", 2, { closed: true })), false);
  assert.deepEqual(state.compareRoutes(request).candidate.edgeIds, bridgePath);
  assert.equal(JSON.stringify(graph.snapshot), before);
});

test("rejects invalid infrastructure revisions and timestamps", () => {
  const { state } = setup();
  assert.throws(() => state.apply(update("missing", 1)), /Unknown infrastructure edge/);
  assert.throws(() => state.apply(update("bridge", 0)), /Invalid infrastructure update/);
  assert.throws(() => state.apply(update("bridge", 1, { updatedAt: "2026-01-01T00:00:00" })),
    /Invalid infrastructure update/);
  assert.equal(state.status("bridge"), "UNKNOWN");
});

test("adapts supplied synthetic assessments and preserves metadata without inferring passability", () => {
  const timestamp = "2026-01-01T00:00:00Z";
  const assessment = {
    claim_id: "synthetic-claim", status: "potential_conflict", policy_version: "flood-road-0.1",
    evidence_ids: ["synthetic-observation"], findings: [{ evidence_id: "synthetic-missing", reasons: ["NO_EVIDENCE"] }],
    reasons: ["FLOOD_EXTENT_INTERSECTS"], limitations: ["Exposure only"], synthetic: true,
    temporal_context: { claimed_at: timestamp, decision_time: null, assessed_at: null },
  };
  const evidence = [{
    id: "synthetic-observation", observed_at: timestamp, available_at: null, retrieved_at: timestamp,
    limitations: ["Synthetic observation"], synthetic: true,
  }];
  const result = adaptEipAssessment(assessment, evidence, timestamp);
  assert.equal(result.exposure, "OBSERVED_EXPOSURE");
  assert.deepEqual(result.assessment, assessment);
  assert.equal(result.assessedAtHeader, timestamp);
  assert.deepEqual(result.evidence[0], {
    id: "synthetic-observation", observedAt: timestamp, availableAt: null, retrievedAt: timestamp,
    limitations: ["Synthetic observation"], synthetic: true,
  });
  assert.equal(result.evidence[1].id, "synthetic-missing");
  assert.equal(result.evidence[1].observedAt, null);
  assert.equal(adaptEipAssessment({ ...assessment, status: "no_mapped_overlap" }).exposure, "NO_MAPPED_OVERLAP");
  assert.equal(adaptEipAssessment({ ...assessment, status: "insufficient_evidence" }).exposure, "UNKNOWN");
  assert.deepEqual(adaptEipAssessment(), {
    exposure: "UNKNOWN", assessment: undefined, evidence: [], assessedAtHeader: undefined,
  });
});
