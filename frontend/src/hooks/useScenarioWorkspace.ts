import { useCallback, useEffect, useState } from "react";
import { useApp } from "../app/AppContext";
import { summary } from "../services/api";
import { ApiError } from "../services/errors";
import type {
  Availability,
  DecisionResult,
  Evidence,
  ObservationReport,
  ObservationReportInput,
  Scenario,
  ServiceLocation,
} from "../types/contracts";
import { useAsync } from "./useAsync";

export type WorkspaceAction = "evaluate" | "submit" | "reassess" | "retrieve" | null;

/**
 * Loads one scenario's data through the shared API client and exposes workflow actions.
 * Decisions always come from the API; this hook only stores which record is current.
 */
export function useScenarioWorkspace(scenarioId: string, options: { services?: boolean } = {}) {
  const { api, revision, bumpRevision, registerEvidence, registerDecisions, heads, setHead, setActiveScenario, markRetrieved, offline } = useApp();

  const scenario = useAsync<Scenario>(() => api.getScenario(scenarioId), [api, scenarioId]);
  const evidence = useAsync<Evidence[]>(() => api.listEvidence(scenarioId), [api, scenarioId, revision]);
  const reports = useAsync<ObservationReport[]>(
    () => (scenario.data?.domain === "maritime" ? Promise.resolve([]) : api.listReports(scenarioId)),
    [api, scenarioId, revision, scenario.data?.domain],
  );
  const services = useAsync<Availability<ServiceLocation[]> | null>(
    () => (options.services ? api.listServiceLocations(scenarioId) : Promise.resolve(null)),
    [api, scenarioId, options.services],
  );

  const headId = heads[scenarioId] ?? null;
  const [decision, setDecision] = useState<DecisionResult | null>(null);
  const [previous, setPrevious] = useState<DecisionResult | null>(null);
  const [decisionError, setDecisionError] = useState<unknown>(null);
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [busy, setBusy] = useState<WorkspaceAction>(null);
  const [actionError, setActionError] = useState<unknown>(null);

  useEffect(() => {
    if (scenario.data) {
      setActiveScenario(summary(scenario.data));
      markRetrieved(scenario.retrievedAt ?? undefined);
    }
  }, [scenario.data, scenario.retrievedAt, setActiveScenario, markRetrieved]);

  useEffect(() => {
    if (evidence.data) {
      registerEvidence(evidence.data);
      markRetrieved(evidence.retrievedAt ?? undefined);
    }
  }, [evidence.data, evidence.retrievedAt, registerEvidence, markRetrieved]);

  // Restore the current decision record (and its predecessor) for this scenario.
  useEffect(() => {
    let cancelled = false;
    if (!headId) {
      setDecision(null);
      setPrevious(null);
      return;
    }
    setDecisionLoading(true);
    (async () => {
      try {
        const current = await api.getDecision(headId);
        const parent = current.supersedes ? await api.getDecision(current.supersedes).catch(() => null) : null;
        if (cancelled) return;
        registerDecisions(parent ? [current, parent] : [current]);
        setDecision(current);
        setPrevious(parent);
        setDecisionError(null);
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.kind === "not_found") {
          setHead(scenarioId, null); // backend state was reset; start again
        } else {
          setDecisionError(error);
        }
      } finally {
        if (!cancelled) setDecisionLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, headId, scenarioId, registerDecisions, setHead]);

  const run = useCallback(
    async <T,>(action: Exclude<WorkspaceAction, null>, fn: () => Promise<T>): Promise<T | undefined> => {
      setBusy(action);
      setActionError(null);
      try {
        return await fn();
      } catch (error) {
        setActionError(error);
        return undefined;
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  const adopt = useCallback(
    (next: DecisionResult, parent: DecisionResult | null) => {
      registerDecisions(parent ? [next, parent] : [next]);
      setDecision(next);
      setPrevious(parent);
      setHead(scenarioId, next.id);
      bumpRevision();
    },
    [registerDecisions, setHead, scenarioId, bumpRevision],
  );

  const evaluate = useCallback(
    () =>
      run("evaluate", async () => {
        const next = await api.evaluateDecision(scenarioId);
        adopt(next, null);
        return next;
      }),
    [api, scenarioId, run, adopt],
  );

  const submitReport = useCallback(
    (input: ObservationReportInput) =>
      run("submit", async () => {
        const report = await api.submitReport(input);
        bumpRevision();
        return report;
      }),
    [api, run, bumpRevision],
  );

  const pendingReports = (reports.data ?? []).filter((r) => decision && !decision.reportIds.includes(r.id));

  const reassessWithReports = useCallback(
    (reportIds: string[]) =>
      run("reassess", async () => {
        if (!decision) throw new Error("Evaluate a baseline decision first.");
        const next = await api.reassessDecision(decision.id, { reportIds });
        adopt(next, decision);
        return next;
      }),
    [api, decision, run, adopt],
  );

  const retrieveAdditionalEvidence = useCallback(
    () =>
      run("retrieve", async () => {
        const added = await api.requestAdditionalEvidence(scenarioId);
        registerEvidence(added);
        bumpRevision();
        return added;
      }),
    [api, scenarioId, run, registerEvidence, bumpRevision],
  );

  const reassessWithEvidence = useCallback(
    (evidenceIds: string[]) =>
      run("reassess", async () => {
        if (!decision) throw new Error("Evaluate the incident first.");
        const next = await api.reassessDecision(decision.id, { evidenceIds });
        adopt(next, decision);
        return next;
      }),
    [api, decision, run, adopt],
  );

  return {
    scenario,
    evidence,
    reports,
    services,
    decision,
    previous,
    decisionError,
    decisionLoading,
    busy,
    actionError,
    clearActionError: () => setActionError(null),
    pendingReports,
    offline,
    evaluate,
    submitReport,
    reassessWithReports,
    retrieveAdditionalEvidence,
    reassessWithEvidence,
  };
}
