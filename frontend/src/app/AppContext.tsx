import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { LiveApi, type CriticalLinkApi } from "../services/api";
import { config } from "../services/config";
import { MockApi } from "../services/mockApi";
import { useConnectivity, type Connectivity } from "../hooks/useConnectivity";
import type { DataMode, DecisionResult, Evidence, ScenarioSummary } from "../types/contracts";

const MODE_KEY = "criticallink.dataMode";

function initialMode(): DataMode {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    if (stored === "mock" || stored === "live") return stored;
  } catch {
    /* ignore */
  }
  return config.initialMode;
}

function headsKey(mode: DataMode) {
  return `criticallink.${mode}.decisionHeads`;
}

function readHeads(mode: DataMode): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(headsKey(mode)) || "{}");
  } catch {
    return {};
  }
}

interface AppContextValue {
  mode: DataMode;
  setMode: (mode: DataMode) => void;
  api: CriticalLinkApi;
  connectivity: Connectivity;
  /** True when writes should be disabled (live mode with the backend unreachable). */
  offline: boolean;
  /** Increments after any mutation so dependent views refetch. */
  revision: number;
  bumpRevision: () => void;
  evidence: Record<string, Evidence>;
  registerEvidence: (items: Evidence[]) => void;
  decisions: Record<string, DecisionResult>;
  registerDecisions: (items: DecisionResult[]) => void;
  /** Latest decision ID per scenario in this browser. */
  heads: Record<string, string>;
  setHead: (scenarioId: string, decisionId: string | null) => void;
  inspector: { evidenceId: string; decisionId?: string } | null;
  openEvidence: (evidenceId: string, decisionId?: string) => void;
  closeInspector: () => void;
  activeScenario: ScenarioSummary | null;
  setActiveScenario: (scenario: ScenarioSummary | null) => void;
  lastRetrievedAt: string | null;
  markRetrieved: (iso?: string) => void;
  resetMock: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<DataMode>(initialMode);
  const [mockEpoch, setMockEpoch] = useState(0);
  const api = useMemo<CriticalLinkApi>(() => (mode === "mock" ? new MockApi() : new LiveApi()), [mode, mockEpoch]);
  const connectivity = useConnectivity(api);
  const [revision, setRevision] = useState(0);
  const [evidence, setEvidence] = useState<Record<string, Evidence>>({});
  const [decisions, setDecisions] = useState<Record<string, DecisionResult>>({});
  const [heads, setHeads] = useState<Record<string, string>>(() => readHeads(mode));
  const [inspector, setInspector] = useState<AppContextValue["inspector"]>(null);
  const [activeScenario, setActiveScenario] = useState<ScenarioSummary | null>(null);
  const [lastRetrievedAt, setLastRetrievedAt] = useState<string | null>(null);

  const clearCaches = useCallback((nextMode: DataMode) => {
    setEvidence({});
    setDecisions({});
    setHeads(readHeads(nextMode));
    setInspector(null);
    setLastRetrievedAt(null);
    setRevision((r) => r + 1);
  }, []);

  const setMode = useCallback(
    (next: DataMode) => {
      try {
        localStorage.setItem(MODE_KEY, next);
      } catch {
        /* ignore */
      }
      setModeState(next);
      clearCaches(next);
    },
    [clearCaches],
  );

  const registerEvidence = useCallback((items: Evidence[]) => {
    setEvidence((prev) => {
      const next = { ...prev };
      for (const item of items) next[item.id] = item;
      return next;
    });
  }, []);

  const registerDecisions = useCallback((items: DecisionResult[]) => {
    setDecisions((prev) => {
      const next = { ...prev };
      for (const item of items) next[item.id] = item;
      return next;
    });
  }, []);

  const setHead = useCallback(
    (scenarioId: string, decisionId: string | null) => {
      setHeads((prev) => {
        const next = { ...prev };
        if (decisionId) next[scenarioId] = decisionId;
        else delete next[scenarioId];
        try {
          localStorage.setItem(headsKey(mode), JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    [mode],
  );

  const bumpRevision = useCallback(() => setRevision((r) => r + 1), []);
  const openEvidence = useCallback((evidenceId: string, decisionId?: string) => setInspector({ evidenceId, decisionId }), []);
  const closeInspector = useCallback(() => setInspector(null), []);
  const markRetrieved = useCallback((iso?: string) => setLastRetrievedAt(iso ?? new Date().toISOString()), []);

  const resetMock = useCallback(() => {
    if (!(api instanceof MockApi)) return;
    api.reset();
    try {
      localStorage.removeItem(headsKey("mock"));
    } catch {
      /* ignore */
    }
    setMockEpoch((e) => e + 1);
    clearCaches("mock");
  }, [api, clearCaches]);

  const value = useMemo<AppContextValue>(
    () => ({
      mode,
      setMode,
      api,
      connectivity,
      offline: mode === "live" && connectivity.kind === "unreachable",
      revision,
      bumpRevision,
      evidence,
      registerEvidence,
      decisions,
      registerDecisions,
      heads,
      setHead,
      inspector,
      openEvidence,
      closeInspector,
      activeScenario,
      setActiveScenario,
      lastRetrievedAt,
      markRetrieved,
      resetMock,
    }),
    [mode, setMode, api, connectivity, revision, bumpRevision, evidence, registerEvidence, decisions, registerDecisions, heads, setHead, inspector, openEvidence, closeInspector, activeScenario, lastRetrievedAt, markRetrieved, resetMock],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
