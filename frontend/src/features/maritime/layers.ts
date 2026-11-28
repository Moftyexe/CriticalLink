import type { Feature, FeatureCollection } from "geojson";
import type { MapLayerSpec } from "../../components/map/types";
import type { DecisionResult, Evidence, Scenario } from "../../types/contracts";

const fc = (features: Feature[]): FeatureCollection => ({ type: "FeatureCollection", features });

export const CELTIC_SEA_BOUNDS: [[number, number], [number, number]] = [
  [-7.6, 51.3],
  [-5.7, 52.1],
];

const C = {
  area: "#8b98ad",
  cable: "#2bb3a8",
  footprint: "#7aa2f7",
  aisA: "#5b8def",
  aisB: "#9bb8f5",
  gap: "#f0923b",
  detection: "#f0923b",
  fault: "#f0923b",
};

type Position = { t: string; lon: number; lat: number };

/** Build display layers from evidence geometry. Colours mark discrepancies the backend reported. */
export function maritimeLayers(scenario: Scenario, evidence: Evidence[], decision: DecisionResult | null): MapLayerSpec[] {
  const ais = evidence.filter((e) => e.kind === "ais_track");
  const detections = evidence.filter((e) => e.kind === "sar_vessel_detection");
  const unresolved = new Set(
    decision?.assessments
      .filter((a) => a.assessment.status === "unresolved_discrepancy")
      .flatMap((a) => a.assessment.findings.filter((f) => f.status === "unresolved_discrepancy").map((f) => f.evidence_id)) ?? [],
  );

  const tracks: Feature[] = ais.map((e) => ({
    type: "Feature",
    geometry: e.geometry!,
    properties: {
      evidenceId: e.id,
      name: e.title,
      subtitle: `Self-reported AIS · ${String(e.attributes?.feed ?? "")}`,
      color: String(e.attributes?.feed ?? "").startsWith("B") ? C.aisB : C.aisA,
      dash: String(e.attributes?.feed ?? "").startsWith("B") ? 1 : 0,
    },
  }));

  const positions: Feature[] = ais.flatMap((e) =>
    ((e.attributes?.positions as Position[] | undefined) ?? []).map((p) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [p.lon, p.lat] },
      properties: { evidenceId: e.id, name: `${e.attributes?.vessel_name} · ${p.t.slice(11, 16)}Z`, subtitle: e.title },
    })),
  );

  // Reception gaps: segment between the last position before and the first after each gap.
  const gaps: Feature[] = ais.flatMap((e) => {
    const pts = (e.attributes?.positions as Position[] | undefined) ?? [];
    const list = (e.attributes?.reception_gaps as Array<{ from: string; to: string }> | undefined) ?? [];
    return list.flatMap((g) => {
      const before = [...pts].reverse().find((p) => p.t <= g.from);
      const after = pts.find((p) => p.t >= g.to);
      if (!before || !after) return [];
      return [
        {
          type: "Feature" as const,
          geometry: { type: "LineString" as const, coordinates: [[before.lon, before.lat], [after.lon, after.lat]] },
          properties: {
            evidenceId: e.id,
            name: `AIS reception gap ${g.from.slice(11, 16)}–${g.to.slice(11, 16)}Z`,
            subtitle: "No messages received by this feed. Not evidence of a disabled transponder.",
          },
        },
      ];
    });
  });

  const footprints: Feature[] = detections
    .filter((e) => e.coverage)
    .map((e) => ({
      type: "Feature",
      geometry: e.coverage!,
      properties: { evidenceId: e.id, name: "Sentinel-1 acquisition footprint", subtitle: `Snapshot ${e.observed_at?.slice(11, 16)}Z · not continuous coverage` },
    }));

  const detectionPoints: Feature[] = detections.map((e) => ({
    type: "Feature",
    geometry: e.geometry!,
    properties: {
      evidenceId: e.id,
      name: e.title,
      subtitle: `${unresolved.has(e.id) ? "Unresolved discrepancy · " : ""}acquired ${e.observed_at?.slice(11, 16)}Z, available ${e.available_at?.slice(11, 16)}Z`,
    },
  }));

  const faults: Feature[] = evidence
    .filter((e) => e.kind === "infrastructure_fault_localisation" && e.geometry)
    .map((e) => ({ type: "Feature", geometry: e.geometry!, properties: { evidenceId: e.id, name: e.title, subtitle: "Operator localisation · cause not established" } }));

  const assets: Feature[] = scenario.infrastructure.map((a) => ({
    type: "Feature",
    geometry: a.geometry,
    properties: { name: a.name, subtitle: `Synthetic ${a.kind.replace("_", " ")} · illustrative geometry` },
  }));

  return [
    {
      id: "review-area",
      label: "Incident review area",
      group: "Context",
      origin: "synthetic",
      data: scenario.areasOfInterest ?? fc([]),
      type: "fill",
      paint: { "fill-color": C.area, "fill-opacity": 0.04 },
      outline: { "line-color": C.area, "line-width": 1, "line-dasharray": [4, 3] },
      legend: { swatch: "fill", color: C.area },
    },
    {
      id: "s1-footprint",
      label: "Sentinel-1 footprint (snapshot)",
      group: "Satellite",
      origin: "synthetic",
      data: fc(footprints),
      type: "fill",
      paint: { "fill-color": C.footprint, "fill-opacity": 0.05 },
      outline: { "line-color": C.footprint, "line-width": 1, "line-opacity": 0.6 },
      legend: { swatch: "fill", color: C.footprint },
      note: "Area imaged at one acquisition time. Sentinel-1 does not monitor continuously.",
    },
    {
      id: "cable",
      label: "Subsea cable segment SC-A",
      group: "Infrastructure",
      origin: "synthetic",
      data: fc(assets),
      type: "line",
      paint: { "line-color": C.cable, "line-width": 3, "line-opacity": 0.9 },
      legend: { swatch: "line", color: C.cable },
      interactive: true,
    },
    {
      id: "ais-tracks",
      label: "AIS tracks",
      group: "Vessel observations",
      origin: "synthetic",
      data: fc(tracks),
      type: "line",
      paint: { "line-color": ["get", "color"], "line-width": 2 },
      legend: { swatch: "line", color: C.aisA },
      interactive: true,
    },
    {
      id: "ais-gaps",
      label: "AIS reception gap",
      group: "Vessel observations",
      origin: "assessment",
      data: fc(gaps),
      type: "line",
      paint: { "line-color": C.gap, "line-width": 2.5, "line-dasharray": [1.5, 1.5] },
      legend: { swatch: "dash", color: C.gap },
      interactive: true,
    },
    {
      id: "ais-positions",
      label: "AIS positions",
      group: "Vessel observations",
      origin: "synthetic",
      data: fc(positions),
      type: "circle",
      paint: { "circle-radius": 2.5, "circle-color": C.aisA, "circle-stroke-color": "#0a121d", "circle-stroke-width": 1 },
      legend: { swatch: "dot", color: C.aisA },
      interactive: true,
    },
    {
      id: "fault",
      label: "Operator fault localisation",
      group: "Infrastructure",
      origin: "synthetic",
      data: fc(faults),
      type: "circle",
      paint: { "circle-radius": 9, "circle-color": "rgba(240,146,59,0.15)", "circle-stroke-color": C.fault, "circle-stroke-width": 2 },
      legend: { swatch: "ring", color: C.fault },
      interactive: true,
    },
    {
      id: "detections",
      label: "Radar detections",
      group: "Satellite",
      origin: "synthetic",
      data: fc(detectionPoints),
      type: "circle",
      paint: { "circle-radius": 6, "circle-color": C.detection, "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5 },
      legend: { swatch: "dot", color: C.detection },
      interactive: true,
      note: "An unmatched detection means no AIS record was correlated. It does not establish intent.",
    },
  ];
}
