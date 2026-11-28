from fastapi.testclient import TestClient
import pytest

from criticallink.app import create_criticallink_app
from criticallink.reports import Report, ReportConnector, REPORT_AVAILABLE


@pytest.fixture
def client(tmp_path):
    with TestClient(create_criticallink_app(tmp_path / "demo.sqlite3"),
                    base_url="http://localhost") as client:
        yield client


def report_payload(**changes):
    return {
        "candidate_id": "kilkenny-aid",
        "observation": "possible_access_restriction",
        "location": {"type": "Point", "coordinates": [-7.2521, 52.6541]},
        "observed_at": "2026-01-28T12:04:00Z",
        "synthetic": True,
        **changes,
    }


def test_reference_and_existing_api(client):
    assert client.get("/health").json()["contract_version"] == "0.1"
    assert client.get("/v1/evidence").status_code == 200
    assert client.get("/v1/policies").status_code == 200
    scenario = client.get("/v1/scenarios/emsr860-leinster-replay").json()
    assert scenario["observed_at"] is None
    assert scenario["reference_classification"] == "historical_copernicus_area_of_interest"
    assert {feature["id"] for feature in scenario["aois"]["features"]} == {
        "EMSR860/AOI01", "EMSR860/AOI02"
    }
    assert scenario["candidates"][0]["geometry"]["coordinates"][0] == [-7.2521, 52.6541]


@pytest.mark.parametrize("changes", [
    {"synthetic": False}, {"candidate_id": "invalid"},
    {"location": {"type": "Point", "coordinates": [52, -100]}},
    {"observed_at": "2026-01-28T12:04:00"},
    {"observed_at": "2026-01-28T12:06:00Z"},
])
def test_invalid_reports(client, changes):
    assert client.post("/v1/reports", json=report_payload(**changes)).status_code == 422


def test_demo_rejects_foreign_browser_origin(client):
    response = client.post("/v1/decisions/evaluate", headers={"Origin": "https://example.org"})
    assert response.status_code == 403


def test_decision_reassessment_contract(client):
    initial = client.post("/v1/decisions/evaluate")
    assert initial.status_code == 201
    baseline = initial.json()
    assert baseline["outcome"]["status"] == "conditional"
    assert baseline["outcome"]["proposed_action_id"] == "kilkenny-aid"
    assert baseline["inputs"]["assessments"]["kilkenny-aid"]["status"] == "insufficient_evidence"
    submitted = client.post("/v1/reports", json=report_payload())
    assert submitted.status_code == 201
    report = Report.model_validate(submitted.json())
    assert report.status == "unverified_claim"
    evidence, = ReportConnector([report]).load_evidence()
    assert evidence.synthetic and evidence.authentication == "unknown"
    assert evidence.available_at == REPORT_AVAILABLE
    assert evidence.retrieved_at == report.received_at
    assert client.get(f"/v1/reports/{report.id}").json() == submitted.json()
    assert len(client.get("/v1/reports").json()) == 1
    result = client.post(f"/v1/decisions/{baseline['id']}/reassess",
                         json={"report_ids": [report.id]})
    assert result.status_code == 201
    updated = result.json()
    assert updated["supersedes"] == baseline["id"]
    assert updated["outcome"]["status"] == "human_review"
    assert updated["outcome"]["proposed_action_id"] == "carlow-relay"
    assert updated["outcome"]["supporting_evidence_ids"] == [report.id]
    assert "kilkenny-aid" in updated["outcome"]["excluded_actions"]
    assert client.get(f"/v1/decisions/{baseline['id']}").json() == baseline
    assert client.get(f"/v1/decisions/{updated['id']}").json() == updated
    assert client.post(f"/v1/decisions/{updated['id']}/reassess",
                       json={"report_ids": [report.id]}).status_code == 409


def test_unknown_stale_and_contradictory_observations(client):
    baseline_id = client.post("/v1/decisions/evaluate").json()["id"]
    ids = [
        client.post("/v1/reports", json=report_payload(**changes)).json()["id"]
        for changes in [{"observed_at": None}, {"observed_at": "2026-01-27T12:00:00Z"},
                        {}, {"observation": "reported_clear"}]
    ]
    path = f"/v1/decisions/{baseline_id}/reassess"
    uncertain = client.post(path, json={"report_ids": ids[:2]}).json()
    assert uncertain["outcome"]["proposed_action_id"] == "kilkenny-aid"
    assert "OBSERVATION_TIME_UNKNOWN" in uncertain["inputs"]["assessments"]["kilkenny-aid"]["reasons"]
    assert "OUTSIDE_EXERCISE_OBSERVATION_WINDOW" in uncertain["inputs"]["assessments"]["kilkenny-aid"]["reasons"]
    disputed = client.post(path, json={"report_ids": ids[2:]}).json()
    finding = disputed["inputs"]["assessments"]["kilkenny-aid"]
    assert "CONTRADICTORY_UNVERIFIED_REPORTS" in finding["reasons"]
    assert disputed["outcome"]["status"] == "human_review"


def test_both_candidates_need_verification(client):
    baseline_id = client.post("/v1/decisions/evaluate").json()["id"]
    ids = [
        client.post("/v1/reports", json=report_payload(candidate_id=candidate)).json()["id"]
        for candidate in ["kilkenny-aid", "carlow-relay"]
    ]
    outcome = client.post(f"/v1/decisions/{baseline_id}/reassess",
                          json={"report_ids": ids}).json()["outcome"]
    assert outcome["status"] == "human_review"
    assert outcome["proposed_action_id"] is None

