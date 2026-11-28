import { readFileSync } from "node:fs";
import { InfrastructureState, RoadGraph } from "../index.ts";

const graph = RoadGraph.fromJSON(readFileSync(new URL("./synthetic-network.json", import.meta.url), "utf8"));
const state = new InfrastructureState(graph);
const request = { origin: "origin", destination: "clinic" };
const bridgeEdges = graph.snapshot.edges.filter(edge => edge.assetId === "synthetic-bridge");

console.log("SYNTHETIC INPUT");
console.log("Baseline", state.compareRoutes(request).baseline);
for (const [revision, closed] of [[1, true], [2, false]]) {
  for (const edge of bridgeEdges) {
    state.apply({
      edgeId: edge.id,
      revision,
      updatedAt: `2026-01-01T00:0${revision}:00Z`,
      closed,
      exposure: "UNKNOWN",
      synthetic: true,
    });
  }
  console.log(closed ? "Candidate after bridge closure" : "Candidate after closure lifted",
    state.compareRoutes(request).candidate);
}
console.log("Disconnected destination", state.compareRoutes({ ...request, destination: "isolated" }).candidate);
