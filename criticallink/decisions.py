"""Shared decision contract. Domain policies implement action evaluation."""
from typing import Literal, Protocol

from pydantic import BaseModel, Field, JsonValue
from core.models import AssessmentResponse, AwareUtcDatetime
from core.spatial import GeoJSONGeometry


class Candidate(BaseModel):
    id: str
    name: str
    geometry: GeoJSONGeometry | None = None
    attributes: dict[str, JsonValue] = Field(default_factory=dict)


class DecisionInput(BaseModel):
    incident_id: str
    objective: str
    decision_time: AwareUtcDatetime
    candidates: list[Candidate]
    assessments: dict[str, AssessmentResponse]
    resources: list[str] = Field(default_factory=list)
    constraints: list[str]
    policy_id: str
    policy_version: str


class DecisionOutcome(BaseModel):
    status: Literal["conditional", "human_review", "insufficient_evidence"]
    proposed_action_id: str | None
    supporting_evidence_ids: list[str]
    excluded_actions: dict[str, str]
    unresolved_uncertainties: list[str]
    missing_information: list[str]
    reassessment_conditions: list[str]
    rationale: str


class DecisionRecord(BaseModel):
    id: str
    supersedes: str | None
    recorded_at: AwareUtcDatetime
    inputs: DecisionInput
    outcome: DecisionOutcome
    report_ids: list[str]


class DecisionPolicy(Protocol):
    id: str
    version: str

    def evaluate(self, inputs: DecisionInput) -> DecisionOutcome: ...

