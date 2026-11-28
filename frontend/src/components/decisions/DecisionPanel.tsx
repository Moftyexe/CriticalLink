import type { ReactNode } from "react";
import { ArrowRight, ChevronRight, GitBranch, Scale } from "lucide-react";
import type { DecisionResult } from "../../types/contracts";
import { AssessmentBadge, BulletList, DecisionStatusBadge, EvidenceChip } from "../common/ui";
import { decisionStatus, reasonExplanation } from "../common/vocabulary";
import { formatRelative, formatUtc, shortId } from "../common/format";
import { useApp } from "../../app/AppContext";

interface DecisionPanelProps {
  decision: DecisionResult;
  previous?: DecisionResult | null;
  focusedActionId?: string | null;
  onFocusAction?: (actionId: string | null) => void;
}

function actionName(decision: DecisionResult, id: string | null) {
  if (!id) return null;
  return decision.candidates.find((c) => c.id === id)?.name ?? id;
}

function Section({ title, count, children, open }: { title: string; count?: number; children: ReactNode; open?: boolean }) {
  return (
    <details className="d-section" open={open}>
      <summary>
        <ChevronRight size={14} className="d-chevron" />
        <span>{title}</span>
        {count !== undefined && <span className="d-count">{count}</span>}
      </summary>
      <div className="d-section-body">{children}</div>
    </details>
  );
}

/**
 * Shared decision panel for every domain. Renders backend output; computes nothing.
 * The essentials stay visible; supporting detail is one click away.
 */
export function DecisionPanel({ decision, previous, focusedActionId, onFocusAction }: DecisionPanelProps) {
  const { mode } = useApp();
  const status = decisionStatus(decision.status);
  const proposed = decision.candidates.find((c) => c.id === decision.proposedActionId) ?? null;
  const changed = previous && (previous.proposedActionId !== decision.proposedActionId || previous.status !== decision.status);

  return (
    <article className={`decision tone-border-${status.tone}`} aria-live="polite" data-testid="decision-panel">
      <header className="decision-head">
        <div className="decision-kicker">
          <Scale size={13} /> Decision
          {mode === "mock" && <span className="decision-mock" title="Replayed fixture. Not evaluated by a backend in this session.">mock replay</span>}
        </div>
        <DecisionStatusBadge status={decision.status} large />
        <p className="decision-objective">{decision.objective}</p>
      </header>

      {changed && previous && (
        <div className="decision-change" data-testid="decision-change">
          <span className="was">{actionName(previous, previous.proposedActionId) ?? "No option"}</span>
          <ArrowRight size={13} />
          <span className="now">{actionName(decision, decision.proposedActionId) ?? "No option"}</span>
          <span className="decision-change-label">changed after reassessment</span>
        </div>
      )}

      <div className="decision-core">
        {proposed ? (
          <div className={`proposed tone-${status.tone}`}>
            <span className="proposed-label">{decision.status === "conditional" ? "Shortlisted" : "Proposed"}</span>
            <strong>{proposed.name}</strong>
          </div>
        ) : (
          <div className="proposed proposed-none">
            <span className="proposed-label">Proposed</span>
            <strong>{decision.status === "insufficient_evidence" ? "No option can be recommended" : "No option shortlisted"}</strong>
          </div>
        )}
        <p className="decision-rationale">{decision.rationale}</p>
        {decision.supportingEvidenceIds.length > 0 && (
          <div className="chip-row">
            {decision.supportingEvidenceIds.map((id) => (
              <EvidenceChip key={id} id={id} decisionId={decision.id} />
            ))}
          </div>
        )}
        <p className="decision-note">Decision support only. Does not authorise dispatch or enforcement.</p>
      </div>

      <div className="d-sections">
        <Section title="Assessments" count={decision.assessments.length}>
          <div className="assess-list">
            {decision.assessments.map((entry) => (
              <div
                key={entry.key}
                className={`assess-row${focusedActionId && entry.actionId === focusedActionId ? " focused" : ""}`}
                onMouseEnter={() => entry.actionId && onFocusAction?.(entry.actionId)}
                onMouseLeave={() => onFocusAction?.(null)}
              >
                <div className="assess-top">
                  <span className="assess-label">{entry.label}</span>
                  <AssessmentBadge status={entry.assessment.status} />
                </div>
                <p className="assess-reasons">
                  {entry.assessment.reasons.map((code) => reasonExplanation(code) ?? code).join(" ")}
                </p>
                {entry.assessment.evidence_ids.length > 0 && (
                  <div className="chip-row">
                    {entry.assessment.evidence_ids.map((id) => (
                      <EvidenceChip key={id} id={id} decisionId={decision.id} />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Section>

        <Section title="Excluded alternatives" count={decision.excludedActions.length}>
          {decision.excludedActions.length ? (
            <ul className="excluded">
              {decision.excludedActions.map((excluded) => (
                <li key={excluded.actionId}>
                  <strong>{actionName(decision, excluded.actionId)}</strong>
                  <span>{excluded.reason}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">None excluded.</p>
          )}
        </Section>

        <Section title="Uncertainty and missing information" count={decision.unresolvedUncertainties.length + decision.missingInformation.length}>
          <div className="d-sub">Unresolved</div>
          <BulletList items={decision.unresolvedUncertainties} tone="orange" />
          <div className="d-sub">Critical missing information</div>
          <BulletList items={decision.missingInformation} tone="orange" />
        </Section>

        <Section title="Constraints and reassessment" count={decision.constraints.length + decision.reassessmentConditions.length}>
          <div className="d-sub">Constraints</div>
          <BulletList items={decision.constraints} />
          <div className="d-sub">Reassess when</div>
          <BulletList items={decision.reassessmentConditions} />
        </Section>

        <Section title="Record">
          <dl className="kv">
            <div className="kv-row">
              <dt>Record</dt>
              <dd className="mono">{decision.id}</dd>
            </div>
            {decision.supersedes && (
              <div className="kv-row">
                <dt>
                  <GitBranch size={11} /> Supersedes
                </dt>
                <dd className="mono">{shortId(decision.supersedes)}</dd>
              </div>
            )}
            <div className="kv-row">
              <dt>Decision time</dt>
              <dd>
                {formatUtc(decision.decisionTime)}
                {decision.synthetic && <span className="muted"> · exercise clock</span>}
              </dd>
            </div>
            <div className="kv-row">
              <dt>Recorded</dt>
              <dd>
                {formatUtc(decision.recordedAt, { seconds: true })} <span className="muted">· {formatRelative(decision.recordedAt)}</span>
              </dd>
            </div>
            <div className="kv-row">
              <dt>Policy</dt>
              <dd className="mono">
                {decision.policyId} v{decision.policyVersion}
              </dd>
            </div>
            {decision.resources.length > 0 && (
              <div className="kv-row">
                <dt>Resources</dt>
                <dd>{decision.resources.join(", ")}</dd>
              </div>
            )}
          </dl>
        </Section>
      </div>
    </article>
  );
}
