import { afterEach, describe, expect, it, vi } from "vitest";
import { HUMANITARIAN_SCENARIO_ID, LiveApi, MARITIME_SCENARIO_ID } from "./api";
import { ApiError } from "./errors";
import { fillPlaceholders, MockApi } from "./mockApi";
import { buildHistory, humanizeKey } from "./transforms";
import type { ObservationReportInput } from "../types/contracts";

declare const process: { env: Record<string, string | undefined> };

let counter = 0;
const mock = () =>
  new MockApi({ latencyMs: 0, persist: false, newId: () => `id-${++counter}`, now: () => new Date("2026-11-28T10:00:00Z") });

const restriction = (overrides: Partial<ObservationReportInput> = {}): ObservationReportInput => ({
  scenarioId: HUMANITARIAN_SCENARIO_ID,
  candidateId: "kilkenny-aid",
  category: "possible_access_restriction",
  description: "Water across carriageway",
  location: { type: "Point", coordinates: [-7.2521, 52.6541] },
  observedAt: "2026-01-28T12:04:00Z",
  supportingInformation: "",
  ...overrides,
});

describe("mock humanitarian workflow (replayed backend records)", () => {
  it("baseline shortlists Kilkenny conditionally with insufficient evidence on both corridors", async () => {
    const api = mock();
    const baseline = await api.evaluateDecision(HUMANITARIAN_SCENARIO_ID);
    expect(baseline.status).toBe("conditional");
    expect(baseline.proposedActionId).toBe("kilkenny-aid");
    expect(baseline.assessments.map((a) => a.assessment.status)).toEqual(["insufficient_evidence", "insufficient_evidence"]);
    expect(baseline.supersedes).toBeNull();
    expect(baseline.policyId).toBe("humanitarian-corridor-review");
  });

  it("a restriction report on Kilkenny moves the decision to human review with Carlow conditional", async () => {
    const api = mock();
    const baseline = await api.evaluateDecision(HUMANITARIAN_SCENARIO_ID);
    const report = await api.submitReport(restriction());
    expect(report.status).toBe("unverified_claim");
    expect(report.simulated).toBe(true);
    const updated = await api.reassessDecision(baseline.id, { reportIds: [report.id] });
    expect(updated.status).toBe("human_review");
    expect(updated.proposedActionId).toBe("carlow-relay");
    expect(updated.supersedes).toBe(baseline.id);
    expect(updated.supportingEvidenceIds).toEqual([report.id]);
    expect(updated.excludedActions.map((e) => e.actionId)).toEqual(["kilkenny-aid"]);
    const kilkenny = updated.assessments.find((a) => a.key === "kilkenny-aid")!;
    expect(kilkenny.assessment.findings[0].evidence_id).toBe(report.id);
    expect(JSON.stringify(updated)).not.toMatch(/\{\{/);
  });

  it("history derives the evidence change and the status change from the record diff", async () => {
    const api = mock();
    const baseline = await api.evaluateDecision(HUMANITARIAN_SCENARIO_ID);
    const report = await api.submitReport(restriction());
    await api.reassessDecision(baseline.id, { reportIds: [report.id] });
    const history = await api.listDecisionHistory();
    const latest = history.find((h) => h.previous);
    expect(latest?.addedEvidenceIds).toEqual([report.id]);
    expect(latest?.statusChanged).toBe(true);
    expect(latest?.actionChanged).toBe(true);
    expect(latest?.reasonSource).toBe("derived");
  });

  it("rejects observations after the exercise publication time like the backend", async () => {
    const api = mock();
    await expect(api.submitReport(restriction({ observedAt: "2026-01-28T12:30:00Z" }))).rejects.toMatchObject({ kind: "validation" });
  });

  it("refuses to invent an outcome for an unrecorded combination", async () => {
    const api = mock();
    const baseline = await api.evaluateDecision(HUMANITARIAN_SCENARIO_ID);
    const report = await api.submitReport(restriction({ candidateId: "carlow-relay", category: "reported_clear" }));
    await expect(api.reassessDecision(baseline.id, { reportIds: [report.id] })).rejects.toMatchObject({ kind: "mock_unscripted" });
  });

  it("returns 409 semantics when no new report is added", async () => {
    const api = mock();
    const baseline = await api.evaluateDecision(HUMANITARIAN_SCENARIO_ID);
    await expect(api.reassessDecision(baseline.id, { reportIds: [] })).rejects.toMatchObject({ kind: "conflict" });
  });
});

describe("mock maritime workflow (synthetic fixtures)", () => {
  it("holds the UAV survey until additional evidence localises a target", async () => {
    const api = mock();
    const first = await api.evaluateDecision(MARITIME_SCENARIO_ID);
    expect(first.domain).toBe("maritime");
    expect(first.status).toBe("human_review");
    expect(first.proposedActionId).toBe("analyst-review");
    expect(first.excludedActions.map((e) => e.actionId)).toContain("uav-survey");
    await expect(api.reassessDecision(first.id, { evidenceIds: [] })).rejects.toBeInstanceOf(ApiError);
    const added = await api.requestAdditionalEvidence(MARITIME_SCENARIO_ID);
    expect(added.map((e) => e.id)).toEqual(["mar-ev-ais-b", "mar-ev-operator-fault-loc"]);
    const second = await api.reassessDecision(first.id, { evidenceIds: added.map((e) => e.id) });
    expect(second.proposedActionId).toBe("uav-survey");
    expect(second.excludedActions.map((e) => e.actionId)).toContain("authority-referral");
    expect(second.supersedes).toBe(first.id);
    const ais = second.assessments.find((a) => a.key === "ais-continuity")!;
    expect(ais.label).toBe("AIS continuity");
    expect(ais.graph?.independence_status).toBe("shared_dependencies_detected");
    expect(ais.relations[0].relation).toBe("explains");
  });

  it("labels every maritime evidence item as synthetic", async () => {
    const api = mock();
    await api.requestAdditionalEvidence(MARITIME_SCENARIO_ID);
    const evidence = await api.listEvidence(MARITIME_SCENARIO_ID);
    expect(evidence.length).toBe(5);
    expect(evidence.every((e) => e.synthetic && e.origin === "synthetic")).toBe(true);
    const sar = evidence.find((e) => e.kind === "sar_vessel_detection")!;
    expect(Date.parse(sar.available_at!) - Date.parse(sar.observed_at!)).toBeGreaterThan(2 * 3600e3);
  });
});

describe("transforms", () => {
  it("humanizes assessment keys with acronyms", () => {
    expect(humanizeKey("radar-ais-correlation")).toBe("Radar AIS correlation");
  });

  it("fills only exact placeholders", () => {
    expect(fillPlaceholders({ a: "{{now}}", b: "x {{now}}", c: ["{{report:0}}"] }, { now: "T", "report:0": "R" })).toEqual({
      a: "T",
      b: "x {{now}}",
      c: ["R"],
    });
  });

  it("marks a reassessment whose parent is unknown", () => {
    const [entry] = buildHistory([
      { id: "b", supersedes: "a", recordedAt: "2026-01-01T00:00:00Z", evidenceIds: [], status: "x", proposedActionId: null } as never,
    ]);
    expect(entry.reassessmentReason).toMatch(/not available/);
  });

  it("labels AOIs as mapping scope, not hazard extent", async () => {
    const evidence = await mock().listEvidence(HUMANITARIAN_SCENARIO_ID);
    const aoi = evidence.filter((e) => e.kind === "copernicus_area_of_interest");
    expect(aoi.length).toBeGreaterThan(0);
    expect(aoi[0].limitations[0]).toMatch(/not a flood boundary/);
    expect(aoi[0].observed_at).toBeNull();
  });
});

describe("live client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reports unreachable without throwing on network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const health = await new LiveApi("http://127.0.0.1:1").checkHealth();
    expect(health.kind).toBe("unreachable");
  });

  it("returns partial scenario data when maritime endpoints are not provided", async () => {
    const scenario = (await import("../fixtures/humanitarian/scenario-emsr860.json")).scenario;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.endsWith("/v1/scenarios")
          ? new Response(JSON.stringify([scenario]), { status: 200 })
          : new Response(JSON.stringify({ detail: "Not Found" }), { status: 404 }),
      ),
    );
    const result = await new LiveApi("http://api").listScenarios();
    expect(result.items.map((s) => s.id)).toEqual([HUMANITARIAN_SCENARIO_ID]);
    expect(result.unavailable[0].source).toBe("Maritime incidents");
  });

  it("maps FastAPI validation errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ detail: [{ loc: ["body", "observed_at"], msg: "Input should have timezone info" }] }), { status: 422 }),
      ),
    );
    await expect(new LiveApi("http://api").submitReport(restriction())).rejects.toMatchObject({
      kind: "validation",
      details: ["observed_at: Input should have timezone info"],
    });
  });

  it("reports service locations as not provided when no reference API is configured", async () => {
    const result = await new LiveApi("http://api", null).listServiceLocations();
    expect(result.state).toBe("not_provided");
  });
});

/* Opt-in contract test against a running backend: CL_LIVE_API=http://127.0.0.1:8000 npm test */
const liveUrl = process.env.CL_LIVE_API;
describe.skipIf(!liveUrl)("live backend contract", () => {
  it("runs the evaluate → report → reassess workflow on the real API", async () => {
    // Node fetch sends no Origin header, which the backend's local-origin check accepts.
    const api = new LiveApi(liveUrl!, null);
    expect((await api.checkHealth()).kind).toBe("reachable");
    const baseline = await api.evaluateDecision(HUMANITARIAN_SCENARIO_ID);
    expect(baseline.status).toBe("conditional");
    const report = await api.submitReport(restriction());
    const updated = await api.reassessDecision(baseline.id, { reportIds: [report.id] });
    expect(updated.status).toBe("human_review");
    expect(updated.proposedActionId).toBe("carlow-relay");
    const fetched = await api.getDecision(updated.id);
    expect(fetched.supersedes).toBe(baseline.id);
  });
});
