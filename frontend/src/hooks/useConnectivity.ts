import { useCallback, useEffect, useMemo, useState } from "react";
import type { CriticalLinkApi } from "../services/api";
import { config } from "../services/config";
import type { HealthState } from "../types/contracts";

export type ConnectivityKind = "mock" | "checking" | "online" | "local_only" | "unreachable";

export interface Connectivity {
  kind: ConnectivityKind;
  health: HealthState;
  /** navigator.onLine only says whether the device has a network interface, not internet or backend reach. */
  browserOnline: boolean;
  lastReachableAt: string | null;
  recheck: () => void;
}

/**
 * Backend reachability comes from polling GET /health, never from navigator.onLine.
 * navigator.onLine === false is treated as "internet unavailable" (it is reliable in that direction);
 * true is treated as "internet not confirmed".
 */
export function useConnectivity(api: CriticalLinkApi): Connectivity {
  const [health, setHealth] = useState<HealthState>(api.mode === "mock" ? { kind: "mock" } : { kind: "checking" });
  const [browserOnline, setBrowserOnline] = useState(() => navigator.onLine);
  const [lastReachableAt, setLastReachableAt] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const update = () => setBrowserOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (api.mode === "mock") {
      setHealth({ kind: "mock" });
      return;
    }
    setHealth({ kind: "checking" });
    setLastReachableAt(null);
    let cancelled = false;
    let controller: AbortController | null = null;
    const check = async () => {
      controller?.abort();
      controller = new AbortController();
      const result = await api.checkHealth(controller.signal);
      if (cancelled) return;
      setHealth(result);
      if (result.kind === "reachable") setLastReachableAt(result.checkedAt);
    };
    void check();
    const timer = window.setInterval(check, config.healthPollMs);
    const onFocus = () => void check();
    window.addEventListener("online", onFocus);
    window.addEventListener("offline", onFocus);
    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener("online", onFocus);
      window.removeEventListener("offline", onFocus);
    };
  }, [api, tick]);

  let kind: ConnectivityKind;
  if (health.kind === "mock") kind = "mock";
  else if (health.kind === "checking") kind = "checking";
  else if (health.kind === "unreachable") kind = "unreachable";
  else kind = browserOnline ? "online" : "local_only";

  const recheck = useCallback(() => setTick((t) => t + 1), []);
  return useMemo(() => ({ kind, health, browserOnline, lastReachableAt, recheck }), [kind, health, browserOnline, lastReachableAt, recheck]);
}
