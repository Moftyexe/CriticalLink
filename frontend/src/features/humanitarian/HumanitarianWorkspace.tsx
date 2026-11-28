import { useMemo, useState } from "react";
import { History, Loader2, MapPinned, MessageSquarePlus, Play, RefreshCw, Route as RouteIcon, X } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { useScenarioWorkspace } from "../../hooks/useScenarioWorkspace";
import { HUMANITARIAN_SCENARIO_ID } from "../../services/api";
import { categoryLabel } from "../../services/transforms";
import { OperationalMap } from "../../components/map/OperationalMap";
import { DecisionPanel } from "../../components/decisions/DecisionPanel";
import { WorkflowSteps, type WorkflowStep } from "../../components/decisions/WorkflowSteps";
import { ScenarioHeader } from "../../components/common/ScenarioHeader";
import { AssessmentBadge, Badge, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from "../../components/common/ui";
import { formatTimeUtc, shortId } from "../../components/common/format";
import { ReportForm } from "../reporting/ReportForm";
import { humanitarianLayers, LEINSTER_BOUNDS } from "./layers";
import { navigate } from "../../hooks/useHashRoute";

export function HumanitarianWorkspace() {
  const { api, openEvidence } = useApp();
  const ws = useScenarioWorkspace(HUMANITARIAN_SCENARIO_ID, { services: true });
  const [focusedActionId, setFocusedActionId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<[number, number] | null>(null);

  const scenario = ws.scenario.data;
  const services = ws.services.data?.state === "available" ? ws.services.data.data : [];
  const reports = ws.reports.data ?? [];

  const layers = useMemo(
    () =>
      scenario
        ? humanitarianLayers({ scenario, decision: ws.decision, services, reports, focusedActionId, draftLocation: formOpen ? draft : null })
        : [],
    [scenario, ws.decision, services, reports, focusedActionId, draft, formOpen],
  );

  if (ws.scenario.loading && !scenario) return <LoadingState label="Loading humanitarian scenario" />;
  if (!scenario) return <ErrorState error={ws.scenario.error} onRetry={ws.scenario.reload} />;

  const decision = ws.decision;
  const pending = ws.pendingReports;
  const writeDisabled = ws.offline || !!ws.busy;
  const steps: WorkflowStep[] = [
    {
      label: "Evaluate baseline",
      detail: decision
        ? `Baseline recorded${decision.supersedes ? "" : ` as ${shortId(decision.id)}`} at exercise time ${formatTimeUtc(scenario.exerciseClock?.baselineDecisionTime)}`
        : "Ask the backend to assess candidate corridors with no ground reports.",
      state: decision ? "done" : "current",
      action: !decision && (
        <button className="btn btn-primary btn-sm" onClick={() => void ws.evaluate()} disabled={writeDisabled} data-testid="evaluate-baseline">
          {ws.busy === "evaluate" ? <Loader2 size={13} className="spin" /> : <Play size={13} />} Evaluate baseline
        </button>
      ),
    },
    {
      label: "Submit ground observation",
      detail: pending.length
        ? `${pending.length} unverified report${pending.length > 1 ? "s" : ""} not yet assessed`
        : decision?.reportIds.length
          ? `${decision.reportIds.length} report(s) included in the current record`
          : "Record a synthetic observation against a corridor.",
      state: !decision ? "pending" : pending.length || decision.reportIds.length ? "done" : "current",
      action: decision && !pending.length && (
        <button className="btn btn-ghost btn-sm" onClick={() => setFormOpen(true)} disabled={ws.offline}>
          <MessageSquarePlus size={13} /> New observation
        </button>
      ),
    },
    {
      label: "Reassess decision",
      detail: decision?.supersedes ? "Backend issued a new record that supersedes the baseline." : "Backend re-evaluates with the new evidence at 12:10Z.",
      state: !decision || (!pending.length && !decision.supersedes) ? "pending" : pending.length ? "current" : "done",
      action: pending.length > 0 && (
        <button
          className="btn btn-primary btn-sm"
          onClick={() => void ws.reassessWithReports(pending.map((r) => r.id))}
          disabled={writeDisabled}
          data-testid="reassess"
        >
          {ws.busy === "reassess" ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Reassess with {pending.length} new report{pending.length > 1 ? "s" : ""}
        </button>
      ),
    },
    {
      label: "Trace the change",
      detail: "Compare the previous and updated records in decision history.",
      state: decision?.supersedes ? "current" : "pending",
      action: (
        <button className="btn btn-ghost btn-sm" onClick={() => navigate("history")}>
          <History size={13} /> Open decision history
        </button>
      ),
    },
  ];

  return (
    <div className="workspace">
      <ScenarioHeader scenario={scenario}>
        {decision && (
          <button className="btn btn-ghost btn-sm" onClick={() => void ws.evaluate()} disabled={writeDisabled} title="Start a new lineage from a fresh baseline">
            <RefreshCw size={13} /> New baseline
          </button>
        )}
      </ScenarioHeader>

      <div className="ws-grid">
        <div className="ws-main">
          <Panel
            title="Operational map"
            icon={<MapPinned size={15} />}
            subtitle="Wexford and Kilkenny · EMSR860 areas of interest, simulated hubs and illustrative corridors"
            className="map-panel"
            flush
            actions={ws.services.data?.state === "not_provided" && <Badge tone="slate" title={ws.services.data.reason}>Service locations not provided</Badge>}
          >
            <OperationalMap
              layers={layers}
              bounds={LEINSTER_BOUNDS}
              ariaLabel="Humanitarian operational map"
              pickMode={picking}
              onPick={(c) => {
                setDraft(c);
                setPicking(false);
              }}
              onFeatureClick={({ properties }) => {
                if (typeof properties.evidenceId === "string") openEvidence(properties.evidenceId, decision?.id);
                else if (typeof properties.actionId === "string") setFocusedActionId(properties.actionId);
              }}
            />
          </Panel>

          <div className="ws-row">
            <Panel title="Assistance options" icon={<RouteIcon size={15} />} subtitle="Candidate actions from the scenario. Status from the backend.">
              <ul className="option-list">
                {scenario.candidates.map((candidate) => {
                  const entry = decision?.assessments.find((a) => a.actionId === candidate.id);
                  const excluded = decision?.excludedActions.find((e) => e.actionId === candidate.id);
                  const proposed = decision?.proposedActionId === candidate.id;
                  return (
                    <li
                      key={candidate.id}
                      className={`option${proposed ? " option-proposed" : ""}${excluded ? " option-held" : ""}${focusedActionId === candidate.id ? " focused" : ""}`}
                      onMouseEnter={() => setFocusedActionId(candidate.id)}
                      onMouseLeave={() => setFocusedActionId(null)}
                    >
                      <div className="option-main">
                        <strong>{candidate.name}</strong>
                        <span className="muted small">
                          Exercise priority {candidate.priority ?? "—"} · <OriginBadge origin="simulated" /> corridor
                        </span>
                        {excluded && <span className="option-reason">{excluded.reason}</span>}
                      </div>
                      <div className="option-side">
                        {proposed && <Badge tone="teal" strong>Shortlisted</Badge>}
                        {excluded && <Badge tone="orange" strong>Held</Badge>}
                        {entry ? <AssessmentBadge status={entry.assessment.status} /> : <Badge tone="slate">Not assessed</Badge>}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="muted small">Lines are straight connectors between simulated hubs, not driving routes. Travel time and physical access are unverified.</p>
            </Panel>

            <Panel
              title="Ground observations"
              icon={<MessageSquarePlus size={15} />}
              subtitle={`${reports.length} unverified synthetic report${reports.length === 1 ? "" : "s"}`}
              actions={
                !formOpen && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setFormOpen(true)} disabled={ws.offline} data-testid="open-report-form">
                    <MessageSquarePlus size={13} /> Submit observation
                  </button>
                )
              }
            >
              {formOpen ? (
                <div className="inline-form">
                  <div className="inline-form-head">
                    <strong>New ground observation</strong>
                    <button
                      className="icon-btn"
                      aria-label="Close form"
                      onClick={() => {
                        setFormOpen(false);
                        setPicking(false);
                      }}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <ReportForm
                    scenario={scenario}
                    capabilities={api.capabilities}
                    location={draft}
                    onLocationChange={setDraft}
                    picking={picking}
                    onTogglePick={() => setPicking((p) => !p)}
                    onSubmit={ws.submitReport}
                    submitting={ws.busy === "submit"}
                    error={ws.busy === null ? (ws.actionError as unknown) : null}
                    disabled={ws.offline}
                    disabledReason="Backend unreachable. Reports cannot be submitted."
                    bounds={LEINSTER_BOUNDS}
                    onDone={() => setDraft(null)}
                  />
                </div>
              ) : reports.length === 0 ? (
                <EmptyState title="No ground observations">Submit a synthetic observation to see how new evidence changes the recommendation.</EmptyState>
              ) : (
                <ul className="report-list">
                  {reports.map((r) => {
                    const included = decision?.reportIds.includes(r.id);
                    return (
                      <li key={r.id}>
                        <button className="report-item" onClick={() => openEvidence(r.id, decision?.id)}>
                          <span className={`report-dot ${r.category === "possible_access_restriction" ? "tone-orange" : "tone-blue"}`} />
                          <span className="report-main">
                            <strong>{categoryLabel(r.category)}</strong>
                            <span className="muted small">
                              {scenario.candidates.find((c) => c.id === r.candidateId)?.name ?? r.candidateId} · observed {formatTimeUtc(r.observedAt)}
                            </span>
                          </span>
                          <Badge tone="slate">Unverified</Badge>
                          {included ? <Badge tone="blue">Assessed</Badge> : <Badge tone="orange">Pending reassessment</Badge>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
          </div>
        </div>

        <div className="ws-side">
          <WorkflowSteps steps={steps} />
          {ws.actionError && !formOpen ? <ErrorState error={ws.actionError} compact /> : null}
          {ws.decisionLoading && !decision ? (
            <LoadingState label="Restoring decision record" />
          ) : ws.decisionError ? (
            <ErrorState error={ws.decisionError} />
          ) : decision ? (
            <DecisionPanel decision={decision} previous={ws.previous} focusedActionId={focusedActionId} onFocusAction={setFocusedActionId} />
          ) : (
            <div className="decision decision-empty">
              <EmptyState title="No decision evaluated">
                The backend has not been asked to assess this scenario yet. Evaluate the baseline to see the initial recommendation.
              </EmptyState>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
