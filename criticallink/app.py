"""Compose CriticalLink routes into Todd's original FastAPI application."""
import os
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from api.main import create_app
from core.engine import AssessmentEngine
from core.models import ClaimRequest
from fastapi import Depends, HTTPException, Request
from policies import build_default_registry
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .decisions import DecisionInput, DecisionPolicy, DecisionRecord
from .humanitarian import AccessReportAssessment, HumanitarianStagingPolicy
from .reference import ROOT, Scenario, load_scenario
from .reports import (
    BASELINE_TIME, REASSESS_TIME, REPORT_AVAILABLE, Report, ReportConnector, ReportSubmission,
)
from .repository import DemoRepository


class Reassessment(BaseModel):
    model_config = ConfigDict(extra="forbid")

    report_ids: list[str] = Field(min_length=1, max_length=20)


def require_local_browser(request: Request) -> None:
    origin = request.headers.get("origin")
    if origin is not None and origin not in {
        "http://127.0.0.1:5173", "http://localhost:5173",
        "http://127.0.0.1:8000", "http://localhost:8000",
    }:
        raise HTTPException(403, "Exercise writes require a local browser origin")


def create_criticallink_app(state_path: Path | None = None):
    registry = build_default_registry()
    registry.register(AccessReportAssessment())
    application = create_app(registry=registry)
    application.title = "CriticalLink"
    application.add_middleware(TrustedHostMiddleware,
                               allowed_hosts=["localhost", "127.0.0.1"])
    engine = AssessmentEngine(registry)
    policy: DecisionPolicy = HumanitarianStagingPolicy()
    scenario = load_scenario()
    repository = DemoRepository(state_path or Path(os.environ.get(
        "CRITICALLINK_STATE_PATH", str(ROOT / ".criticallink" / "demo.sqlite3")
    )))

    def read(kind, id, model):
        payload = repository.get(kind, id)
        if payload is None:
            raise HTTPException(404, f"{kind.title()} not found")
        return model.model_validate_json(payload)

    @application.get("/v1/scenarios", response_model=list[Scenario])
    def scenarios():
        return [scenario]

    @application.get("/v1/scenarios/{scenario_id}", response_model=Scenario)
    def scenario_details(scenario_id: str):
        if scenario_id != scenario.id:
            raise HTTPException(404, "Scenario not found")
        return scenario

    @application.post("/v1/reports", response_model=Report, status_code=201,
                      dependencies=[Depends(require_local_browser)])
    def submit_report(submission: ReportSubmission):
        if submission.candidate_id not in {candidate.id for candidate in scenario.candidates}:
            raise HTTPException(422, "Unknown candidate")
        if submission.observed_at is not None and submission.observed_at > REPORT_AVAILABLE:
            raise HTTPException(422, "Observation must precede or equal exercise publication time")
        report = Report(**submission.model_dump(), id=str(uuid4()), incident_id=scenario.id,
                        received_at=datetime.now(timezone.utc))
        repository.append("report", report.id, report.model_dump_json())
        return report

    @application.get("/v1/reports", response_model=list[Report])
    def reports():
        return [Report.model_validate_json(row) for row in repository.list("report")]

    @application.get("/v1/reports/{report_id}", response_model=Report)
    def get_report(report_id: str):
        return read("report", report_id, Report)

    def evaluate(reports: list[Report], previous_id: str | None = None):
        decision_time = REASSESS_TIME if previous_id else BASELINE_TIME
        evidence = ReportConnector(reports).load_evidence()
        recorded_at = datetime.now(timezone.utc)
        assessments = {
            candidate.id: engine.assess(ClaimRequest(
                claim_id=f"{scenario.id}:{candidate.id}",
                claim_type="exercise_corridor_access",
                geometry=candidate.geometry,
                source_label="CriticalLink synthetic exercise for historical EMSR860",
                synthetic=True, claimed_at=decision_time,
                assessment_mode="decision_time", decision_time=decision_time,
                attributes={"incident_id": scenario.id, "candidate_id": candidate.id},
            ), evidence, assessed_at=recorded_at)
            for candidate in scenario.candidates
        }
        inputs = DecisionInput(
            incident_id=scenario.id, objective="Shortlist a supply-staging corridor for verification",
            decision_time=decision_time, candidates=scenario.candidates, assessments=assessments,
            resources=["Simulated staging hubs in Kilkenny and Carlow"],
            constraints=["Exercise staging priority orders candidate corridors.",
                         "Unverified restriction reports require human verification.",
                         "No dispatch is authorised by this exercise."],
            policy_id=policy.id, policy_version=policy.version,
        )
        record = DecisionRecord(id=str(uuid4()), supersedes=previous_id, recorded_at=recorded_at, inputs=inputs,
                                outcome=policy.evaluate(inputs),
                                report_ids=[report.id for report in reports])
        repository.append("decision", record.id, record.model_dump_json())
        return record

    @application.post("/v1/decisions/evaluate", response_model=DecisionRecord, status_code=201,
                      dependencies=[Depends(require_local_browser)])
    def initial_decision():
        return evaluate([])

    @application.get("/v1/decisions/{decision_id}", response_model=DecisionRecord)
    def decision(decision_id: str):
        return read("decision", decision_id, DecisionRecord)

    @application.post("/v1/decisions/{decision_id}/reassess",
                      response_model=DecisionRecord, status_code=201,
                      dependencies=[Depends(require_local_browser)])
    def reassess(decision_id: str, submission: Reassessment):
        previous = read("decision", decision_id, DecisionRecord)
        ids = list(dict.fromkeys(previous.report_ids + submission.report_ids))
        if len(ids) > 20:
            raise HTTPException(422, "Exercise allows up to 20 reports per decision lineage")
        if ids == previous.report_ids:
            raise HTTPException(409, "Add at least one new report to reassess")
        return evaluate([read("report", id, Report) for id in ids], decision_id)

    return application


app = create_criticallink_app()

