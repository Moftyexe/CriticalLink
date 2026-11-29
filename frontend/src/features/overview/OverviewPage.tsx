import { useEffect } from "react";
import { Anchor, ArrowRight, GitCompare, Hand, LifeBuoy } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { useAsync } from "../../hooks/useAsync";
import { navigate } from "../../hooks/useHashRoute";
import type { DecisionHistoryEntry, Evidence, ObservationReport, ScenarioSummary } from "../../types/contracts";
import { Badge, DecisionStatusBadge, EmptyState, ErrorState, LoadingState, Panel } from "../../components/common/ui";
import { decisionStatus } from "../../components/common/vocabulary";
import { formatRelative, formatUtc } from "../../components/common/format";

interface OverviewData {
  scenarios: ScenarioSummary[];
  unavailable: Array<{ source: string; reason: string }>;
  evidence: Record<string, Evidence[]>;
  evidenceErrors: Record<string, string>;
  reports: ObservationReport[];
  history: DecisionHistoryEntry[];
  historyError: string | null;
}

export function OverviewPage() {
  const { api, revision, heads, registerEvidence, registerDecisions, setActiveScenario, markRetrieved } = useApp();
  const data = useAsync<OverviewData>(async () => {
    const list = await api.listScenarios();
    const evidence: Record<string, Evidence[]> = {};
    const evidenceErrors: Record<string, string> = {};
    let reports: ObservationReport[] = [];
    await Promise.all(
      list.items.map(async (s) => {
        try {
          evidence[s.id] = await api.listEvidence(s.id);
          if (s.domain === "humanitarian") reports = reports.concat(await api.listReports(s.id));
        } catch (error) {
          evidenceErrors[s.id] = error instanceof Error ? error.message : String(error);
        }
      }),
    );
    let history: DecisionHistoryEntry[] = [];
    let historyError: string | null = null;
    try {
      history = await api.listDecisionHistory();
    } catch (error) {
      historyError = error instanceof Error ? error.message : String(error);
    }
    return { scenarios: list.items, unavailable: list.unavailable, evidence, evidenceErrors, reports, history, historyError };
  }, [api, revision]);

  useEffect(() => setActiveScenario(null), [setActiveScenario]);
  useEffect(() => {
    if (!data.data) return;
    registerEvidence(Object.values(data.data.evidence).flat());
    registerDecisions(data.data.history.map((h) => h.decision));
    markRetrieved(data.retrievedAt ?? undefined);
  }, [data.data, data.retrievedAt, registerEvidence, registerDecisions, markRetrieved]);

  if (data.loading && !data.data) return <LoadingState label="Loading operational overview" />;
  if (!data.data) return <ErrorState error={data.error} onRetry={data.reload} />;
  const d = data.data;

  const byId = new Map(d.history.map((h) => [h.decision.id, h.decision]));
  // Demo order: the humanitarian replay leads; maritime shows the same engine on a second domain.
  const ordered = [...d.scenarios].sort((a, b) => Number(b.domain === "humanitarian") - Number(a.domain === "humanitarian"));
  const current = ordered.map((s) => ({ scenario: s, decision: heads[s.id] ? byId.get(heads[s.id]) ?? null : null }));
  const pending = current.filter((c) => c.decision?.status === "human_review");
  const changes = d.history.filter((h) => h.previous && (h.statusChanged || h.actionChanged)).slice(0, 5);
  const allEvidence = Object.values(d.evidence).flat();
  const unverifiedReports = d.reports.filter((r) => r.status === "unverified_claim").length;
  const byOrigin = allEvidence.reduce<Record<string, number>>((acc, e) => ({ ...acc, [e.origin]: (acc[e.origin] ?? 0) + 1 }), {});

  const metrics = [
    { label: "Scenarios loaded", value: d.scenarios.length, note: d.unavailable.length ? `${d.unavailable.length} source unavailable` : "historical and synthetic" },
    { label: "Evidence records", value: allEvidence.length, note: Object.entries(byOrigin).map(([o, n]) => `${n} ${o}`).join(" · ") || "none" },
    { label: "Pending human review", value: pending.length, note: `${unverifiedReports} unverified report${unverifiedReports === 1 ? "" : "s"}` },
    { label: "Decision records", value: d.history.length, note: d.history[0] ? `latest ${formatRelative(d.history[0].decision.recordedAt)}` : "none recorded" },
  ];

  return (
    <div className="workspace overview">
      <header className="page-head">
        <div>
          <h1>Operational overview</h1>
          <p className="muted">Evidence is assessed by the backend. Decisions are recorded, explained and reassessed when evidence changes.</p>
        </div>
      </header>

      <div className="metrics" data-testid="metrics">
        {metrics.map((m) => (
          <div className="metric" key={m.label}>
            <span className="metric-label">{m.label}</span>
            <strong className="metric-value">{m.value}</strong>
            <span className="metric-note">{m.note}</span>
          </div>
        ))}
      </div>

      {d.unavailable.map((u) => (
        <div className="banner banner-info" key={u.source}>
          <strong>{u.source} unavailable.</strong> {u.reason}
        </div>
      ))}

      <div className="overview-grid">
        <Panel title="Scenarios" subtitle="Demonstration incidents. None represents current conditions.">
          <div className="scenario-cards">
            {current.map(({ scenario, decision }, index) => (
              <button
                key={scenario.id}
                className={`scenario-card${index === 0 ? " scenario-card-lead" : ""}`}
                onClick={() => navigate(scenario.domain === "maritime" ? "maritime" : "humanitarian")}
                data-testid={`scenario-card-${scenario.domain}`}
              >
                <div className="scenario-card-top">
                  <span className="scenario-card-icon">{scenario.domain === "maritime" ? <Anchor size={16} /> : <LifeBuoy size={16} />}</span>
                  <span className="domain-tag">{scenario.domain}</span>
                  <span className="muted small">{scenario.origins.join(" · ")}</span>
                  {index === 0 && (
                    <Badge tone="teal" strong>
                      Start here
                    </Badge>
                  )}
                </div>
                <strong>{scenario.title}</strong>
                <span className="scenario-card-pitch">
                  {scenario.domain === "humanitarian"
                    ? "Replay of Copernicus EMS activation EMSR860. Unverified ground reports change the recommendation only through backend reassessment."
                    : "The same evidence and decision engine on a second domain. Shows why a vessel that looks dark may not be."}
                </span>
                <span className="muted small">
                  {scenario.region} · {scenario.referenceDate ? formatUtc(scenario.referenceDate, { dateOnly: true }) : "date unknown"}
                </span>
                <div className="scenario-card-foot">
                  {decision ? <DecisionStatusBadge status={decision.status} /> : <Badge tone="slate">Not yet assessed</Badge>}
                  <span className="muted small">{d.evidence[scenario.id]?.length ?? 0} evidence records</span>
                  {d.evidenceErrors[scenario.id] && <Badge tone="red">Evidence failed to load</Badge>}
                  <span className="card-open">
                    Open workspace <ArrowRight size={13} />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Pending reviews" icon={<Hand size={15} />} subtitle="Current records with status human_review">
          {pending.length === 0 ? (
            <EmptyState title="No pending reviews">No current decision record requires human review.</EmptyState>
          ) : (
            <ul className="feed">
              {pending.map(({ scenario, decision }) => (
                <li key={scenario.id}>
                  <button onClick={() => navigate(scenario.domain === "maritime" ? "maritime" : "humanitarian")}>
                    <strong>{scenario.title}</strong>
                    <span className="muted small">
                      Proposed: {decision!.candidates.find((c) => c.id === decision!.proposedActionId)?.name ?? "no option shortlisted"}
                    </span>
                    <span className="muted small">{decision!.unresolvedUncertainties[0]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Recent decision changes"
          icon={<GitCompare size={15} />}
          actions={
            <button className="btn btn-ghost btn-sm" onClick={() => navigate("history")}>
              History <ArrowRight size={13} />
            </button>
          }
        >
          {d.historyError ? (
            <ErrorState error={new Error(d.historyError)} compact />
          ) : changes.length === 0 ? (
            <EmptyState title="No changed recommendations">Reassess a scenario after new evidence to see a traced change.</EmptyState>
          ) : (
            <ul className="feed">
              {changes.map((h) => {
                const name = (id: string | null, from = h.decision) => from.candidates.find((c) => c.id === id)?.name ?? "no option";
                return (
                  <li key={h.decision.id}>
                    <button onClick={() => navigate("history")}>
                      <span className="change-line">
                        {name(h.previous!.proposedActionId, h.previous!)} <ArrowRight size={12} /> <strong>{name(h.decision.proposedActionId)}</strong>
                      </span>
                      <span className="muted small">
                        {decisionStatus(h.previous!.status).label} → {decisionStatus(h.decision.status).label} · {h.addedEvidenceIds.length} new evidence ·{" "}
                        {formatRelative(h.decision.recordedAt)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

      </div>
    </div>
  );
}
