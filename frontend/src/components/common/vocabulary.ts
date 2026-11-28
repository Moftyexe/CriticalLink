/**
 * Display vocabulary: maps backend status and reason codes to labels and colour tones.
 * Presentation only. Nothing here derives, ranks or changes an assessment.
 * EIP labels and explanations are reused from Todd's contract module.
 */
import { REASON_EXPLANATIONS, STATUS_META, type AssessmentStatus } from "@eip/types/contract";
import type { DataOrigin } from "../../types/contracts";
import { humanizeKey } from "../../services/transforms";

export type Tone = "teal" | "blue" | "orange" | "red" | "slate" | "violet";

export const DECISION_STATUS: Record<string, { label: string; tone: Tone; summary: string }> = {
  conditional: {
    label: "Conditional shortlist",
    tone: "teal",
    summary: "An option is shortlisted for verification. This does not authorise dispatch.",
  },
  human_review: {
    label: "Human review required",
    tone: "orange",
    summary: "At least one option is held for verification. A person must review before any action.",
  },
  insufficient_evidence: {
    label: "Insufficient evidence",
    tone: "slate",
    summary: "No comparable assessed option exists. The backend cannot recommend an action.",
  },
};

export function decisionStatus(status: string) {
  return DECISION_STATUS[status] ?? { label: humanizeKey(status), tone: "slate" as Tone, summary: "Status reported by the backend." };
}

const ASSESSMENT_TONES: Record<string, Tone> = {
  verification_required: "orange",
  potential_conflict: "orange",
  unresolved_discrepancy: "orange",
  spatial_temporal_coincidence: "orange",
  coincident: "orange",
  authentication_failed: "red",
  evidence_unsuitable: "red",
  discrepancy_explained: "blue",
  consistent: "blue",
  authenticated: "blue",
  no_mapped_overlap: "blue",
  contextual: "violet",
  contextual_support: "violet",
  contextual_neutral: "violet",
};

const ASSESSMENT_LABELS: Record<string, string> = {
  verification_required: "Verification required",
  clearance_unverified: "Clearance unverified",
  unresolved_discrepancy: "Unresolved discrepancy",
  discrepancy_explained: "Discrepancy explained",
  spatial_temporal_coincidence: "Spatial–temporal coincidence",
  coincident: "Coincident",
  consistent: "Consistent",
  contextual: "Contextual",
};

export function assessmentStatus(status: string): { label: string; tone: Tone } {
  const eip = STATUS_META[status as AssessmentStatus];
  return {
    label: ASSESSMENT_LABELS[status] ?? eip?.label ?? humanizeKey(status),
    tone: ASSESSMENT_TONES[status] ?? (eip?.tone === "conflict" ? "orange" : "slate"),
  };
}

/** CriticalLink and maritime-fixture reason codes, alongside the inherited EIP explanations. */
const CRITICALLINK_REASONS: Record<string, string> = {
  UNVERIFIED_RESTRICTION_REPORTED: "A synthetic participant reported a possible access restriction on this corridor. It has not been verified.",
  UNVERIFIED_CLEARANCE_REPORTED: "A synthetic participant reported this corridor clear. A clearance report does not establish safe passage.",
  CONTRADICTORY_UNVERIFIED_REPORTS: "Unverified reports for the same corridor disagree.",
  OUTSIDE_EXERCISE_OBSERVATION_WINDOW: "The report was observed at or before the baseline decision time, so it falls outside the exercise window.",
  UNKNOWN_REPORT_CATEGORY: "The report category is not recognised by the assessment policy.",
  AIS_RECEPTION_GAP_SINGLE_FEED: "One AIS feed has no messages for part of the window. A single feed cannot distinguish receiver coverage from transponder state.",
  SAR_DETECTION_WITHOUT_AIS_MATCH: "No AIS message was correlated with the radar detection within the correlation window. This does not establish intent.",
  NO_AIS_POSITION_WITHIN_CORRELATION_WINDOW: "This AIS feed has no position near the detection at acquisition time.",
  NO_MATCH_IN_SECOND_FEED: "A second AIS feed also has no position matching the detection.",
  NEAREST_AIS_POSITION_20_1_KM: "The nearest position in this feed is 20.1 km from the detection.",
  FAULT_NOT_LOCALISED: "The operator alarm does not locate the fault along the segment.",
  GAP_COVERED_BY_SECOND_FEED: "A second feed has positions for the interval missing from the first feed.",
  SHARED_TRANSPONDER_SOURCE: "Both AIS feeds relay the same transponder. They are not independent evidence of position.",
  DETECTION_WITHIN_2KM_OF_LOCALISED_FAULT: "The radar detection lies about 2 km from the operator-localised fault.",
  DETECTION_43_MIN_AFTER_ALARM: "The radar acquisition occurred 43 minutes after the operator alarm.",
  ALARM_PRECEDES_DETECTION: "The operator alarm was raised before the radar acquisition.",
  FAULT_LOCALISED_KM_38: "The operator localised the fault at km 38 ± 1.5 of the segment.",
};

export function reasonExplanation(code: string): string | null {
  return CRITICALLINK_REASONS[code] ?? REASON_EXPLANATIONS[code] ?? null;
}

export const ORIGIN_META: Record<DataOrigin, { label: string; description: string }> = {
  historical: { label: "Historical", description: "Genuine record of a past event. Not current conditions." },
  synthetic: { label: "Synthetic", description: "Authored exercise data. Not a genuine observation." },
  simulated: { label: "Simulated", description: "Planning construct for the exercise. Not a real facility or verified route." },
  reference: { label: "Reference", description: "Static reference location. Does not establish current availability." },
  live: { label: "Live", description: "Current operational data." },
};

export const AUTHENTICATION_META: Record<string, { label: string; tone: Tone; description: string }> = {
  verified: { label: "Verified", tone: "blue", description: "Source authentication was verified by the backend." },
  unknown: { label: "Not verified", tone: "slate", description: "Source identity and authenticity have not been verified." },
  failed: { label: "Failed", tone: "red", description: "Authentication failed. The engine excludes this evidence." },
};

export const RELATION_META: Record<string, { label: string; tone: Tone }> = {
  supports: { label: "Supports", tone: "blue" },
  explains: { label: "Explains", tone: "blue" },
  contradicts: { label: "Contradicts", tone: "orange" },
  contextual: { label: "Context", tone: "violet" },
};
