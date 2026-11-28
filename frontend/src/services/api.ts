/**
 * Shared typed API client. Every workspace talks to the backend through `CriticalLinkApi`.
 *
 * Endpoint mapping (implemented by criticallink/app.py unless marked PROPOSED):
 *   GET  /health                                  checkHealth
 *   GET  /v1/scenarios, /v1/scenarios/{id}        listScenarios, getScenario (humanitarian)
 *   GET  /v1/reports, POST /v1/reports            listReports, submitReport
 *   POST /v1/decisions/evaluate                   evaluateDecision (humanitarian)
 *   GET  /v1/decisions/{id}                       getDecision
 *   POST /v1/decisions/{id}/reassess              reassessDecision (humanitarian)
 *   GET  /v1/decisions                            PROPOSED listDecisionHistory
 *   GET  /v1/maritime/incidents[/{id}]            PROPOSED maritime scenarios and evidence
 *   POST /v1/maritime/incidents/{id}/evidence:refresh   PROPOSED requestAdditionalEvidence
 *   POST /v1/maritime/incidents/{id}/decisions/evaluate PROPOSED
 *   POST /v1/maritime/decisions/{id}/reassess           PROPOSED
 * Optional legacy PostgREST (VITE_REFERENCE_API_URL): service_map, leinster_support_simulation_map.
 */
import type {
  WireDecisionRecord,
  WireMaritimeIncident,
  WireReport,
  WireReportSubmission,
  WireScenario,
  WireServiceMapRow,
  WireSupportSimulationRow,
} from "../types/backend";
import type {
  ApiCapabilities,
  Availability,
  DataMode,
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
import { config, EMSR860_EXERCISE_CLOCK } from "./config";
import { ApiError, errorFromResponse } from "./errors";
import {
  aoiReferenceEvidence,
  buildHistory,
  reportEvidence,
  toDecision,
  toHubFromRow,
  toHumanitarianScenario,
  toMaritimeEvidence,
  toMaritimeScenario,
  toReport,
  toServiceFromRow,
} from "./transforms";

export interface ReassessmentChange {
  reportIds?: string[];
  evidenceIds?: string[];
}

export interface CriticalLinkApi {
  readonly mode: DataMode;
  readonly baseUrl: string | null;
  readonly capabilities: ApiCapabilities;
  checkHealth(signal?: AbortSignal): Promise<HealthState>;
  listScenarios(): Promise<PartialList<ScenarioSummary>>;
  getScenario(id: string): Promise<Scenario>;
  listEvidence(scenarioId: string): Promise<Evidence[]>;
  listServiceLocations(scenarioId: string): Promise<Availability<ServiceLocation[]>>;
  listReports(scenarioId: string): Promise<ObservationReport[]>;
  submitReport(input: ObservationReportInput): Promise<ObservationReport>;
  evaluateDecision(scenarioId: string): Promise<DecisionResult>;
  reassessDecision(decisionId: string, change: ReassessmentChange): Promise<DecisionResult>;
  getDecision(id: string): Promise<DecisionResult>;
  listDecisionHistory(): Promise<DecisionHistoryEntry[]>;
  /** Retrieve evidence that has become available since the last decision (maritime). */
  requestAdditionalEvidence(scenarioId: string): Promise<Evidence[]>;
  /** Mock only: clear simulated state. */
  reset?(): void;
}

export const HUMANITARIAN_SCENARIO_ID = "emsr860-leinster-replay";
export const MARITIME_SCENARIO_ID = "synthetic-celtic-sea-cable-review";

export function toSubmission(input: ObservationReportInput): WireReportSubmission {
  return {
    candidate_id: input.candidateId,
    observation: input.category,
    location: input.location,
    observed_at: input.observedAt,
    synthetic: true,
  };
}

/* ------------------------------------------------------------------ */
/* Live client                                                         */
/* ------------------------------------------------------------------ */

const KNOWN_DECISIONS_KEY = "criticallink.live.decisionIds";
const SIDECAR_KEY = "criticallink.live.reportNotes";

function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: history falls back to this session only */
  }
}

export class LiveApi implements CriticalLinkApi {
  readonly mode = "live" as const;
  readonly capabilities: ApiCapabilities = {
    reportFreeText: false,
    reportPhotos: false,
    decisionList: false,
    maritime: false,
  };
  private scenarioCache = new Map<string, Scenario>();
  private memoryDecisionIds: string[] = [];

  constructor(readonly baseUrl: string = config.apiBaseUrl, private referenceUrl: string | null = config.referenceApiUrl) {}

  private async request<T>(path: string, init: RequestInit & { proposed?: boolean; base?: string } = {}): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
    const signal = init.signal ?? controller.signal;
    let res: Response;
    try {
      res = await fetch((init.base ?? this.baseUrl) + path, {
        ...init,
        signal,
        headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
      });
    } catch (cause) {
      throw new ApiError(
        "network",
        cause instanceof DOMException && cause.name === "AbortError"
          ? `No response from ${init.base ?? this.baseUrl} within ${config.requestTimeoutMs / 1000}s.`
          : `Could not reach ${init.base ?? this.baseUrl}. The backend may be stopped, or the browser blocked the request (CORS).`,
      );
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw await errorFromResponse(res, !!init.proposed);
    return (await res.json()) as T;
  }

  async checkHealth(signal?: AbortSignal): Promise<HealthState> {
    const started = performance.now();
    try {
      const body = await this.request<{ status: string; contract_version: string }>("/health", { signal });
      return {
        kind: "reachable",
        contractVersion: body.contract_version,
        checkedAt: new Date().toISOString(),
        latencyMs: Math.round(performance.now() - started),
      };
    } catch (error) {
      return {
        kind: "unreachable",
        checkedAt: new Date().toISOString(),
        reason: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  async listScenarios(): Promise<PartialList<ScenarioSummary>> {
    const result: PartialList<ScenarioSummary> = { items: [], unavailable: [] };
    const humanitarian = await this.request<WireScenario[]>("/v1/scenarios");
    for (const wire of humanitarian) {
      const scenario = toHumanitarianScenario(wire, wire.id === HUMANITARIAN_SCENARIO_ID ? EMSR860_EXERCISE_CLOCK : null);
      this.scenarioCache.set(scenario.id, scenario);
      result.items.push(summary(scenario));
    }
    try {
      const maritime = await this.request<WireMaritimeIncident[]>("/v1/maritime/incidents", { proposed: true });
      for (const incident of maritime) result.items.push(summary(toMaritimeScenario(incident.scenario)));
    } catch (error) {
      result.unavailable.push({ source: "Maritime incidents", reason: errorReason(error) });
    }
    return result;
  }

  async getScenario(id: string): Promise<Scenario> {
    if (id === MARITIME_SCENARIO_ID || id.startsWith("maritime")) {
      const incident = await this.request<WireMaritimeIncident>(`/v1/maritime/incidents/${encodeURIComponent(id)}`, { proposed: true });
      return toMaritimeScenario(incident.scenario);
    }
    const wire = await this.request<WireScenario>(`/v1/scenarios/${encodeURIComponent(id)}`);
    const scenario = toHumanitarianScenario(wire, id === HUMANITARIAN_SCENARIO_ID ? EMSR860_EXERCISE_CLOCK : null);
    this.scenarioCache.set(id, scenario);
    return scenario;
  }

  async listEvidence(scenarioId: string): Promise<Evidence[]> {
    const scenario = this.scenarioCache.get(scenarioId) ?? (await this.getScenario(scenarioId));
    if (scenario.domain === "maritime") {
      const incident = await this.request<WireMaritimeIncident>(`/v1/maritime/incidents/${encodeURIComponent(scenarioId)}`, { proposed: true });
      return incident.evidence.map((e) => toMaritimeEvidence(e, scenarioId));
    }
    const retrievedAt = new Date().toISOString();
    const reports = await this.listReports(scenarioId);
    return [...aoiReferenceEvidence(scenario, retrievedAt), ...reports.map((r) => reportEvidence(r, scenario))];
  }

  async listServiceLocations(): Promise<Availability<ServiceLocation[]>> {
    if (!this.referenceUrl) {
      return {
        state: "not_provided",
        reason: "The CriticalLink API does not serve service locations. Set VITE_REFERENCE_API_URL to the legacy PostgREST reference API to load them.",
      };
    }
    const bbox = "latitude=gte.52.0&latitude=lte.53.5&longitude=gte.-7.9&longitude=lte.-5.9";
    const [services, hubs] = await Promise.all([
      this.request<WireServiceMapRow[]>(`/service_map?select=id,name,category,city,latitude,longitude&${bbox}`, { base: this.referenceUrl }),
      this.request<WireSupportSimulationRow[]>(`/leinster_support_simulation_map?select=id,name,county,role,scenario,latitude,longitude`, { base: this.referenceUrl }),
    ]);
    return {
      state: "available",
      data: [...hubs.map(toHubFromRow), ...services.map(toServiceFromRow)],
      retrievedAt: new Date().toISOString(),
    };
  }

  async listReports(scenarioId: string): Promise<ObservationReport[]> {
    const wire = await this.request<WireReport[]>("/v1/reports");
    const notes = readStore<Record<string, { description: string; supportingInformation: string }>>(SIDECAR_KEY, {});
    return wire.filter((r) => r.incident_id === scenarioId).map((r) => toReport(r, notes[r.id], false));
  }

  async submitReport(input: ObservationReportInput): Promise<ObservationReport> {
    const wire = await this.request<WireReport>("/v1/reports", { method: "POST", body: JSON.stringify(toSubmission(input)) });
    // Backend v1 forbids extra fields, so free text stays in this browser and is labelled as such.
    if (input.description || input.supportingInformation) {
      const notes = readStore<Record<string, unknown>>(SIDECAR_KEY, {});
      notes[wire.id] = { description: input.description, supportingInformation: input.supportingInformation };
      writeStore(SIDECAR_KEY, notes);
    }
    return toReport(wire, { description: input.description, supportingInformation: input.supportingInformation }, false);
  }

  private remember(id: string) {
    const known = readStore<string[]>(KNOWN_DECISIONS_KEY, []);
    if (!known.includes(id)) writeStore(KNOWN_DECISIONS_KEY, [...known, id]);
    if (!this.memoryDecisionIds.includes(id)) this.memoryDecisionIds.push(id);
  }

  async evaluateDecision(scenarioId: string): Promise<DecisionResult> {
    if (scenarioId === MARITIME_SCENARIO_ID) {
      const wire = await this.request<WireDecisionRecord>(`/v1/maritime/incidents/${scenarioId}/decisions/evaluate`, { method: "POST", proposed: true });
      this.remember(wire.id);
      return toDecision(wire, "maritime");
    }
    const wire = await this.request<WireDecisionRecord>("/v1/decisions/evaluate", { method: "POST" });
    this.remember(wire.id);
    return toDecision(wire, "humanitarian");
  }

  async reassessDecision(decisionId: string, change: ReassessmentChange): Promise<DecisionResult> {
    if (change.evidenceIds?.length && !change.reportIds?.length) {
      const wire = await this.request<WireDecisionRecord>(`/v1/maritime/decisions/${encodeURIComponent(decisionId)}/reassess`, {
        method: "POST",
        body: JSON.stringify({ evidence_ids: change.evidenceIds }),
        proposed: true,
      });
      this.remember(wire.id);
      return toDecision(wire, "maritime");
    }
    const wire = await this.request<WireDecisionRecord>(`/v1/decisions/${encodeURIComponent(decisionId)}/reassess`, {
      method: "POST",
      body: JSON.stringify({ report_ids: change.reportIds ?? [] }),
    });
    this.remember(wire.id);
    return toDecision(wire, "humanitarian");
  }

  async getDecision(id: string): Promise<DecisionResult> {
    const wire = await this.request<WireDecisionRecord>(`/v1/decisions/${encodeURIComponent(id)}`);
    return toDecision(wire, "humanitarian");
  }

  async listDecisionHistory(): Promise<DecisionHistoryEntry[]> {
    // PROPOSED GET /v1/decisions; until then, follow `supersedes` from IDs this browser created.
    try {
      const wire = await this.request<WireDecisionRecord[]>("/v1/decisions", { proposed: true });
      return buildHistory(wire.map((w) => toDecision(w, "humanitarian")));
    } catch (error) {
      if (!(error instanceof ApiError) || (error.kind !== "not_provided" && error.kind !== "not_found")) throw error;
    }
    const queue = [...new Set([...readStore<string[]>(KNOWN_DECISIONS_KEY, []), ...this.memoryDecisionIds])];
    const found = new Map<string, DecisionResult>();
    while (queue.length) {
      const id = queue.shift()!;
      if (found.has(id)) continue;
      try {
        const decision = await this.getDecision(id);
        found.set(id, decision);
        if (decision.supersedes && !found.has(decision.supersedes)) queue.push(decision.supersedes);
      } catch (error) {
        if (error instanceof ApiError && error.kind === "not_found") continue; // backend state was reset
        throw error;
      }
    }
    return buildHistory([...found.values()]);
  }

  async requestAdditionalEvidence(scenarioId: string): Promise<Evidence[]> {
    const incident = await this.request<WireMaritimeIncident>(`/v1/maritime/incidents/${encodeURIComponent(scenarioId)}/evidence:refresh`, {
      method: "POST",
      proposed: true,
    });
    return incident.evidence.map((e) => toMaritimeEvidence(e, scenarioId));
  }
}

export function summary(scenario: Scenario): ScenarioSummary {
  return {
    id: scenario.id,
    domain: scenario.domain,
    title: scenario.title,
    region: scenario.region,
    origins: scenario.origins,
    referenceDate: scenario.referenceDate,
  };
}

function errorReason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
