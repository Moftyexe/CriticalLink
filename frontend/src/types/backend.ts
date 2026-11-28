/**
 * Wire DTOs for the CriticalLink FastAPI backend (criticallink/*.py).
 *
 * These mirror the backend's Pydantic models as of commit 57247de and are used ONLY inside
 * src/services. UI components consume the domain contracts in ./contracts.ts instead.
 * Maritime and list endpoints marked PROPOSED are not implemented by the backend yet.
 */
import type { FeatureCollection } from "geojson";
import type {
  EvidenceGraph,
  LineStringGeometry,
  PointGeometry,
} from "@eip/types/contract";
import type { Evidence as EipEvidence } from "@eip/types/contract";
import type { EvidenceAssessment } from "./contracts";

/** criticallink/decisions.py::Candidate */
export interface WireCandidate {
  id: string;
  name: string;
  geometry: LineStringGeometry | PointGeometry | null;
  attributes: Record<string, unknown>;
}

/** criticallink/reference.py::Scenario */
export interface WireScenario {
  id: string;
  title: string;
  source_url: string;
  catalogue_activation_date: string;
  observed_at: null;
  reference_classification: string;
  aois: FeatureCollection;
  candidates: WireCandidate[];
  limitations: string[];
}

/** criticallink/reports.py::ReportSubmission */
export interface WireReportSubmission {
  candidate_id: string;
  observation: "possible_access_restriction" | "reported_clear";
  location: PointGeometry;
  observed_at: string | null;
  synthetic: true;
}

/** criticallink/reports.py::Report */
export interface WireReport extends WireReportSubmission {
  id: string;
  incident_id: string;
  received_at: string;
  status: "unverified_claim" | string;
}

/** criticallink/decisions.py::DecisionInput */
export interface WireDecisionInput {
  incident_id: string;
  objective: string;
  decision_time: string;
  candidates: WireCandidate[];
  assessments: Record<string, EvidenceAssessment>;
  resources: string[];
  constraints: string[];
  policy_id: string;
  policy_version: string;
}

/** criticallink/decisions.py::DecisionOutcome */
export interface WireDecisionOutcome {
  status: "conditional" | "human_review" | "insufficient_evidence" | string;
  proposed_action_id: string | null;
  supporting_evidence_ids: string[];
  excluded_actions: Record<string, string>;
  unresolved_uncertainties: string[];
  missing_information: string[];
  reassessment_conditions: string[];
  rationale: string;
}

/** criticallink/decisions.py::DecisionRecord */
export interface WireDecisionRecord {
  id: string;
  supersedes: string | null;
  recorded_at: string;
  inputs: WireDecisionInput;
  outcome: WireDecisionOutcome;
  report_ids: string[];
  /** PROPOSED (maritime): evidence considered when the record is not report-driven. */
  evidence_ids?: string[];
}

/* ---------- PROPOSED maritime endpoints (not implemented by the backend) ---------- */

export interface WireMaritimeEvidence extends EipEvidence {
  title: string;
  source_type: string;
  origin: string;
}

export interface WireEvidenceRelation {
  evidence_id: string;
  relation: "supports" | "contradicts" | "explains" | "contextual";
  note: string;
}

export interface WireMaritimeIncident {
  scenario: {
    id: string;
    domain: "maritime";
    title: string;
    summary: string;
    region: string;
    classification: string;
    incident_date: string;
    source_label: string;
    review_area: FeatureCollection;
    infrastructure: Array<{
      id: string;
      name: string;
      kind: string;
      operator: string | null;
      geometry: LineStringGeometry | PointGeometry;
      length_km?: number;
      classification: string;
      limitations: string[];
    }>;
    candidates: Array<{ id: string; name: string; kind: string; description: string }>;
    limitations: string[];
  };
  evidence: WireMaritimeEvidence[];
  decisions: WireDecisionRecord[];
  /** Per decision ID, per assessment key. */
  relations: Record<string, Record<string, WireEvidenceRelation[]>>;
  graphs: Record<string, Record<string, EvidenceGraph>>;
}

/** Legacy PostgREST views (docker/init/004 and 007). */
export interface WireServiceMapRow {
  id: number;
  name: string;
  category: string;
  city: string;
  latitude: number;
  longitude: number;
}

export interface WireSupportSimulationRow {
  id: number;
  name: string;
  county: string;
  role: string;
  scenario: string;
  latitude: number;
  longitude: number;
}
