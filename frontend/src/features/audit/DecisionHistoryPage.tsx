import { useEffect, useMemo, useState } from "react";
import { ArrowRight, GitBranch, History, Minus, Plus } from "lucide-react";
import { useApp } from "../../app/AppContext";
import { useAsync } from "../../hooks/useAsync";
import type { DecisionHistoryEntry, DecisionResult } from "../../types/contracts";
import { DecisionStatusBadge, EmptyState, ErrorState, EvidenceChip, LoadingState, Panel, SectionLabel } from "../../components/common/ui";
import { formatRelative, formatUtc, shortId } from "../../components/common/format";

const actionName = (d: DecisionResult) => d.candidates.find((c) => c.id === d.proposedActionId)?.name ?? "No option shortlisted";

function Column({ decision, label }: { decision: DecisionResult | null; label: string }) {
  if (!decision) {
    return (
      <div className="compare-col empty">
        <SectionLabel>{label}</SectionLabel>
        <p className="muted">No earlier record. This is the first evaluation in its lineage.</p>
      </div>
    );
  }
  return (
    <div className="compare-col">
      <SectionLabel aside={<code className="muted">{shortId(decision.id)}</code>}>{label}</SectionLabel>
      <DecisionStatusBadge status={decision.status} />
      <div className="compare-action">
        <span className="muted small">Recommendation</span>
        <strong>{actionName(decision)}</strong>
      </div>
      <p className="small">{decision.rationale}</p>
      {decision.excludedActions.length > 0 && (
        <ul className="excluded compact">
          {decision.excludedActions.map((e) => (
            <li key={e.actionId}>
              <strong>{decision.candidates.find((c) => c.id === e.actionId)?.name ?? e.actionId}</strong>
              <span>{e.reason}</span>
            </li>
          ))}
        </ul>
      )}
      <dl className="kv">
        <div className="kv-row">
          <dt>Decision time</dt>
          <dd>{formatUtc(decision.decisionTime)}</dd>
        </div>
        <div className="kv-row">
          <dt>Recorded</dt>
          <dd>{formatUtc(decision.recordedAt, { seconds: true })}</dd>
        </div>
        <div className="kv-row">
          <dt>Policy</dt>
          <dd className="mono">
            {decision.policyId} v{decision.policyVersion}
          </dd>
        </div>
        <div className="kv-row">
          <dt>Assessment policies</dt>
          <dd className="mono">{[...new Set(decision.assessments.map((a) => a.assessment.traceability?.policy_version ?? a.assessment.policy_version))].join(", ")}</dd>
        </div>
        <div className="kv-row">
          <dt>Evidence considered</dt>
          <dd>{decision.evidenceIds.length}</dd>
        </div>
      </dl>
    </div>
  );
}

export function DecisionHistoryPage() {
  const { api, revision, registerDecisions, setActiveScenario } = useApp();
  const history = useAsync(() => api.listDecisionHistory(), [api, revision]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => setActiveScenario(null), [setActiveScenario]);
  useEffect(() => {
    if (history.data) registerDecisions(history.data.map((h) => h.decision));
  }, [history.data, registerDecisions]);

  const entries = history.data ?? [];
  const selected: DecisionHistoryEntry | undefined =
    entries.find((e) => e.decision.id === selectedId) ?? entries.find((e) => e.previous) ?? entries[0];

  const lineages = useMemo(() => {
    const groups = new Map<string, DecisionHistoryEntry[]>();
    for (const e of entries) groups.set(e.decision.scenarioId, [...(groups.get(e.decision.scenarioId) ?? []), e]);
    return [...groups.entries()];
  }, [entries]);

  if (history.loading && !history.data) return <LoadingState label="Loading decision history" />;
  if (history.error && !history.data) return <ErrorState error={history.error} onRetry={history.reload} />;

  return (
    <div className="workspace">
      <header className="page-head">
        <div>
          <h1>Decision history</h1>
          <p className="muted">
            Each reassessment creates a new immutable record that supersedes the previous one. Compare records to see which evidence changed and how the recommendation moved.
          </p>
        </div>
        {api.mode === "live" && <span className="muted small">Live: lists records created from this browser (no list endpoint yet).</span>}
      </header>

      {entries.length === 0 ? (
        <EmptyState title="No decision records" icon={<History size={18} />}>
          Evaluate a scenario in the Humanitarian or Maritime workspace to create the first record.
        </EmptyState>
      ) : (
        <div className="history-grid">
          <Panel title="Records" subtitle={`${entries.length} stored`} flush>
            {lineages.map(([scenarioId, items]) => (
              <div key={scenarioId} className="lineage">
                <div className="lineage-title">
                  {items[0].decision.domain} · <code>{scenarioId}</code>
                </div>
                <ul>
                  {items.map((e) => (
                    <li key={e.decision.id}>
                      <button className={`history-item${selected?.decision.id === e.decision.id ? " active" : ""}`} onClick={() => setSelectedId(e.decision.id)}>
                        <span className="history-item-top">
                          {e.decision.supersedes ? <GitBranch size={12} /> : <span className="root-dot" />}
                          <DecisionStatusBadge status={e.decision.status} />
                        </span>
                        <span className="small">{actionName(e.decision)}</span>
                        <span className="muted small">
                          {formatUtc(e.decision.decisionTime)} · recorded {formatRelative(e.decision.recordedAt)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Panel>

          {selected && (
            <Panel
              title="Record comparison"
              subtitle={
                <>
                  {selected.reassessmentReason} <span className="muted">(derived from the record diff)</span>
                </>
              }
            >
              {(selected.actionChanged || selected.statusChanged) && selected.previous && (
                <div className="decision-change">
                  <div>
                    <strong>{selected.actionChanged ? "Recommendation changed" : "Status changed"}</strong>
                    <div className="decision-change-row">
                      <span className="was">{actionName(selected.previous)}</span>
                      <ArrowRight size={13} />
                      <span className="now">{actionName(selected.decision)}</span>
                    </div>
                  </div>
                </div>
              )}
              <div className="compare" data-testid="history-compare">
                <Column decision={selected.previous} label="Previous record" />
                <Column decision={selected.decision} label="Updated record" />
              </div>
              <section className="decision-block">
                <SectionLabel>Evidence that changed</SectionLabel>
                {selected.addedEvidenceIds.length === 0 && selected.removedEvidenceIds.length === 0 ? (
                  <p className="muted">{selected.previous ? "No change in considered evidence." : "Initial record."}</p>
                ) : (
                  <div className="evidence-diff">
                    {selected.addedEvidenceIds.map((id) => (
                      <div key={id} className="diff-row added">
                        <Plus size={13} /> <EvidenceChip id={id} decisionId={selected.decision.id} />
                      </div>
                    ))}
                    {selected.removedEvidenceIds.map((id) => (
                      <div key={id} className="diff-row removed">
                        <Minus size={13} /> <EvidenceChip id={id} decisionId={selected.previous?.id} />
                      </div>
                    ))}
                  </div>
                )}
              </section>
              {selected.previous && (
                <section className="decision-block">
                  <SectionLabel>Assessment changes</SectionLabel>
                  <table className="table compact">
                    <thead>
                      <tr>
                        <th>Assessment</th>
                        <th>Previous</th>
                        <th>Updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.decision.assessments.map((a) => {
                        const before = selected.previous!.assessments.find((p) => p.key === a.key);
                        const changed = before?.assessment.status !== a.assessment.status;
                        return (
                          <tr key={a.key} className={changed ? "changed" : ""}>
                            <td>{a.label}</td>
                            <td className="mono small">{before?.assessment.status ?? "—"}</td>
                            <td className="mono small">
                              {a.assessment.status}
                              <div className="muted">{a.assessment.reasons.join(", ")}</div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </section>
              )}
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
