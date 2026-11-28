/**
 * CriticalLink shared frontend contracts.
 *
 * Every workspace consumes these types via the shared API client (src/services/api.ts).
 * Evidence and assessment shapes reuse Todd's EIP contract (vendor/eip/dashboard/src/types/contract.ts)
 * so that EIP components and backend responses stay wire-compatible.
 *
 * The frontend never computes assessments or decisions. Every status, reason, recommendation
 * and exclusion displayed here originates from the backend (live) or a labelled fixture (mock).
 */
import type { FeatureCollection, Geometry } from "geojson";
import type {
  AssessmentResponse,
  Evidence as EipEvidence,
  EvidenceGraph,
  PointGeometry,
} from "@eip/types/contract";

export type { EvidenceGraph, PointGeometry };

export type Domain = "humanitarian" | "maritime";

/** How a record should be labelled to operators. */
export type DataOrigin =
  | "historical" // genuine record of a past event (e.g. Copernicus EMS activation geometry)
  | "synthetic" // authored exercise data (reports, vessels, detections)
  | "simulated" // planning constructs (hubs, corridors)
  | "reference" // static reference data (facility locations)
  | "live"; // current operational data (not used by any scenario yet)

export type SourceType =
  | "satellite_reference"
  | "satellite_observation"
  | "ais"
  | "ground_report"
  | "incident_report"
  | "service_registry"
  | "other";

/* ------------------------------------------------------------------ */
/* Scenario                                                            */
/* ------------------------------------------------------------------ */

export interface Scenario {
  id: string;
  domain: Domain;
  title: string;
  summary: string;
  region: string;
  /** Origins present in this scenario, for top-bar and card labelling. */
  origins: DataOrigin[];
  sourceLabel: string | null;
  sourceUrl: string | null;
  /** Catalogue or incident date as published; null when unknown. */
  referenceDate: string | null;
  /** Observation time of the reference geometry; null means unknown, never "now". */
  observedAt: string | null;
  referenceClassification: string | null;
  /** Areas of interest or review areas. An AOI is mapping scope, NOT a hazard boundary. */
  areasOfInterest: FeatureCollection | null;
  candidates: CandidateAction[];
  infrastructure: InfrastructureAsset[];
  limitations: string[];
  /** Exercise clock when the scenario is a replay. */
  exerciseClock: ExerciseClock | null;
}

export interface ExerciseClock {
  label: string;
  baselineDecisionTime: string;
  /** Reports must be observed after this time to fall inside the exercise window. */
  reportWindowStart: string;
  /** Latest observation time the backend accepts. */
  reportWindowEnd: string;
  reassessmentDecisionTime: string;
  /** Where these values come from (not exposed by the API yet). */
  source: string;
}

export interface ScenarioSummary {
  id: string;
  domain: Domain;
  title: string;
  region: string;
  origins: DataOrigin[];
  referenceDate: string | null;
}

/* ------------------------------------------------------------------ */
/* Candidate actions                                                   */
/* ------------------------------------------------------------------ */

export interface CandidateAction {
  id: string;
  name: string;
  description: string | null;
  kind: "corridor" | "monitoring" | "review" | "escalation" | "tasking" | string;
  geometry: Geometry | null;
  /** Exercise ordering supplied by the scenario, if any. */
  priority: number | null;
  classification: string | null;
  sourceRef: string | null;
  attributes: Record<string, unknown>;
}

/* ------------------------------------------------------------------ */
/* Evidence                                                            */
/* ------------------------------------------------------------------ */

/** EIP Evidence plus CriticalLink display metadata. */
export interface Evidence extends EipEvidence {
  title: string;
  origin: DataOrigin;
  sourceType: SourceType;
  scenarioId: string;
}

/**
 * An EIP AssessmentResponse with `status` widened to string: domain policies (e.g. the CriticalLink
 * exercise policy) return statuses such as "verification_required" outside EIP's built-in union.
 */
export type EvidenceAssessment = Omit<AssessmentResponse, "status"> & { status: string };

/** PROPOSED: backend-declared relationship between an evidence item and an assessment. */
export interface EvidenceRelation {
  evidenceId: string;
  relation: "supports" | "contradicts" | "explains" | "contextual";
  note: string;
}

/** One assessment inside a decision, with a display label. */
export interface AssessmentEntry {
  key: string;
  label: string;
  /** Candidate action this assessment concerns, when keyed by candidate. */
  actionId: string | null;
  assessment: EvidenceAssessment;
  relations: EvidenceRelation[];
  graph: EvidenceGraph | null;
}

/* ------------------------------------------------------------------ */
/* Observation reports                                                 */
/* ------------------------------------------------------------------ */

export type ObservationCategory = "possible_access_restriction" | "reported_clear";

export interface ObservationReportInput {
  scenarioId: string;
  candidateId: string;
  category: ObservationCategory;
  description: string;
  location: PointGeometry;
  /** ISO 8601 UTC, or null when the observer does not know. */
  observedAt: string | null;
  supportingInformation: string;
}

export interface ObservationReport {
  id: string;
  scenarioId: string;
  candidateId: string | null;
  category: ObservationCategory | string;
  description: string | null;
  supportingInformation: string | null;
  location: PointGeometry;
  observedAt: string | null;
  receivedAt: string;
  /** Backend status. "unverified_claim" until an assessment says otherwise. */
  status: string;
  synthetic: boolean;
  /** True when produced by the mock API rather than stored by a backend. */
  simulated: boolean;
}

/* ------------------------------------------------------------------ */
/* Decisions                                                           */
/* ------------------------------------------------------------------ */

export type DecisionStatus =
  | "conditional"
  | "human_review"
  | "insufficient_evidence"
  | (string & {});

export interface ExcludedAction {
  actionId: string;
  reason: string;
}

export interface DecisionResult {
  id: string;
  scenarioId: string;
  domain: Domain;
  supersedes: string | null;
  /** Actual time the backend stored the record. */
  recordedAt: string;
  /** Decision time being evaluated (exercise time for replays). */
  decisionTime: string;
  objective: string;
  status: DecisionStatus;
  proposedActionId: string | null;
  rationale: string;
  supportingEvidenceIds: string[];
  excludedActions: ExcludedAction[];
  constraints: string[];
  resources: string[];
  unresolvedUncertainties: string[];
  missingInformation: string[];
  reassessmentConditions: string[];
  policyId: string;
  policyVersion: string;
  candidates: CandidateAction[];
  assessments: AssessmentEntry[];
  reportIds: string[];
  /** All evidence considered (reports plus non-report evidence). */
  evidenceIds: string[];
  synthetic: boolean;
}

export interface DecisionHistoryEntry {
  decision: DecisionResult;
  previous: DecisionResult | null;
  addedEvidenceIds: string[];
  removedEvidenceIds: string[];
  statusChanged: boolean;
  actionChanged: boolean;
  reassessmentReason: string;
  /** "backend" when the API supplied a reason; "derived" when computed from the record diff. */
  reasonSource: "backend" | "derived";
}

/* ------------------------------------------------------------------ */
/* Reference data                                                      */
/* ------------------------------------------------------------------ */

export interface InfrastructureAsset {
  id: string;
  name: string;
  kind: string;
  operator: string | null;
  geometry: Geometry;
  origin: DataOrigin;
  classification: string;
  limitations: string[];
}

export interface ServiceLocation {
  id: string;
  name: string;
  category: string;
  locality: string;
  geometry: PointGeometry;
  origin: DataOrigin;
  role: string | null;
  /** Always "not_established" unless a backend asserts verified availability. */
  availability: "not_established" | "verified_available" | "verified_unavailable";
  coordinateQuality: "seeded" | "openstreetmap" | "approximate" | "unknown";
  sourceRef: string | null;
}

/* ------------------------------------------------------------------ */
/* Result wrappers                                                     */
/* ------------------------------------------------------------------ */

/** A resource that may be unavailable from the current backend without being an error. */
export type Availability<T> =
  | { state: "available"; data: T; retrievedAt: string }
  | { state: "not_provided"; reason: string };

export interface PartialList<T> {
  items: T[];
  /** Domains or sources that could not be loaded, with reasons. */
  unavailable: Array<{ source: string; reason: string }>;
}

export interface ApiCapabilities {
  /** Backend stores free-text description and supporting information on reports. */
  reportFreeText: boolean;
  /** Backend accepts photograph attachments. */
  reportPhotos: boolean;
  /** Backend lists decisions (otherwise history is reconstructed from known IDs). */
  decisionList: boolean;
  maritime: boolean;
}

export type DataMode = "mock" | "live";

export type HealthState =
  | { kind: "mock" }
  | { kind: "checking" }
  | { kind: "reachable"; contractVersion: string; checkedAt: string; latencyMs: number }
  | { kind: "unreachable"; checkedAt: string; reason: string };
