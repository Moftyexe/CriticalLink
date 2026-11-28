/**
 * Mock demonstration API. Implements CriticalLinkApi entirely in the browser.
 *
 * This is NOT a decision engine. Humanitarian outcomes are backend responses recorded from
 * criticallink/app.py and replayed by matching the submitted report combination. Maritime outcomes
 * are hand-authored synthetic fixtures. Any input without a recording is rejected with
 * `mock_unscripted` rather than invented.
 */
import type { EvidenceGraph } from "@eip/types/contract";
import outcomes from "../fixtures/humanitarian/decision-outcomes.json";
import scenarioFixture from "../fixtures/humanitarian/scenario-emsr860.json";
import servicesFixture from "../fixtures/humanitarian/services-emsr860.json";
import maritimeFixture from "../fixtures/maritime/incident-celtic-sea.json";
import type {
  WireDecisionRecord,
  WireEvidenceRelation,
  WireMaritimeIncident,
  WireReport,
  WireScenario,
} from "../types/backend";
import type {
  ApiCapabilities,
  Availability,
  DecisionHistoryEntry,
  DecisionResult,
  Evidence,
  HealthState,
  ObservationReport,
  ObservationReportInput,
  PartialList,
  Scenario,
  ScenarioSummary,
  ServiceLocation,
} from "../types/contracts";
import {
  HUMANITARIAN_SCENARIO_ID,
  MARITIME_SCENARIO_ID,
  summary,
  toSubmission,
  type CriticalLinkApi,
  type ReassessmentChange,
} from "./api";
import { EMSR860_EXERCISE_CLOCK } from "./config";
import { ApiError } from "./errors";
import {
  aoiReferenceEvidence,
  buildHistory,
  reportEvidence,
  toDecision,
  toHumanitarianScenario,
  toMaritimeEvidence,
  toMaritimeScenario,
  toReport,
} from "./transforms";

type Scripted = { reports: string[][]; record: unknown };

interface MockState {
  reports: Array<WireReport & { description?: string; supporting_information?: string }>;
  decisions: Array<{ domain: "humanitarian" | "maritime"; record: WireDecisionRecord; fixtureId?: string }>;
  maritimeAdditionalEvidence: boolean;
}

const STATE_KEY = "criticallink.mock.state.v1";
const emptyState = (): MockState => ({ reports: [], decisions: [], maritimeAdditionalEvidence: false });

export interface MockOptions {
  /** Simulated latency in ms; 0 in tests. */
  latencyMs?: number;
  persist?: boolean;
  now?: () => Date;
  newId?: () => string;
}

function defaultId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `mock-${Math.random().toString(16).slice(2)}-${Date.now().toString(16)}`;
}

/** Replace {{now}}, {{report:i}}, {{decision:self}}, {{decision:parent}} placeholders. */
export function fillPlaceholders<T>(template: T, values: Record<string, string | null>): T {
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]));
    }
    if (typeof value === "string") {
      const exact = value.match(/^\{\{([^}]+)\}\}$/);
      if (exact) return exact[1] in values ? values[exact[1]] : value;
    }
    return value;
  };
  return walk(template) as T;
}

const maritime = maritimeFixture as unknown as {
  scenario: WireMaritimeIncident["scenario"];
  evidence_initial: WireMaritimeIncident["evidence"];
  evidence_additional: WireMaritimeIncident["evidence"];
  decisions: WireDecisionRecord[];
  relations: Record<string, Record<string, WireEvidenceRelation[]>>;
  graphs: Record<string, Record<string, EvidenceGraph>>;
};

export class MockApi implements CriticalLinkApi {
  readonly mode = "mock" as const;
  readonly baseUrl = null;
  readonly capabilities: ApiCapabilities = {
    reportFreeText: true, // PROPOSED fields, accepted by the mock only
    reportPhotos: false,
    decisionList: true,
    maritime: true,
  };
  private state: MockState;
  private latency: number;
  private persist: boolean;
  private now: () => Date;
  private newId: () => string;

  constructor(options: MockOptions = {}) {
    this.latency = options.latencyMs ?? 350;
    this.persist = options.persist ?? true;
    this.now = options.now ?? (() => new Date());
    this.newId = options.newId ?? defaultId;
    this.state = this.load();
  }

  private load(): MockState {
    if (!this.persist) return emptyState();
    try {
      const raw = localStorage.getItem(STATE_KEY);
      return raw ? { ...emptyState(), ...(JSON.parse(raw) as MockState) } : emptyState();
    } catch {
      return emptyState();
    }
  }

  private save() {
    if (!this.persist) return;
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(this.state));
    } catch {
      /* state stays in memory */
    }
  }

  private async delay<T>(value: () => T): Promise<T> {
    if (this.latency) await new Promise((r) => setTimeout(r, this.latency * (0.6 + Math.random() * 0.8)));
    return value();
  }

  reset() {
    this.state = emptyState();
    this.save();
  }

  private humanitarianScenario(): Scenario {
    return toHumanitarianScenario((scenarioFixture as { scenario: WireScenario }).scenario, EMSR860_EXERCISE_CLOCK);
  }

  private maritimeScenario(): Scenario {
    return toMaritimeScenario(maritime.scenario);
  }

  checkHealth(): Promise<HealthState> {
    return Promise.resolve({ kind: "mock" });
  }

  listScenarios(): Promise<PartialList<ScenarioSummary>> {
    return this.delay(() => ({
      items: [summary(this.humanitarianScenario()), summary(this.maritimeScenario())],
      unavailable: [],
    }));
  }

  getScenario(id: string): Promise<Scenario> {
    return this.delay(() => {
      if (id === HUMANITARIAN_SCENARIO_ID) return this.humanitarianScenario();
      if (id === MARITIME_SCENARIO_ID) return this.maritimeScenario();
      throw new ApiError("not_found", "Scenario not found", 404);
    });
  }

  listEvidence(scenarioId: string): Promise<Evidence[]> {
    return this.delay(() => {
      if (scenarioId === MARITIME_SCENARIO_ID) {
        const wire = [...maritime.evidence_initial, ...(this.state.maritimeAdditionalEvidence ? maritime.evidence_additional : [])];
        return wire.map((e) => toMaritimeEvidence(e, scenarioId));
      }
      const scenario = this.humanitarianScenario();
      return [
        ...aoiReferenceEvidence(scenario, this.now().toISOString()),
        ...this.reportsFor(scenarioId).map((r) => reportEvidence(r, scenario)),
      ];
    });
  }

  listServiceLocations(scenarioId: string): Promise<Availability<ServiceLocation[]>> {
    return this.delay(() => {
      if (scenarioId !== HUMANITARIAN_SCENARIO_ID) return { state: "not_provided", reason: "No service locations for this scenario." } as const;
      const hubs = servicesFixture.simulated_hubs.map(
        (h): ServiceLocation => ({
          id: h.id,
          name: h.name,
          category: "Simulated planning hub",
          locality: h.locality,
          geometry: { type: "Point", coordinates: h.coordinates },
          origin: "simulated",
          role: h.role,
          availability: "not_established",
          coordinateQuality: "seeded",
          sourceRef: h.source_ref,
        }),
      );
      const services = servicesFixture.reference_services.map(
        (s): ServiceLocation => ({
          id: s.id,
          name: s.name,
          category: s.category,
          locality: s.locality,
          geometry: { type: "Point", coordinates: s.coordinates },
          origin: "reference",
          role: null,
          availability: "not_established",
          coordinateQuality: s.coordinate_quality === "approximate" ? "approximate" : "seeded",
          sourceRef: s.source_ref,
        }),
      );
      return { state: "available", data: [...hubs, ...services], retrievedAt: this.now().toISOString() } as const;
    });
  }

  private reportsFor(scenarioId: string): ObservationReport[] {
    return this.state.reports
      .filter((r) => r.incident_id === scenarioId)
      .map((r) => toReport(r, { description: r.description, supportingInformation: r.supporting_information }, true));
  }

  listReports(scenarioId: string): Promise<ObservationReport[]> {
    return this.delay(() => this.reportsFor(scenarioId));
  }

  submitReport(input: ObservationReportInput): Promise<ObservationReport> {
    return this.delay(() => {
      const scenario = this.humanitarianScenario();
      if (input.scenarioId !== scenario.id) throw new ApiError("not_found", "Scenario not found", 404);
      if (!scenario.candidates.some((c) => c.id === input.candidateId)) throw new ApiError("validation", "Unknown candidate", 422);
      // Same acceptance rule the backend applies (criticallink/app.py::submit_report).
      if (input.observedAt && Date.parse(input.observedAt) > Date.parse(EMSR860_EXERCISE_CLOCK.reportWindowEnd)) {
        throw new ApiError("validation", "Observation must precede or equal exercise publication time", 422);
      }
      const wire: MockState["reports"][number] = {
        ...toSubmission(input),
        id: this.newId(),
        incident_id: scenario.id,
        received_at: this.now().toISOString(),
        status: "unverified_claim",
        description: input.description || undefined,
        supporting_information: input.supportingInformation || undefined,
      };
      this.state.reports.push(wire);
      this.save();
      return toReport(wire, { description: wire.description, supportingInformation: wire.supporting_information }, true);
    });
  }

  private store(domain: "humanitarian" | "maritime", record: WireDecisionRecord, fixtureId?: string): DecisionResult {
    this.state.decisions.push({ domain, record, fixtureId });
    this.save();
    return this.toResult(domain, record, fixtureId);
  }

  private toResult(domain: "humanitarian" | "maritime", record: WireDecisionRecord, fixtureId?: string): DecisionResult {
    if (domain === "maritime") {
      return toDecision(record, "maritime", {
        relations: fixtureId ? maritime.relations[fixtureId] : undefined,
        graphs: fixtureId ? maritime.graphs[fixtureId] : undefined,
      });
    }
    return toDecision(record, "humanitarian");
  }

  private storeMaritime(index: 0 | 1, parentId: string | null): DecisionResult {
    const fixture = maritime.decisions[index];
    const record = fillPlaceholders(fixture, { now: this.now().toISOString() });
    return this.store("maritime", { ...record, id: this.newId(), supersedes: parentId }, fixture.id);
  }

  evaluateDecision(scenarioId: string): Promise<DecisionResult> {
    return this.delay(() => {
      if (scenarioId === MARITIME_SCENARIO_ID) {
        this.state.maritimeAdditionalEvidence = false;
        return this.storeMaritime(0, null);
      }
      if (scenarioId !== HUMANITARIAN_SCENARIO_ID) throw new ApiError("not_found", "Scenario not found", 404);
      const record = fillPlaceholders(outcomes.baseline as unknown as WireDecisionRecord, {
        now: this.now().toISOString(),
        "decision:self": this.newId(),
        "decision:parent": null,
      });
      return this.store("humanitarian", record);
    });
  }

  reassessDecision(decisionId: string, change: ReassessmentChange): Promise<DecisionResult> {
    return this.delay(() => {
      const previous = this.state.decisions.find((d) => d.record.id === decisionId);
      if (!previous) throw new ApiError("not_found", "Decision not found", 404);

      if (previous.domain === "maritime") {
        if (!this.state.maritimeAdditionalEvidence) {
          throw new ApiError("conflict", "No new evidence is available for this incident. Retrieve additional evidence first.", 409);
        }
        if (previous.record.evidence_ids?.length === maritime.decisions[1].evidence_ids?.length) {
          throw new ApiError("conflict", "Add at least one new evidence item to reassess", 409);
        }
        return this.storeMaritime(1, previous.record.id);
      }

      const ids = [...new Set([...previous.record.report_ids, ...(change.reportIds ?? [])])];
      if (ids.length === previous.record.report_ids.length) throw new ApiError("conflict", "Add at least one new report to reassess", 409);
      if (ids.length > 20) throw new ApiError("validation", "Exercise allows up to 20 reports per decision lineage", 422);
      const reports = ids.map((id) => {
        const report = this.state.reports.find((r) => r.id === id);
        if (!report) throw new ApiError("not_found", "Report not found", 404);
        return report;
      });
      const record = this.matchScripted(reports, previous.record.id);
      return this.store("humanitarian", record);
    });
  }

  /** Find a recorded backend outcome for exactly this multiset of (candidate, observation) reports. */
  private matchScripted(reports: WireReport[], parentId: string): WireDecisionRecord {
    const windowStart = Date.parse(EMSR860_EXERCISE_CLOCK.reportWindowStart);
    const outsideWindow = reports.filter((r) => !r.observed_at || Date.parse(r.observed_at) <= windowStart);
    const signature = (pairs: string[][]) => pairs.map((p) => p.join("|")).sort().join(",");
    const wanted = signature(reports.map((r) => [r.candidate_id, r.observation]));
    const match = (outcomes.scripted as Scripted[]).find((s) => signature(s.reports) === wanted);
    if (!match || outsideWindow.length) {
      throw new ApiError(
        "mock_unscripted",
        "The mock API has no recorded backend outcome for this report combination" +
          (outsideWindow.length ? " (a report has no observation time or falls outside the 12:00–12:05Z window)" : "") +
          ". Switch to live mode to have the backend evaluate it, or reset the mock scenario.",
      );
    }
    const values: Record<string, string | null> = {
      now: this.now().toISOString(),
      "decision:self": this.newId(),
      "decision:parent": parentId,
    };
    const unused = [...reports];
    match.reports.forEach(([candidate, observation], index) => {
      const at = unused.findIndex((r) => r.candidate_id === candidate && r.observation === observation);
      values[`report:${index}`] = unused[at].id;
      unused.splice(at, 1);
    });
    return fillPlaceholders(match.record as WireDecisionRecord, values);
  }

  getDecision(id: string): Promise<DecisionResult> {
    return this.delay(() => {
      const found = this.state.decisions.find((d) => d.record.id === id);
      if (!found) throw new ApiError("not_found", "Decision not found", 404);
      return this.toResult(found.domain, found.record, found.fixtureId);
    });
  }

  listDecisionHistory(): Promise<DecisionHistoryEntry[]> {
    return this.delay(() => buildHistory(this.state.decisions.map((d) => this.toResult(d.domain, d.record, d.fixtureId))));
  }

  requestAdditionalEvidence(scenarioId: string): Promise<Evidence[]> {
    return this.delay(() => {
      if (scenarioId !== MARITIME_SCENARIO_ID) {
        throw new ApiError("not_provided", "Additional evidence retrieval is only scripted for the maritime incident.");
      }
      this.state.maritimeAdditionalEvidence = true;
      this.save();
      return maritime.evidence_additional.map((e) => toMaritimeEvidence(e, scenarioId));
    });
  }
}
