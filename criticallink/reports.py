"""Synthetic report intake and EIP connector for the historical exercise."""
from datetime import datetime
from typing import Literal

from connectors.base import ConnectorMetadata
from core.models import AwareUtcDatetime, Evidence, SourceProvenance
from core.spatial import PointGeometry
from pydantic import BaseModel, ConfigDict


BASELINE_TIME = datetime.fromisoformat("2026-01-28T12:00:00+00:00")
REPORT_AVAILABLE = datetime.fromisoformat("2026-01-28T12:05:00+00:00")
REASSESS_TIME = datetime.fromisoformat("2026-01-28T12:10:00+00:00")


class ReportSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    candidate_id: str
    observation: Literal["possible_access_restriction", "reported_clear"]
    location: PointGeometry
    observed_at: AwareUtcDatetime | None = None
    synthetic: Literal[True]


class Report(ReportSubmission):
    id: str
    incident_id: str
    received_at: AwareUtcDatetime
    status: Literal["unverified_claim"] = "unverified_claim"


class ReportConnector:
    metadata = ConnectorMetadata(
        connector_id="criticallink-exercise-report",
        source_name="CriticalLink synthetic exercise participant",
        publishing_organisation=None,
        produced_evidence_kinds=["simulated_access_report"],
    )

    def __init__(self, reports: list[Report]):
        self.reports = reports

    def load_evidence(self) -> list[Evidence]:
        return [
            Evidence(
                id=report.id, source=self.metadata.connector_id,
                kind="simulated_access_report", geometry=report.location,
                observed_at=report.observed_at, available_at=REPORT_AVAILABLE,
                retrieved_at=report.received_at, authentication="unknown", synthetic=True,
                attributes={"incident_id": report.incident_id,
                            "candidate_id": report.candidate_id,
                            "observation": report.observation},
                provenance=SourceProvenance(original_source="exercise-participant-unverified"),
                limitations=["Synthetic scenario availability clock. Report association and access are unverified."],
            )
            for report in self.reports
        ]

