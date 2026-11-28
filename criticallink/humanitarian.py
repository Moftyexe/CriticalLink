"""Humanitarian exercise policies for assessment and candidate selection."""
from core.models import ClaimRequest, Evidence, EvidenceFinding, PolicySpec
from core.policy import (
    AssessmentContext, ClaimValidationError, EvidenceContext, PolicyDecision,
)
from core.models import IndependenceSummary

from .decisions import DecisionInput, DecisionOutcome
from .reports import BASELINE_TIME


class AccessReportAssessment:
    spec = PolicySpec(
        policy_id="exercise-access-report",
        policy_version="exercise-access-report-1",
        name="Exercise access report review",
        description="Assess whether a simulated corridor report requires verification.",
        supported_claim_types=["exercise_corridor_access"],
        required_evidence_kinds=["simulated_access_report"],
        known_limitations=["Unverified reports cannot establish closure or safe passage."],
    )

    def validate_claim(self, claim: ClaimRequest) -> None:
        if not claim.synthetic or not all(
            isinstance(claim.attributes.get(key), str) and claim.attributes[key]
            for key in ("incident_id", "candidate_id")
        ):
            raise ClaimValidationError("Synthetic claim requires incident_id and candidate_id.")

    def is_evidence_relevant(self, claim: ClaimRequest, evidence: Evidence) -> bool:
        return (
            evidence.kind == "simulated_access_report" and evidence.synthetic
            and all(evidence.attributes.get(key) == claim.attributes[key]
                    for key in ("incident_id", "candidate_id"))
        )

    def evaluate_evidence(self, claim: ClaimRequest, evidence: Evidence,
                          context: EvidenceContext) -> EvidenceFinding:
        if evidence.observed_at is None:
            status, reason = "insufficient_evidence", "OBSERVATION_TIME_UNKNOWN"
        elif evidence.observed_at <= BASELINE_TIME:
            status, reason = "insufficient_evidence", "OUTSIDE_EXERCISE_OBSERVATION_WINDOW"
        elif evidence.attributes.get("observation") == "possible_access_restriction":
            status, reason = "verification_required", "UNVERIFIED_RESTRICTION_REPORTED"
        elif evidence.attributes.get("observation") == "reported_clear":
            status, reason = "clearance_unverified", "UNVERIFIED_CLEARANCE_REPORTED"
        else:
            status, reason = "insufficient_evidence", "UNKNOWN_REPORT_CATEGORY"
        return EvidenceFinding(evidence_id=evidence.id, status=status,
                               age_hours=context.temporal.age_hours, reasons=[reason])

    def aggregate(self, claim: ClaimRequest, findings: list[EvidenceFinding],
                  evidence_items: list[Evidence], independence: IndependenceSummary,
                  context: AssessmentContext) -> PolicyDecision:
        statuses = {finding.status for finding in findings}
        reasons = list(dict.fromkeys(reason for finding in findings for reason in finding.reasons))
        if {"verification_required", "clearance_unverified"} <= statuses:
            reasons.append("CONTRADICTORY_UNVERIFIED_REPORTS")
        return PolicyDecision(
            "verification_required" if "verification_required" in statuses else "insufficient_evidence",
            reasons, self.spec.known_limitations,
        )


class HumanitarianStagingPolicy:
    id = "humanitarian-corridor-review"
    version = "1"

    def evaluate(self, inputs: DecisionInput) -> DecisionOutcome:
        def priority(action):
            value = action.attributes.get("staging_priority")
            return value if type(value) is int and value > 0 else float("inf"), action.id

        ranked = sorted(inputs.candidates, key=priority)
        excluded = {
            action.id: "Hold from shortlist pending verification of an unverified restriction."
            for action in ranked if action.id in inputs.assessments
            and inputs.assessments[action.id].status == "verification_required"
        }
        option = next(
            (action for action in ranked if action.id in inputs.assessments and action.id not in excluded),
            None,
        )
        return DecisionOutcome(
            status="human_review" if excluded else "conditional" if option else "insufficient_evidence",
            proposed_action_id=option.id if option else None,
            supporting_evidence_ids=sorted({
                evidence_id for assessment in inputs.assessments.values()
                for evidence_id in assessment.evidence_ids
            }),
            excluded_actions=excluded,
            unresolved_uncertainties=["Physical accessibility remains unknown for every corridor."],
            missing_information=["Authoritative access status", "Navigable road geometry",
                                 "Confirmed staging capacity"],
            reassessment_conditions=["Receive verified access information or updated exercise reports."],
            rationale=("Compare alternatives in staging-priority order. Withhold candidates with a "
                       "restriction requiring verification. Any shortlisted option requires human review."),
        )

