import { useMemo, useState } from "react";
import { History, Loader2, MessageSquarePlus, Play, RefreshCw, X } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { useScenarioWorkspace } from "../../hooks/useScenarioWorkspace";
import { HUMANITARIAN_SCENARIO_ID } from "../../services/api";
import { categoryLabel } from "../../services/transforms";
import { OperationalMap } from "../../components/map/OperationalMap";
import { DecisionPanel } from "../../components/decisions/DecisionPanel";
import { WorkflowSteps, type WorkflowStep } from "../../components/decisions/WorkflowSteps";
import { ScenarioHeader } from "../../components/common/ScenarioHeader";
import { AssessmentBadge, Badge, EmptyState, ErrorState, LoadingState, Tabs } from "../../components/common/ui";
import { formatTimeUtc } from "../../components/common/format";
import { ReportForm } from "../reporting/ReportForm";
import { humanitarianLayers, LEINSTER_BOUNDS } from "./layers";
import { navigate } from "../../hooks/useHashRoute";

type Tab = "decision" | "options" | "observations";

/** Map-first workspace: the map fills the screen; everything else lives in the right rail. */
export function HumanitarianWorkspace() {
  const { api, openEvidence } = useApp();
  const ws = useScenarioWorkspace(HUMANITARIAN_SCENARIO_ID, { services: true });
  const [focusedActionId, setFocusedActionId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("decision");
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
  const openForm = () => {
    setTab("observations");
    setFormOpen(true);
  };
  const evaluate = async () => {
    if (await ws.evaluate()) setTab("decision");
  };
  const reassess = async () => {
    if (await ws.reassessWithReports(pending.map((r) => r.id))) {
      setFormOpen(false);
      setTab("decision");
    }
  };

  const steps: WorkflowStep[] = [
    {
      label: "Baseline",
      detail: "Ask the backend to assess the candidate corridors.",
      state: decision ? "done" : "current",
      action: (
        <button className="btn btn-primary btn-sm" onClick={() => void evaluate()} disabled={writeDisabled} data-testid="evaluate-baseline">
          {ws.busy === "evaluate" ? <Loader2 size={13} className="spin" /> : <Play size={13} />} Evaluate baseline
        </button>
      ),
    },
    {
      label: "Observation",
      detail: "Report a ground observation against a corridor.",
      state: !decision ? "pending" : pending.length || decision.reportIds.length ? "done" : "current",
      action: (
        <button className="btn btn-primary btn-sm" onClick={openForm} disabled={ws.offline}>
          <MessageSquarePlus size={13} /> Add observation
        </button>
      ),
    },
    {
      label: "Reassess",
      detail: `${pending.length} new report${pending.length === 1 ? "" : "s"} not yet assessed.`,
      state: !decision || (!pending.length && !decision.supersedes) ? "pending" : pending.length ? "current" : "done",
      action: (
        <button className="btn btn-primary btn-sm" onClick={() => void reassess()} disabled={writeDisabled} data-testid="reassess">
          {ws.busy === "reassess" ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Reassess
        </button>
      ),
    },
    {
      label: "Trace",
      detail: "The recommendation changed. Compare both records.",
      state: decision?.supersedes && !pending.length ? "current" : "pending",
      action: (
        <button className="btn btn-ghost btn-sm" onClick={() => navigate("history")}>
          <History size={13} /> Decision history
        </button>
      ),
    },
  ];

  return (
    <div className="workspace map-workspace">
      <ScenarioHeader scenario={scenario}>
        {decision && (
          <button className="btn btn-ghost btn-sm" onClick={() => void evaluate()} disabled={writeDisabled} title="Start a new lineage from a fresh baseline">
            <RefreshCw size={13} /> New baseline
          </button>
        )}
      </ScenarioHeader>

      <div className="map-layout">
        <div className="map-frame">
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
              else if (typeof properties.actionId === "string") {
                setFocusedActionId(properties.actionId);
                setTab("options");
              }
            }}
          />
        </div>

        <aside className="rail" aria-label="Decision and workflow">
          <WorkflowSteps steps={steps} />
          {ws.actionError && !formOpen ? <ErrorState error={ws.actionError} compact /> : null}

          <section className="panel rail-panel">
            <Tabs<Tab>
              tabs={[
                { id: "decision", label: "Decision" },
                { id: "options", label: `Options (${scenario.candidates.length})` },
                { id: "observations", label: `Observations (${reports.length})` },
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
                <DecisionPanel decision={decision} previous={ws.previous} focusedActionId={focusedActionId} onFocusAction={setFocusedActionId} />
              ) : (
                <div className="panel-body">
                  <EmptyState title="No decision yet">Evaluate the baseline to see the first recommendation.</EmptyState>
                </div>
              ))}

            {tab === "options" && (
              <div className="panel-body">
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
                          <span className="muted small">{excluded ? excluded.reason : `Priority ${candidate.priority ?? "—"} · simulated corridor`}</span>
                        </div>
                        {proposed ? (
                          <Badge tone="teal" strong>
                            Shortlisted
                          </Badge>
                        ) : excluded ? (
                          <Badge tone="orange" strong>
                            Held
                          </Badge>
                        ) : entry ? (
                          <AssessmentBadge status={entry.assessment.status} />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                <p className="muted small">Straight connectors between simulated hubs, not driving routes.</p>
              </div>
            )}

            {tab === "observations" && (
              <div className="panel-body">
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
                ) : (
                  <>
                    {reports.length === 0 ? (
                      <EmptyState title="No ground observations" />
                    ) : (
                      <ul className="report-list">
                        {reports.map((r) => (
                          <li key={r.id}>
                            <button className="report-item" onClick={() => openEvidence(r.id, decision?.id)}>
                              <span className={`report-dot ${r.category === "possible_access_restriction" ? "tone-orange" : "tone-blue"}`} />
                              <span className="report-main">
                                <strong>{categoryLabel(r.category)}</strong>
                                <span className="muted small">
                                  {scenario.candidates.find((c) => c.id === r.candidateId)?.name ?? r.candidateId} · {formatTimeUtc(r.observedAt)} · unverified
                                </span>
                              </span>
                              {!decision?.reportIds.includes(r.id) && <Badge tone="orange">Not assessed</Badge>}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <button className="btn btn-ghost btn-sm align-start" onClick={openForm} disabled={ws.offline} data-testid="open-report-form">
                      <MessageSquarePlus size={13} /> Add observation
                    </button>
                  </>
                )}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
