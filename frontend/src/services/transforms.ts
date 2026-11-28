/**
 * Wire → domain mapping. The only place that knows backend field names.
 * Pure functions; shared by the live and mock clients so both exercise the same mapping.
 */
import type { Feature } from "geojson";
import type { EvidenceGraph } from "@eip/types/contract";
import type {
  WireCandidate,
  WireDecisionRecord,
  WireEvidenceRelation,
  WireMaritimeIncident,
  WireReport,
  WireScenario,
  WireServiceMapRow,
  WireSupportSimulationRow,
} from "../types/backend";
import type {
  AssessmentEntry,
  CandidateAction,
  DataOrigin,
  DecisionHistoryEntry,
  DecisionResult,
  Domain,
  Evidence,
  ExerciseClock,
  InfrastructureAsset,
  ObservationReport,
  Scenario,
  ServiceLocation,
  SourceType,
} from "../types/contracts";

const ACRONYMS: Record<string, string> = { ais: "AIS", sar: "SAR", aoi: "AOI", s1: "S1" };

export function humanizeKey(key: string): string {
  const words = key.split(/[-_\s]+/).filter(Boolean);
  return words
    .map((word, index) => ACRONYMS[word.toLowerCase()] ?? (index === 0 ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

export function toCandidate(wire: WireCandidate | WireMaritimeIncident["scenario"]["candidates"][number]): CandidateAction {
  const attributes = "attributes" in wire ? wire.attributes : {};
  const priority = attributes.staging_priority;
  return {
    id: wire.id,
    name: wire.name,
    description: "description" in wire ? wire.description : null,
    kind: "kind" in wire ? wire.kind : "corridor",
    geometry: "geometry" in wire ? wire.geometry : null,
    priority: typeof priority === "number" ? priority : null,
    classification: typeof attributes.classification === "string" ? attributes.classification : null,
    sourceRef: typeof attributes.source_ref === "string" ? attributes.source_ref : null,
    attributes,
  };
}

export function toHumanitarianScenario(wire: WireScenario, clock: ExerciseClock | null): Scenario {
  return {
    id: wire.id,
    domain: "humanitarian",
    title: wire.title,
    summary:
      "Historical Copernicus EMS areas of interest from activation EMSR860 (Storm in Leinster Province, Ireland) with simulated staging hubs, " +
      "illustrative supply corridors and synthetic ground reports.",
    region: "Wexford and Kilkenny, Leinster, Ireland",
    origins: ["historical", "simulated", "synthetic"],
    sourceLabel: "Copernicus EMS Rapid Mapping · EMSR860",
    sourceUrl: wire.source_url,
    referenceDate: wire.catalogue_activation_date,
    observedAt: wire.observed_at,
    referenceClassification: wire.reference_classification,
    areasOfInterest: wire.aois,
    candidates: wire.candidates.map(toCandidate),
    infrastructure: [],
    limitations: wire.limitations,
    exerciseClock: clock,
  };
}

export function toMaritimeScenario(wire: WireMaritimeIncident["scenario"]): Scenario {
  return {
    id: wire.id,
    domain: "maritime",
    title: wire.title,
    summary: wire.summary,
    region: wire.region,
    origins: ["synthetic"],
    sourceLabel: wire.source_label,
    sourceUrl: null,
    referenceDate: wire.incident_date,
    observedAt: null,
    referenceClassification: wire.classification,
    areasOfInterest: wire.review_area,
    candidates: wire.candidates.map(toCandidate),
    infrastructure: wire.infrastructure.map(
      (asset): InfrastructureAsset => ({
        id: asset.id,
        name: asset.name,
        kind: asset.kind,
        operator: asset.operator,
        geometry: asset.geometry,
        origin: "synthetic",
        classification: asset.classification,
        limitations: asset.limitations,
      }),
    ),
    limitations: wire.limitations,
    exerciseClock: null,
  };
}

/** Copernicus AOI features as inspectable reference records (not backend assessment inputs). */
export function aoiReferenceEvidence(scenario: Scenario, retrievedAt: string): Evidence[] {
  const features = scenario.areasOfInterest?.features ?? [];
  return features.map((feature: Feature, index) => {
    const name = String(feature.properties?.name ?? feature.id ?? `AOI ${index + 1}`);
    return {
      id: `aoi:${feature.id ?? index}`,
      title: `Copernicus EMS area of interest · ${name}`,
      scenarioId: scenario.id,
      origin: "historical",
      sourceType: "satellite_reference",
      source: "copernicus_ems_rapid_mapping",
      product_id: String(feature.id ?? name),
      source_url: scenario.sourceUrl,
      observed_at: scenario.observedAt,
      available_at: null,
      retrieved_at: retrievedAt,
      kind: "copernicus_area_of_interest",
      geometry: feature.geometry as Evidence["geometry"],
      coverage: null,
      attributes: {
        catalogue_activation_date: scenario.referenceDate,
        reference_classification: scenario.referenceClassification,
        assessed_by_backend: false,
      },
      provenance: {
        original_source: "Copernicus Emergency Management Service",
        publishing_organisation: "Copernicus EMS Rapid Mapping",
        upstream_datasets: ["EMSR860"],
        derived_from: [],
        measurement_method: "Activation area of interest delineation",
        shared_dependencies: [],
      },
      authentication: "unknown",
      sha256: null,
      raw_path: null,
      licence: "Copernicus EMS (© European Union)",
      limitations: [
        "An area of interest defines mapping scope. It is not a flood boundary.",
        "Observation time of the AOI geometry is unknown in this replay.",
        "Reference geometry only. Not an input to the corridor assessment.",
      ],
      synthetic: false,
    };
  });
}

const CATEGORY_LABELS: Record<string, string> = {
  possible_access_restriction: "Possible access restriction",
  reported_clear: "Reported clear",
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? humanizeKey(category);
}

export function toReport(
  wire: WireReport,
  sidecar: { description?: string | null; supportingInformation?: string | null } | undefined,
  simulated: boolean,
): ObservationReport {
  return {
    id: wire.id,
    scenarioId: wire.incident_id,
    candidateId: wire.candidate_id,
    category: wire.observation,
    description: sidecar?.description || null,
    supportingInformation: sidecar?.supportingInformation || null,
    location: wire.location,
    observedAt: wire.observed_at,
    receivedAt: wire.received_at,
    status: wire.status,
    synthetic: wire.synthetic,
    simulated,
  };
}

/** Mirrors criticallink/reports.py::ReportConnector so the inspector shows what the engine assessed. */
export function reportEvidence(report: ObservationReport, scenario: Scenario | null): Evidence {
  const candidate = scenario?.candidates.find((c) => c.id === report.candidateId);
  return {
    id: report.id,
    title: `Ground observation · ${categoryLabel(report.category)}${candidate ? ` · ${candidate.name}` : ""}`,
    scenarioId: report.scenarioId,
    origin: "synthetic",
    sourceType: "ground_report",
    source: "criticallink-exercise-report",
    product_id: null,
    source_url: null,
    observed_at: report.observedAt,
    available_at: scenario?.exerciseClock?.reportWindowEnd ?? null,
    retrieved_at: report.receivedAt,
    kind: "simulated_access_report",
    geometry: report.location,
    coverage: null,
    attributes: {
      candidate_id: report.candidateId,
      observation: report.category,
      report_status: report.status,
      ...(report.description ? { description: report.description } : {}),
      ...(report.supportingInformation ? { supporting_information: report.supportingInformation } : {}),
      availability_source: "Exercise connector constant per docs/API_CONTRACTS.md",
    },
    provenance: {
      original_source: "exercise-participant-unverified",
      publishing_organisation: null,
      upstream_datasets: [],
      derived_from: [],
      measurement_method: null,
      shared_dependencies: [],
    },
    authentication: "unknown",
    sha256: null,
    raw_path: null,
    licence: null,
    limitations: [
      "Synthetic scenario availability clock. Report association and access are unverified.",
      "A report does not establish a closure or safe passage.",
      ...(report.simulated ? ["Stored by the mock API in this browser, not by a backend."] : []),
    ],
    synthetic: report.synthetic,
  };
}

export function toMaritimeEvidence(wire: WireMaritimeIncident["evidence"][number], scenarioId: string): Evidence {
  const { title, source_type, origin, ...eip } = wire;
  return {
    ...eip,
    title,
    sourceType: source_type as SourceType,
    origin: origin as DataOrigin,
    scenarioId,
  };
}

export function toDecision(
  wire: WireDecisionRecord,
  domain: Domain,
  extras: {
    relations?: Record<string, WireEvidenceRelation[]>;
    graphs?: Record<string, EvidenceGraph>;
  } = {},
): DecisionResult {
  const candidates = wire.inputs.candidates.map(toCandidate);
  const assessments: AssessmentEntry[] = Object.entries(wire.inputs.assessments).map(([key, assessment]) => {
    const candidate = candidates.find((c) => c.id === key);
    return {
      key,
      label: candidate?.name ?? humanizeKey(key),
      actionId: candidate?.id ?? null,
      assessment,
      relations: (extras.relations?.[key] ?? []).map((r) => ({
        evidenceId: r.evidence_id,
        relation: r.relation,
        note: r.note,
      })),
      graph: extras.graphs?.[key] ?? null,
    };
  });
  const assessedIds = Object.values(wire.inputs.assessments).flatMap((a) => a.evidence_ids);
  return {
    id: wire.id,
    scenarioId: wire.inputs.incident_id,
    domain,
    supersedes: wire.supersedes,
    recordedAt: wire.recorded_at,
    decisionTime: wire.inputs.decision_time,
    objective: wire.inputs.objective,
    status: wire.outcome.status,
    proposedActionId: wire.outcome.proposed_action_id,
    rationale: wire.outcome.rationale,
    supportingEvidenceIds: wire.outcome.supporting_evidence_ids,
    excludedActions: Object.entries(wire.outcome.excluded_actions).map(([actionId, reason]) => ({ actionId, reason })),
    constraints: wire.inputs.constraints,
    resources: wire.inputs.resources ?? [],
    unresolvedUncertainties: wire.outcome.unresolved_uncertainties,
    missingInformation: wire.outcome.missing_information,
    reassessmentConditions: wire.outcome.reassessment_conditions,
    policyId: wire.inputs.policy_id,
    policyVersion: wire.inputs.policy_version,
    candidates,
    assessments,
    reportIds: wire.report_ids,
    evidenceIds: Array.from(new Set([...(wire.evidence_ids ?? []), ...wire.report_ids, ...assessedIds])),
    synthetic: Object.values(wire.inputs.assessments).every((a) => a.synthetic),
  };
}

/**
 * Builds history rows from stored decision records by following `supersedes`.
 * Only diffs record fields; it does not evaluate anything.
 */
export function buildHistory(decisions: DecisionResult[]): DecisionHistoryEntry[] {
  const byId = new Map(decisions.map((d) => [d.id, d]));
  return decisions
    .map((decision): DecisionHistoryEntry => {
      const previous = decision.supersedes ? byId.get(decision.supersedes) ?? null : null;
      const before = new Set(previous?.evidenceIds ?? []);
      const after = new Set(decision.evidenceIds);
      const added = [...after].filter((id) => !before.has(id));
      const removed = [...before].filter((id) => !after.has(id));
      let reason: string;
      if (!decision.supersedes) reason = "Initial evaluation for this scenario.";
      else if (!previous) reason = `Reassessment of ${decision.supersedes}; the earlier record is not available to this client.`;
      else if (added.length) reason = `Reassessed after ${added.length} new evidence item${added.length > 1 ? "s" : ""} became available.`;
      else reason = "Reassessed without a change in evidence.";
      return {
        decision,
        previous,
        addedEvidenceIds: added,
        removedEvidenceIds: removed,
        statusChanged: !!previous && previous.status !== decision.status,
        actionChanged: !!previous && previous.proposedActionId !== decision.proposedActionId,
        reassessmentReason: reason,
        reasonSource: "derived",
      };
    })
    .sort((a, b) => Date.parse(b.decision.recordedAt) - Date.parse(a.decision.recordedAt));
}

export function toServiceFromRow(row: WireServiceMapRow): ServiceLocation {
  return {
    id: `service:${row.id}`,
    name: row.name,
    category: row.category,
    locality: row.city,
    geometry: { type: "Point", coordinates: [row.longitude, row.latitude] },
    origin: "reference",
    role: null,
    availability: "not_established",
    coordinateQuality: "seeded",
    sourceRef: "PostgREST service_map",
  };
}

export function toHubFromRow(row: WireSupportSimulationRow): ServiceLocation {
  return {
    id: `planning:${row.id}`,
    name: row.name,
    category: "Simulated planning hub",
    locality: row.county,
    geometry: { type: "Point", coordinates: [row.longitude, row.latitude] },
    origin: "simulated",
    role: row.role,
    availability: "not_established",
    coordinateQuality: "seeded",
    sourceRef: "PostgREST leinster_support_simulation_map",
  };
}
