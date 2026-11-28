import { Database, FlaskConical, Menu, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useApp } from "../../app/AppContext";
import { formatRelative, formatTimeUtc } from "../common/format";

function ConnectionPill() {
  const { connectivity, api } = useApp();
  const { kind, health } = connectivity;
  const meta = {
    mock: { label: "Mock data", tone: "violet", icon: <FlaskConical size={13} />, title: "In-browser mock API with labelled fixtures. Not live data, and not a decision engine." },
    checking: { label: "Connecting", tone: "slate", icon: <RefreshCw size={13} className="spin" />, title: `Contacting ${api.baseUrl}` },
    online: { label: "Backend online", tone: "teal", icon: <Wifi size={13} />, title: `${api.baseUrl} responded to /health. Internet access is not separately verified.` },
    local_only: { label: "Local only", tone: "orange", icon: <Database size={13} />, title: "Backend responds, but the browser reports no network. Basemaps and external links will not load." },
    unreachable: { label: "Backend offline", tone: "red", icon: <WifiOff size={13} />, title: health.kind === "unreachable" ? health.reason : "" },
  }[kind];
  return (
    <button type="button" className={`pill tone-${meta.tone}`} title={meta.title} onClick={connectivity.recheck} data-testid="connection-status">
      {meta.icon}
      <span>{meta.label}</span>
    </button>
  );
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function TopBar({ onToggleNav }: { onToggleNav: () => void }) {
  const { mode, setMode, activeScenario, lastRetrievedAt, evidence, connectivity } = useApp();
  const now = useNow(15000);
  const latestObservation = Object.values(evidence)
    .filter((e) => !activeScenario || e.scenarioId === activeScenario.id)
    .map((e) => e.observed_at)
    .filter((t): t is string => !!t)
    .sort()
    .at(-1);
  const isLive = activeScenario?.origins.includes("live") ?? false;
  const stale = mode === "live" && connectivity.kind === "unreachable" && !!lastRetrievedAt;

  return (
    <header className="topbar">
      <button className="icon-btn nav-toggle" onClick={onToggleNav} aria-label="Toggle navigation">
        <Menu size={18} />
      </button>
      <a className="brand" href="#/overview" aria-label="CriticalLink overview">
        <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden>
          <rect width="32" height="32" rx="7" fill="#132033" />
          <path d="M8 16h5l2.2-5.5 3.3 11 2.2-5.5H24" stroke="#2bb3a8" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="brand-name">CriticalLink</span>
      </a>

      {activeScenario && (
        <div className="topbar-scenario" title={activeScenario.title}>
          <span className="topbar-scenario-title">{activeScenario.title}</span>
          <span className={`replay-tag${isLive ? " live" : ""}`} data-testid="data-classification">
            {isLive ? "Live" : "Replay"}
          </span>
        </div>
      )}

      <div className="topbar-right">
        <span
          className={`freshness${stale ? " stale" : ""}`}
          title={`Latest observation among loaded evidence (${isLive ? "live" : "historical or exercise time, not now"}). Data retrieved ${lastRetrievedAt ? formatRelative(lastRetrievedAt, now) : "—"}.`}
        >
          {latestObservation ? `Obs ${formatTimeUtc(latestObservation)} ${latestObservation.slice(0, 10)}` : "No observations"}
          {stale && " · stale"}
        </span>
        <ConnectionPill />
        <div className="mode-switch" role="group" aria-label="Data source">
          <button className={mode === "mock" ? "active" : ""} onClick={() => mode !== "mock" && setMode("mock")} aria-pressed={mode === "mock"}>
            Mock
          </button>
          <button className={mode === "live" ? "active" : ""} onClick={() => mode !== "live" && setMode("live")} aria-pressed={mode === "live"}>
            Live
          </button>
        </div>
      </div>
    </header>
  );
}
