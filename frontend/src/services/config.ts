import type { DataMode, ExerciseClock } from "../types/contracts";

const env = import.meta.env;

function readMode(value: unknown): DataMode {
  return value === "live" ? "live" : "mock";
}

export const config = {
  initialMode: readMode(env.VITE_DATA_MODE),
  apiBaseUrl: String(env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, ""),
  /** Optional legacy PostgREST reference API (service_map, leinster_support_simulation_map). */
  referenceApiUrl: String(env.VITE_REFERENCE_API_URL || "").replace(/\/+$/, "") || null,
  healthPollMs: Math.max(5000, Number(env.VITE_HEALTH_POLL_MS) || 15000),
  requestTimeoutMs: 8000,
} as const;

/**
 * The EMSR860 replay runs on a fixed exercise clock. The backend does not expose these values in
 * GET /v1/scenarios yet; they are copied from criticallink/reports.py and docs/API_CONTRACTS.md.
 * PROPOSED: include `exercise_clock` in the scenario response so this constant can be removed.
 */
export const EMSR860_EXERCISE_CLOCK: ExerciseClock = {
  label: "Exercise clock · 28 Jan 2026",
  baselineDecisionTime: "2026-01-28T12:00:00Z",
  reportWindowStart: "2026-01-28T12:00:00Z",
  reportWindowEnd: "2026-01-28T12:05:00Z",
  reassessmentDecisionTime: "2026-01-28T12:10:00Z",
  source: "criticallink/reports.py constants (not yet returned by the API)",
};
