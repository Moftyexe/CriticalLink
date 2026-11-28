import { useEffect, useMemo, useState } from "react";
import { MessageSquarePlus } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { useScenarioWorkspace } from "../../hooks/useScenarioWorkspace";
import { HUMANITARIAN_SCENARIO_ID } from "../../services/api";
import { categoryLabel } from "../../services/transforms";
import { OperationalMap } from "../../components/map/OperationalMap";
import { Badge, EmptyState, ErrorState, LoadingState, Panel } from "../../components/common/ui";
import { formatCoordinates, formatUtc } from "../../components/common/format";
import { ReportForm } from "./ReportForm";
import { humanitarianLayers, LEINSTER_BOUNDS } from "../humanitarian/layers";

/** Standalone crowdsourced reporting page: form, location map and submitted reports. */
export function ReportsPage() {
  const { api, openEvidence, heads } = useApp();
  const ws = useScenarioWorkspace(HUMANITARIAN_SCENARIO_ID);
  const [draft, setDraft] = useState<[number, number] | null>(null);
  const [picking, setPicking] = useState(false);
  const scenario = ws.scenario.data;
  const reports = ws.reports.data ?? [];
  const decision = ws.decision;

  useEffect(() => {
    if (draft) setPicking(false);
  }, [draft]);

  const layers = useMemo(
    () =>
      scenario
        ? humanitarianLayers({ scenario, decision, services: [], reports, focusedActionId: null, draftLocation: draft }).filter((l) => l.id !== "services" && l.id !== "hubs")
        : [],
    [scenario, decision, reports, draft],
  );

  if (ws.scenario.loading && !scenario) return <LoadingState label="Loading reporting" />;
  if (!scenario) return <ErrorState error={ws.scenario.error} onRetry={ws.scenario.reload} />;

  return (
    <div className="workspace">
      <header className="page-head">
        <div>
          <h1>Ground reports</h1>
          <p className="muted">
            Observations are stored as unverified claims. They affect a recommendation only after the backend assesses them in a reassessment.
          </p>
        </div>
        {api.mode === "mock" && <Badge tone="violet">Simulated submission workflow</Badge>}
      </header>

      <div className="ws-grid reports-grid">
        <div className="ws-main">
          <Panel title="Submit observation" icon={<MessageSquarePlus size={15} />} subtitle={scenario.title}>
            <ReportForm
              scenario={scenario}
              capabilities={api.capabilities}
              location={draft}
              onLocationChange={setDraft}
              picking={picking}
              onTogglePick={() => setPicking((p) => !p)}
              onSubmit={ws.submitReport}
              submitting={ws.busy === "submit"}
              error={ws.actionError}
              disabled={ws.offline}
              disabledReason="Backend unreachable. Reports cannot be submitted."
              bounds={LEINSTER_BOUNDS}
              onDone={() => setDraft(null)}
            />
          </Panel>
        </div>
        <div className="ws-side">
          <Panel title="Location" subtitle="Click Pick on map, then click a point" className="map-panel small-map" flush>
            <OperationalMap layers={layers} bounds={LEINSTER_BOUNDS} ariaLabel="Report location map" pickMode={picking} onPick={setDraft} compact />
          </Panel>
          <Panel title="Submitted reports" subtitle={`${reports.length} for ${scenario.title}`}>
            {ws.reports.error && !ws.reports.data ? (
              <ErrorState error={ws.reports.error} onRetry={ws.reports.reload} compact />
            ) : reports.length === 0 ? (
              <EmptyState title="No reports yet" />
            ) : (
              <ul className="report-list">
                {reports.map((r) => (
                  <li key={r.id}>
                    <button className="report-item" onClick={() => openEvidence(r.id, heads[scenario.id])}>
                      <span className={`report-dot ${r.category === "possible_access_restriction" ? "tone-orange" : "tone-blue"}`} />
                      <span className="report-main">
                        <strong>{categoryLabel(r.category)}</strong>
                        <span className="muted small">
                          {formatCoordinates(r.location.coordinates)} · observed {formatUtc(r.observedAt)}
                        </span>
                        {r.description && (
                          <span className="small">
                            {r.description}
                            {!api.capabilities.reportFreeText && <em className="muted"> (local only)</em>}
                          </span>
                        )}
                      </span>
                      <Badge tone="slate">Unverified</Badge>
                      {decision?.reportIds.includes(r.id) ? <Badge tone="blue">Assessed</Badge> : <Badge tone="orange">Not assessed</Badge>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
