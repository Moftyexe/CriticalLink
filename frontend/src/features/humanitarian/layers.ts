import type { Feature, FeatureCollection, Point } from "geojson";
import type { MapLayerSpec } from "../../components/map/types";
import type { DecisionResult, ObservationReport, Scenario, ServiceLocation } from "../../types/contracts";
import { categoryLabel } from "../../services/transforms";
import { assessmentStatus } from "../../components/common/vocabulary";

const C = {
  aoi: "#7aa2f7",
  corridor: "#8b98ad",
  shortlisted: "#2bb3a8",
  held: "#f0923b",
  hub: "#b48ae6",
  service: "#c6d0de",
  restriction: "#f0923b",
  clear: "#5b8def",
  pick: "#ffffff",
};

const fc = (features: Feature[]): FeatureCollection => ({ type: "FeatureCollection", features });

export const LEINSTER_BOUNDS: [[number, number], [number, number]] = [
  [-7.85, 52.12],
  [-6.0, 52.98],
];

export function humanitarianLayers(args: {
  scenario: Scenario;
  decision: DecisionResult | null;
  services: ServiceLocation[];
  reports: ObservationReport[];
  focusedActionId: string | null;
  draftLocation: [number, number] | null;
}): MapLayerSpec[] {
  const { scenario, decision, services, reports, focusedActionId, draftLocation } = args;
  const statusFor = (id: string) => decision?.assessments.find((a) => a.actionId === id)?.assessment.status ?? null;

  const aoiFeatures = (scenario.areasOfInterest?.features ?? []).map((f, i) => ({
    ...f,
    properties: {
      ...f.properties,
      evidenceId: `aoi:${f.id ?? i}`,
      subtitle: "Copernicus EMS AOI · mapping scope, not flood extent",
    },
  }));

  const corridorFeatures: Feature[] = scenario.candidates
    .filter((c) => c.geometry)
    .map((c) => {
      const status = statusFor(c.id);
      const held = status === "verification_required";
      const shortlisted = decision?.proposedActionId === c.id;
      const focused = focusedActionId === c.id;
      return {
        type: "Feature",
        geometry: c.geometry!,
        properties: {
          actionId: c.id,
          name: c.name,
          subtitle: `Simulated corridor · ${status ? assessmentStatus(status).label : "not yet assessed"}${shortlisted ? " · shortlisted" : ""}`,
          color: held ? C.held : shortlisted ? C.shortlisted : C.corridor,
          width: focused ? 6 : shortlisted || held ? 4 : 3,
        },
      };
    });

  const restrictionFeatures = corridorFeatures.filter((f) => statusFor(String(f.properties?.actionId)) === "verification_required");

  const point = (s: ServiceLocation): Feature<Point> => ({
    type: "Feature",
    geometry: s.geometry,
    properties: {
      name: s.name,
      subtitle:
        s.origin === "simulated"
          ? `Simulated hub · ${s.role ?? s.locality} · not a real facility`
          : `${s.category} · ${s.locality} · availability not established${s.coordinateQuality === "openstreetmap" ? " · location © OpenStreetMap" : s.coordinateQuality === "approximate" ? " · approximate location" : ""}`,
    },
  });

  const reportFeatures: Feature[] = reports.map((r) => ({
    type: "Feature",
    geometry: r.location,
    properties: {
      evidenceId: r.id,
      name: `Ground observation · ${categoryLabel(r.category)}`,
      subtitle: `Unverified synthetic report${r.simulated ? " (mock)" : ""} · ${r.observedAt?.slice(11, 16) ?? "time unknown"}Z`,
      color: r.category === "possible_access_restriction" ? C.restriction : C.clear,
    },
  }));

  const layers: MapLayerSpec[] = [
    {
      id: "aoi",
      label: "Areas of interest (mapping scope)",
      group: "Copernicus reference",
      origin: "historical",
      data: fc(aoiFeatures),
      type: "fill",
      paint: { "fill-color": C.aoi, "fill-opacity": 0.1 },
      outline: { "line-color": C.aoi, "line-width": 1.4, "line-dasharray": [3, 2] },
      legend: { swatch: "fill", color: C.aoi },
      interactive: true,
      note: "EMSR860 areas of interest define mapping scope. They are not flood boundaries.",
    },
    {
      id: "restriction-halo",
      label: "Assessed restriction (verification required)",
      group: "Assessment",
      origin: "assessment",
      data: fc(restrictionFeatures),
      type: "line",
      paint: { "line-color": C.held, "line-width": 14, "line-opacity": 0.18, "line-blur": 2 },
      legend: { swatch: "line", color: C.held },
      note: "Corridors the backend assessed as verification_required. Not a confirmed closure.",
    },
    {
      id: "corridors",
      label: "Candidate corridors",
      group: "Response options",
      origin: "simulated",
      data: fc(corridorFeatures),
      type: "line",
      paint: { "line-color": ["get", "color"], "line-width": ["get", "width"], "line-dasharray": [2, 1.4] },
      legend: { swatch: "dash", color: C.shortlisted },
      interactive: true,
      note: "Illustrative straight-line connectors between simulated hubs. Not verified or driveable routes.",
    },
    {
      id: "hubs",
      label: "Response hubs",
      group: "Response options",
      origin: "simulated",
      data: fc(services.filter((s) => s.origin === "simulated").map(point)),
      type: "circle",
      paint: { "circle-radius": 5, "circle-color": "#0a121d", "circle-stroke-color": C.hub, "circle-stroke-width": 2 },
      legend: { swatch: "ring", color: C.hub },
      interactive: true,
    },
    {
      id: "services",
      label: "Emergency service locations",
      group: "Reference",
      origin: "reference",
      data: fc(services.filter((s) => s.origin !== "simulated").map(point)),
      type: "circle",
      paint: { "circle-radius": 4, "circle-color": C.service, "circle-stroke-color": "#0a121d", "circle-stroke-width": 1.5 },
      legend: { swatch: "dot", color: C.service },
      interactive: true,
      note: "Locations only. Current service availability is not established.",
    },
    {
      id: "reports",
      label: "Ground observations (unverified)",
      group: "Observations",
      origin: "synthetic",
      data: fc(reportFeatures),
      type: "circle",
      paint: {
        "circle-radius": 7,
        "circle-color": ["get", "color"],
        "circle-opacity": 0.85,
        "circle-stroke-color": "#0a121d",
        "circle-stroke-width": 2,
      },
      legend: { swatch: "dot", color: C.restriction },
      interactive: true,
    },
  ];
  layers.push(draftLayer(draftLocation));
  return layers;
}

/** Always present (empty when unused) so a cleared draft is removed from the map. */
export function draftLayer(location: [number, number] | null): MapLayerSpec {
  return {
    id: "draft",
    label: "Draft observation location",
    group: "Observations",
    origin: "synthetic",
    data: fc(location ? [{ type: "Feature", geometry: { type: "Point", coordinates: location }, properties: { name: "Draft observation location" } }] : []),
    type: "circle",
    paint: { "circle-radius": 8, "circle-color": "rgba(255,255,255,0.1)", "circle-stroke-color": C.pick, "circle-stroke-width": 2 },
    legend: { swatch: "ring", color: C.pick },
    hideInLegend: true,
  };
}
