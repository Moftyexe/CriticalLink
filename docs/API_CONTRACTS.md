# API contracts

FastAPI runs at `http://127.0.0.1:8000`. See `/docs` and `/openapi.json` for typed requests and responses. The original EIP endpoints are preserved per [EIP CONTRACT.md](../vendor/eip/CONTRACT.md). Its legacy evidence store continues to return the configured bundle. Exercise reports are available separately; they are assessed by the decision workflow and do not enter the legacy global bundle.

| Method and path | Contract |
|---|---|
| GET /v1/scenarios | Array of replay scenario records |
| GET /v1/scenarios/{id} | Historical AOI FeatureCollection, source URL, catalogue activation date, unknown observation time, illustrative candidate lines and limitations |
| POST /v1/reports | Synthetic report with candidate ID, Point, category and nullable observed_at. Returns 201 and a stored unverified claim |
| GET /v1/reports | Array of local exercise reports |
| GET /v1/reports/{id} | Stored report by ID |
| POST /v1/decisions/evaluate | Starts a new replay lineage without reports and returns 201 |
| GET /v1/decisions/{id} | Decision inputs, EIP assessments, outcome, report IDs, actual recorded_at and nullable supersedes ID |
| POST /v1/decisions/{id}/reassess | Explicit report_ids list. Inherits parent report IDs, assesses at the later exercise time and returns a new immutable 201 record |

Unknown records return 404. Invalid input returns 422. Reassessing solely with previously included IDs returns 409. Reassessments can branch from an earlier record and carry no more than 20 distinct reports per lineage. Foreign browser origins are rejected on exercise writes with 403. These interfaces are local demo endpoints without user authentication and must stay on loopback.

```json
{
  "candidate_id": "kilkenny-aid",
  "observation": "possible_access_restriction",
  "location": {"type": "Point", "coordinates": [-7.2521, 52.6541]},
  "observed_at": "2026-01-28T12:04:00Z",
  "synthetic": true
}
```

The other category is `reported_clear`. GeoJSON positions use longitude, latitude. Naive timestamps are rejected. Missing observation time remains null in both report and Evidence. The connector's `available_at` is exercise time 12:05Z. `received_at` and EIP `retrieved_at` are actual process times. The baseline and reassessment occur at simulated decision times 12:00Z and 12:10Z. Historical timestamps in this contract are exercise times except for the official catalogue date. This report does not represent a genuine ground observation.

The outcome includes rationale, constraints in decision inputs, supporting evidence IDs, exclusions, unknowns, missing information, and reassessment conditions. `conditional` means shortlisted for verification. `human_review` means at least one candidate has been held for verification and may have a conditional alternative. `insufficient_evidence` is available when no comparable assessed option exists. EIP's per-candidate status independently reports insufficient evidence, including at baseline. None of these statuses authorizes dispatch.

