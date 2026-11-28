import { Clock, Database, FlaskConical, Menu, Radio, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useApp } from "../../app/AppContext";
import { formatRelative, formatTimeUtc } from "../common/format";
import { ORIGIN_META } from "../common/vocabulary";

function ConnectionPill() {
  const { connectivity, mode, api } = useApp();
  const { kind, health } = connectivity;
  const meta = {
    mock: { label: "Mock demonstration", tone: "violet", icon: <FlaskConical size={13} />, title: "All data is served by the in-browser mock API. No backend is contacted." },
    checking: { label: "Checking backend", tone: "slate", icon: <RefreshCw size={13} className="spin" />, title: `Contacting ${api.baseUrl}` },
    online: { label: "Backend reachable", tone: "teal", icon: <Wifi size={13} />, title: `${api.baseUrl} responded to /health. Internet access is not separately verified.` },
    local_only: {
      label: "Local backend · no internet",
      tone: "orange",
      icon: <Database size={13} />,
      title: "The backend responds, but the browser reports no network. External basemaps and links will not load.",
    },
    unreachable: { label: "Backend unreachable", tone: "red", icon: <WifiOff size={13} />, title: health.kind === "unreachable" ? health.reason : "" },
  }[kind];
  return (
    <button
      type="button"
      className={`pill tone-${meta.tone}`}
      title={meta.title}
      onClick={connectivity.recheck}
      aria-label={`${meta.label}. ${mode === "live" ? "Click to recheck." : ""}`}
      data-testid="connection-status"
    >
      {meta.icon}
      <span>{meta.label}</span>
      {health.kind === "reachable" && <span className="pill-sub">{health.latencyMs} ms</span>}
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
  const scenarioEvidence = Object.values(evidence).filter((e) => !activeScenario || e.scenarioId === activeScenario.id);
  const latestObservation = scenarioEvidence
    .map((e) => e.observed_at)
    .filter((t): t is string => !!t)
    .sort()
    .at(-1);
  const isLive = activeScenario?.origins.includes("live") ?? false;
  const stale = mode === "live" && connectivity.kind === "unreachable" && lastRetrievedAt;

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
        <span className="brand-tag">From uncertain information to informed action</span>
      </a>

      <div className="topbar-center">
        {activeScenario ? (
          <div className="scenario-chip" title={activeScenario.title}>
            <span className="scenario-chip-domain">{activeScenario.domain}</span>
            <span className="scenario-chip-title">{activeScenario.title}</span>
          </div>
        ) : (
          <div className="scenario-chip muted">No active scenario</div>
        )}
        <span
          className={`pill ${isLive ? "tone-teal" : "tone-slate"}`}
          title={activeScenario ? activeScenario.origins.map((o) => `${ORIGIN_META[o].label}: ${ORIGIN_META[o].description}`).join("\n") : ""}
          data-testid="data-classification"
        >
          <Radio size={13} />
          {isLive ? "Live data" : "Historical replay"}
          {activeScenario && !isLive && <span className="pill-sub">{activeScenario.origins.map((o) => ORIGIN_META[o].label).join(" · ")}</span>}
        </span>
      </div>

      <div className="topbar-right">
        <span
          className={`freshness${stale ? " stale" : ""}`}
          title={`Latest observation time among loaded evidence${isLive ? "" : " (exercise or historical time, not now)"}. Data retrieved from ${mode === "mock" ? "the mock API" : "the backend"}.`}
        >
          <Clock size={13} />
          <span>
            Latest obs <strong>{latestObservation ? formatTimeUtc(latestObservation) : "—"}</strong>
            {latestObservation && !isLive && <span className="muted"> {latestObservation.slice(0, 10)}</span>}
          </span>
          <span className="sep" />
          <span>
            Retrieved <strong>{lastRetrievedAt ? formatRelative(lastRetrievedAt, now) : "—"}</strong>
          </span>
        </span>
        <ConnectionPill />
        <div className="mode-switch" role="group" aria-label="Data source">
          <button className={mode === "mock" ? "active" : ""} onClick={() => mode !== "mock" && setMode("mock")} aria-pressed={mode === "mock"}>
            Mock
          </button>
          <button className={mode === "live" ? "active" : ""} onClick={() => mode !== "live" && setMode("live")} aria-pressed={mode === "live"}>
            Live API
          </button>
        </div>
      </div>
    </header>
  );
}
