import { useEffect, useMemo, useState } from "react";
import { useApp } from "../../app/AppContext";
import { useAsync } from "../../hooks/useAsync";
import type { DataOrigin, Evidence, ScenarioSummary } from "../../types/contracts";
import { AssessmentBadge, Badge, EmptyState, ErrorState, LoadingState, OriginBadge, Panel } from "../../components/common/ui";
import { AUTHENTICATION_META } from "../../components/common/vocabulary";
import { formatUtc } from "../../components/common/format";

export function EvidencePage() {
  const { api, revision, heads, decisions, registerEvidence, registerDecisions, openEvidence, setActiveScenario, markRetrieved } = useApp();
  const scenarios = useAsync(() => api.listScenarios(), [api]);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<DataOrigin | "all">("all");
  const selected: ScenarioSummary | undefined = scenarios.data?.items.find((s) => s.id === scenarioId) ?? scenarios.data?.items[0];

  const evidence = useAsync<Evidence[]>(() => (selected ? api.listEvidence(selected.id) : Promise.resolve([])), [api, selected?.id, revision]);
  const history = useAsync(() => api.listDecisionHistory(), [api, revision]);

  useEffect(() => {
    if (evidence.data) {
      registerEvidence(evidence.data);
      markRetrieved(evidence.retrievedAt ?? undefined);
    }
  }, [evidence.data, evidence.retrievedAt, registerEvidence, markRetrieved]);
  useEffect(() => {
    if (history.data) registerDecisions(history.data.map((h) => h.decision));
  }, [history.data, registerDecisions]);
  useEffect(() => {
    if (selected) setActiveScenario(selected);
  }, [selected, setActiveScenario]);

  const current = selected && heads[selected.id] ? decisions[heads[selected.id]] : undefined;
  const rows = useMemo(() => (evidence.data ?? []).filter((e) => origin === "all" || e.origin === origin), [evidence.data, origin]);
  const origins = [...new Set((evidence.data ?? []).map((e) => e.origin))];

  if (scenarios.loading && !scenarios.data) return <LoadingState label="Loading scenarios" />;
  if (!scenarios.data) return <ErrorState error={scenarios.error} onRetry={scenarios.reload} />;

  const findingFor = (id: string) => {
    for (const entry of current?.assessments ?? []) {
      const finding = entry.assessment.findings.find((f) => f.evidence_id === id);
      if (finding) return finding.status;
    }
    return null;
  };

  return (
    <div className="workspace">
      <header className="page-head">
        <div>
          <h1>Evidence</h1>
          <p className="muted">Every record with its source, timing, authentication and classification. Select a row to open the inspector.</p>
        </div>
      </header>

      <div className="toolbar">
        <div className="tabs" role="tablist">
          {scenarios.data.items.map((s) => (
            <button key={s.id} role="tab" aria-selected={selected?.id === s.id} className={selected?.id === s.id ? "active" : ""} onClick={() => setScenarioId(s.id)}>
              {s.title}
            </button>
          ))}
        </div>
        <div className="filter">
          <span className="muted small">Classification</span>
          {(["all", ...origins] as const).map((o) => (
            <button key={o} className={`chip-toggle${origin === o ? " active" : ""}`} onClick={() => setOrigin(o)}>
              {o === "all" ? "All" : o}
            </button>
          ))}
        </div>
      </div>
      {scenarios.data.unavailable.map((u) => (
        <div className="banner banner-info" key={u.source}>
          <strong>{u.source} unavailable.</strong> {u.reason}
        </div>
      ))}

      <Panel
        title={selected?.title ?? "Evidence"}
        subtitle={current ? `Findings from current decision record ${current.id.slice(0, 8)}` : "No current decision record. Findings appear after the scenario is assessed."}
        flush
      >
        {evidence.loading && !evidence.data ? (
          <LoadingState />
        ) : evidence.error && !evidence.data ? (
          <ErrorState error={evidence.error} onRetry={evidence.reload} />
        ) : rows.length === 0 ? (
          <EmptyState title="No evidence records" />
        ) : (
          <div className="table-wrap">
            <table className="table" data-testid="evidence-table">
              <thead>
                <tr>
                  <th>Record</th>
                  <th>Classification</th>
                  <th>Source</th>
                  <th>Observed</th>
                  <th>Available</th>
                  <th>Authentication</th>
                  <th>Finding</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => {
                  const finding = findingFor(e.id);
                  const auth = AUTHENTICATION_META[e.authentication] ?? AUTHENTICATION_META.unknown;
                  return (
                    <tr key={e.id} className="clickable" onClick={() => openEvidence(e.id, current?.id)} tabIndex={0} onKeyDown={(k) => k.key === "Enter" && openEvidence(e.id, current?.id)}>
                      <td>
                        <strong>{e.title}</strong>
                        <div className="muted small mono">{e.kind}</div>
                      </td>
                      <td>
                        <OriginBadge origin={e.origin} />
                      </td>
                      <td className="small">{e.provenance?.publishing_organisation ?? e.source}</td>
                      <td className="small nowrap">{formatUtc(e.observed_at)}</td>
                      <td className="small nowrap">{formatUtc(e.available_at)}</td>
                      <td>
                        <Badge tone={auth.tone}>{auth.label}</Badge>
                      </td>
                      <td>{finding ? <AssessmentBadge status={finding} /> : <span className="muted small">Not assessed</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
