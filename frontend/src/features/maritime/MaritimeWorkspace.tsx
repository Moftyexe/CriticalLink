import { useMemo, useState } from "react";
import { DownloadCloud, History, Loader2, Play, RefreshCw } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { useScenarioWorkspace } from "../../hooks/useScenarioWorkspace";
import { MARITIME_SCENARIO_ID } from "../../services/api";
import { OperationalMap } from "../../components/map/OperationalMap";
import { DecisionPanel } from "../../components/decisions/DecisionPanel";
import { WorkflowSteps, type WorkflowStep } from "../../components/decisions/WorkflowSteps";
import { ObservationTimeline } from "../../components/evidence/ObservationTimeline";
import { ScenarioHeader } from "../../components/common/ScenarioHeader";
import { AssessmentBadge, Badge, EmptyState, ErrorState, LoadingState, Tabs } from "../../components/common/ui";
import { reasonExplanation } from "../../components/common/vocabulary";
import { formatTimeUtc } from "../../components/common/format";
import { navigate } from "../../hooks/useHashRoute";
import { CELTIC_SEA_BOUNDS, maritimeLabels, maritimeLayers } from "./layers";

type Tab = "decision" | "timeline" | "discrepancies" | "sources";

/** Map-first workspace: the map fills the screen; everything else lives in the right rail. */
export function MaritimeWorkspace() {
  const { openEvidence } = useApp();
  const ws = useScenarioWorkspace(MARITIME_SCENARIO_ID);
  const [tab, setTab] = useState<Tab>("decision");
  const scenario = ws.scenario.data;
  const evidence = ws.evidence.data ?? [];
  const decision = ws.decision;

  const layers = useMemo(() => (scenario ? maritimeLayers(scenario, evidence, decision) : []), [scenario, evidence, decision]);
  const labels = useMemo(() => maritimeLabels(evidence, decision), [evidence, decision]);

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
  const openDiscrepancies = decision?.assessments.filter((a) => a.assessment.status !== "discrepancy_explained" && a.assessment.status !== "consistent").length ?? 0;
  const evaluate = async () => {
    if (await ws.evaluate()) setTab("decision");
  };
  const retrieve = async () => {
    if (await ws.retrieveAdditionalEvidence()) setTab("sources");
  };
  const reassess = async () => {
    if (await ws.reassessWithEvidence(unassessed.map((e) => e.id))) setTab("decision");
  };

  const steps: WorkflowStep[] = [
    {
      label: "Assess",
      detail: "Assess the evidence available at 09:00Z.",
      state: decision ? "done" : "current",
      action: (
        <button className="btn btn-primary btn-sm" onClick={() => void evaluate()} disabled={writeDisabled} data-testid="evaluate-incident">
          {ws.busy === "evaluate" ? <Loader2 size={13} className="spin" /> : <Play size={13} />} Assess incident
        </button>
      ),
    },
    {
      label: "Evidence",
      detail: "Request the second AIS feed and the operator's fault location.",
      state: !decision ? "pending" : unassessed.length || decision.supersedes ? "done" : "current",
      action: (
        <button className="btn btn-primary btn-sm" onClick={() => void retrieve()} disabled={writeDisabled} data-testid="retrieve-evidence">
          {ws.busy === "retrieve" ? <Loader2 size={13} className="spin" /> : <DownloadCloud size={13} />} Retrieve evidence
        </button>
      ),
    },
    {
      label: "Reassess",
      detail: `${unassessed.length} new item${unassessed.length === 1 ? "" : "s"} not yet assessed.`,
      state: !decision || (!unassessed.length && !decision.supersedes) ? "pending" : unassessed.length ? "current" : "done",
      action: (
        <button className="btn btn-primary btn-sm" onClick={() => void reassess()} disabled={writeDisabled} data-testid="reassess-maritime">
          {ws.busy === "reassess" ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Reassess
        </button>
      ),
    },
    {
      label: "Trace",
      detail: "The recommendation changed. Compare both records.",
      state: decision?.supersedes && !unassessed.length ? "current" : "pending",
      action: (
        <button className="btn btn-ghost btn-sm" onClick={() => navigate("history")}>
          <History size={13} /> Decision history
        </button>
      ),
    },
  ];

  const markers = [
    { label: "Decision 09:00Z", at: "2026-03-14T09:00:00Z", tone: "teal" as const },
    ...(decision?.supersedes || unassessed.length ? [{ label: "Reassessment 10:30Z", at: "2026-03-14T10:30:00Z", tone: "teal" as const }] : []),
  ];

  return (
    <div className="workspace map-workspace">
      <ScenarioHeader scenario={scenario} />

      <div className="map-layout">
        <div className="map-frame">
          <OperationalMap
            layers={layers}
            bounds={CELTIC_SEA_BOUNDS}
            ariaLabel="Maritime incident map"
            labels={labels}
            onFeatureClick={({ properties }) => typeof properties.evidenceId === "string" && openEvidence(properties.evidenceId, decision?.id)}
          />
        </div>

        <aside className="rail" aria-label="Decision and workflow">
          <WorkflowSteps steps={steps} />
          {ws.actionError ? <ErrorState error={ws.actionError} compact /> : null}

          <section className="panel rail-panel">
            <Tabs<Tab>
              tabs={[
                { id: "decision", label: "Decision" },
                { id: "timeline", label: "Timeline" },
                { id: "discrepancies", label: decision ? `Issues (${openDiscrepancies})` : "Issues" },
                { id: "sources", label: `Sources (${evidence.length})` },
              ]}
              active={tab}
              onChange={setTab}
            />

            {tab === "decision" &&
              (ws.decisionLoading && !decision ? (
                <LoadingState label="Restoring decision record" />
              ) : ws.decisionError ? (
                <ErrorState error={ws.decisionError} />
              ) : decision ? (
                <DecisionPanel decision={decision} previous={ws.previous} />
              ) : (
                <div className="panel-body">
                  <EmptyState title="No assessment yet">Assess the incident to see the proposed review action.</EmptyState>
                </div>
              ))}

            {tab === "timeline" && (
              <div className="panel-body">
                {ws.evidence.loading && !evidence.length ? <LoadingState /> : <ObservationTimeline items={evidence} markers={markers} />}
                <p className="muted small">Satellite products arrive hours after acquisition. Sentinel-1 gives snapshots, not continuous monitoring.</p>
              </div>
            )}

            {tab === "discrepancies" && (
              <div className="panel-body">
                {!decision ? (
                  <EmptyState title="Not yet assessed" />
                ) : (
                  <ul className="discrepancy-list">
                    {decision.assessments.map((entry) => (
                      <li key={entry.key} className="discrepancy">
                        <div className="assess-top">
                          <strong>{entry.label}</strong>
                          <AssessmentBadge status={entry.assessment.status} />
                        </div>
                        <p className="muted">{entry.assessment.reasons.map((r) => reasonExplanation(r) ?? r).join(" ")}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {tab === "sources" && (
              <div className="panel-body">
                <ul className="report-list">
                  {evidence.map((e) => (
                    <li key={e.id}>
                      <button className="report-item" onClick={() => openEvidence(e.id, decision?.id)}>
                        <span className={`report-dot tone-${e.sourceType === "satellite_observation" ? "orange" : e.sourceType === "ais" ? "blue" : "teal"}`} />
                        <span className="report-main">
                          <strong>{e.title}</strong>
                          <span className="muted small">
                            observed {formatTimeUtc(e.observed_at)} · available {formatTimeUtc(e.available_at)}
                          </span>
                        </span>
                        {decision && !decision.evidenceIds.includes(e.id) && <Badge tone="orange">New</Badge>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
