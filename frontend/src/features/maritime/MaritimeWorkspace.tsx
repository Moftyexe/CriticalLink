import { useMemo } from "react";
import { AlertTriangle, DownloadCloud, History, Loader2, MapPinned, Play, RefreshCw, Satellite, Waves } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { useScenarioWorkspace } from "../../hooks/useScenarioWorkspace";
import { MARITIME_SCENARIO_ID } from "../../services/api";
import { OperationalMap } from "../../components/map/OperationalMap";
import { DecisionPanel } from "../../components/decisions/DecisionPanel";
import { WorkflowSteps, type WorkflowStep } from "../../components/decisions/WorkflowSteps";
import { ObservationTimeline } from "../../components/evidence/ObservationTimeline";
import { ScenarioHeader } from "../../components/common/ScenarioHeader";
import { AssessmentBadge, Badge, EmptyState, ErrorState, EvidenceChip, LoadingState, Panel } from "../../components/common/ui";
import { reasonExplanation } from "../../components/common/vocabulary";
import { formatTimeUtc } from "../../components/common/format";
import { navigate } from "../../hooks/useHashRoute";
import { CELTIC_SEA_BOUNDS, maritimeLayers } from "./layers";

export function MaritimeWorkspace() {
  const { openEvidence } = useApp();
  const ws = useScenarioWorkspace(MARITIME_SCENARIO_ID);
  const scenario = ws.scenario.data;
  const evidence = ws.evidence.data ?? [];
  const decision = ws.decision;

  const layers = useMemo(() => (scenario ? maritimeLayers(scenario, evidence, decision) : []), [scenario, evidence, decision]);

  if (ws.scenario.loading && !scenario) return <LoadingState label="Loading maritime incident" />;
  if (!scenario) {
    return (
      <div className="workspace">
        <ErrorState error={ws.scenario.error} onRetry={ws.scenario.reload} />
        <p className="muted small">Maritime incidents are available in mock mode. The live backend does not provide maritime endpoints yet.</p>
      </div>
    );
  }

  const unassessed = evidence.filter((e) => decision && !decision.evidenceIds.includes(e.id));
  const writeDisabled = ws.offline || !!ws.busy;
  const discrepancies = decision?.assessments ?? [];

  const steps: WorkflowStep[] = [
    {
      label: "Assess incident",
      detail: decision ? "Initial assessment recorded at 09:00Z" : "Assess AIS, Sentinel-1 and operator evidence available at 09:00Z.",
      state: decision ? "done" : "current",
      action: !decision && (
        <button className="btn btn-primary btn-sm" onClick={() => void ws.evaluate()} disabled={writeDisabled} data-testid="evaluate-incident">
          {ws.busy === "evaluate" ? <Loader2 size={13} className="spin" /> : <Play size={13} />} Assess incident
        </button>
      ),
    },
    {
      label: "Retrieve additional evidence",
      detail: unassessed.length ? `${unassessed.length} new item(s) available, not yet assessed` : decision?.supersedes ? "Second AIS feed and fault localisation retrieved" : "Request the second AIS feed and operator fault localisation.",
      state: !decision ? "pending" : unassessed.length || decision.supersedes ? "done" : "current",
      action: decision && !unassessed.length && !decision.supersedes && (
        <button className="btn btn-ghost btn-sm" onClick={() => void ws.retrieveAdditionalEvidence()} disabled={writeDisabled} data-testid="retrieve-evidence">
          {ws.busy === "retrieve" ? <Loader2 size={13} className="spin" /> : <DownloadCloud size={13} />} Retrieve evidence
        </button>
      ),
    },
    {
      label: "Reassess",
      detail: decision?.supersedes ? "Revised assessment recorded at 10:30Z" : "Re-evaluate the discrepancy with the new evidence.",
      state: !decision || (!unassessed.length && !decision.supersedes) ? "pending" : unassessed.length ? "current" : "done",
      action: unassessed.length > 0 && (
        <button className="btn btn-primary btn-sm" onClick={() => void ws.reassessWithEvidence(unassessed.map((e) => e.id))} disabled={writeDisabled} data-testid="reassess-maritime">
          {ws.busy === "reassess" ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Reassess with new evidence
        </button>
      ),
    },
    {
      label: "Trace the change",
      detail: "Compare the two records in decision history.",
      state: decision?.supersedes ? "current" : "pending",
      action: (
        <button className="btn btn-ghost btn-sm" onClick={() => navigate("history")}>
          <History size={13} /> Open decision history
        </button>
      ),
    },
  ];

  const markers = [
    { label: "Decision 09:00Z", at: "2026-03-14T09:00:00Z", tone: "teal" as const },
    ...(decision?.supersedes || unassessed.length ? [{ label: "Reassessment 10:30Z", at: "2026-03-14T10:30:00Z", tone: "teal" as const }] : []),
  ];

  return (
    <div className="workspace">
      <ScenarioHeader scenario={scenario}>
        <Badge tone="orange" title="Synthetic fixture. Replace with genuine AIS and SAR data when supplied.">
          Synthetic fixture
        </Badge>
      </ScenarioHeader>

      <div className="ws-grid">
        <div className="ws-main">
          <Panel title="Incident map" icon={<MapPinned size={15} />} subtitle="Historical replay of a synthetic incident · not live surveillance" className="map-panel" flush>
            <OperationalMap
              layers={layers}
              bounds={CELTIC_SEA_BOUNDS}
              ariaLabel="Maritime incident map"
              onFeatureClick={({ properties }) => typeof properties.evidenceId === "string" && openEvidence(properties.evidenceId, decision?.id)}
            />
          </Panel>

          <Panel
            title="Observation timeline"
            icon={<Satellite size={15} />}
            subtitle="When each record was observed and when it became available. Satellite products arrive hours after acquisition."
          >
            {ws.evidence.loading && !evidence.length ? <LoadingState /> : <ObservationTimeline items={evidence} markers={markers} />}
          </Panel>

          <Panel title="Evidence discrepancies" icon={<AlertTriangle size={15} />} subtitle="As assessed in the current decision record">
            {!decision ? (
              <EmptyState title="Not yet assessed">Assess the incident to see discrepancies between evidence sources.</EmptyState>
            ) : (
              <ul className="discrepancy-list">
                {discrepancies.map((entry) => (
                  <li key={entry.key} className="discrepancy">
                    <div className="assess-top">
                      <strong>{entry.label}</strong>
                      <AssessmentBadge status={entry.assessment.status} />
                    </div>
                    <p className="muted">{entry.assessment.reasons.map((r) => reasonExplanation(r) ?? r).join(" ")}</p>
                    {entry.relations.length > 0 && (
                      <ul className="relation-lines">
                        {entry.relations.map((r) => (
                          <li key={r.evidenceId + r.relation}>
                            <Badge tone={r.relation === "contradicts" ? "orange" : r.relation === "contextual" ? "violet" : "blue"}>{r.relation}</Badge> {r.note}
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="chip-row">
                      {entry.assessment.evidence_ids.map((id) => (
                        <EvidenceChip key={id} id={id} decisionId={decision.id} />
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Evidence sources" icon={<Waves size={15} />} subtitle={`${evidence.length} records · all synthetic`}>
            <ul className="report-list">
              {evidence.map((e) => (
                <li key={e.id}>
                  <button className="report-item" onClick={() => openEvidence(e.id, decision?.id)}>
                    <span className={`report-dot tone-${e.sourceType === "satellite_observation" ? "orange" : e.sourceType === "ais" ? "blue" : "teal"}`} />
                    <span className="report-main">
                      <strong>{e.title}</strong>
                      <span className="muted small">
                        observed {formatTimeUtc(e.observed_at)} · available {formatTimeUtc(e.available_at)} · {e.authentication === "unknown" ? "not authenticated" : e.authentication}
                      </span>
                    </span>
                    {decision && !decision.evidenceIds.includes(e.id) ? <Badge tone="orange">New</Badge> : <Badge tone="slate">Synthetic</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="ws-side">
          <WorkflowSteps steps={steps} title="Incident review workflow" />
          {ws.actionError ? <ErrorState error={ws.actionError} compact /> : null}
          {ws.decisionLoading && !decision ? (
            <LoadingState label="Restoring decision record" />
          ) : ws.decisionError ? (
            <ErrorState error={ws.decisionError} />
          ) : decision ? (
            <DecisionPanel decision={decision} previous={ws.previous} />
          ) : (
            <div className="decision decision-empty">
              <EmptyState title="No assessment yet">Assess the incident to see the proposed review action. Unmatched radar detections are never treated as proof of malicious activity.</EmptyState>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
