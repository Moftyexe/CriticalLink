import type { AssessmentResponse, Evidence } from "../types/contract.ts";
import type { EvidenceReference, ExposureStatus } from "./types.ts";

type EvidenceMetadata = Pick<Evidence, "id" | "observed_at" | "available_at" |
  "retrieved_at" | "limitations" | "synthetic">;

/** The caller binds a road assessment to the assessed edge and snapshot. */
export function adaptEipAssessment(
  assessment?: AssessmentResponse | null,
  evidence: readonly EvidenceMetadata[] = [],
  assessedAtHeader?: string,
) {
  const exposure: ExposureStatus = assessment?.status === "potential_conflict"
    ? "OBSERVED_EXPOSURE"
    : assessment?.status === "no_mapped_overlap" ? "NO_MAPPED_OVERLAP" : "UNKNOWN";
  const records = new Map(evidence.map(item => [item.id, item]));
  const ids = new Set([
    ...(assessment?.evidence_ids ?? []),
    ...(assessment?.findings.map(finding => finding.evidence_id) ?? []),
  ]);
  const references: EvidenceReference[] = Array.from(ids, id => {
    const item = records.get(id);
    return {
      id,
      observedAt: item?.observed_at ?? null,
      availableAt: item?.available_at,
      retrievedAt: item?.retrieved_at,
      limitations: item?.limitations && [...item.limitations],
      synthetic: item?.synthetic,
    };
  });
  return { exposure, evidence: references, assessment, assessedAtHeader };
}
