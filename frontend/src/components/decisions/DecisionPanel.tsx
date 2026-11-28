import type { ReactNode } from "react";
import {
  ArrowRight,
  Ban,
  CircleHelp,
  ClipboardList,
  FileWarning,
  GitBranch,
  Hand,
  RefreshCw,
  Scale,
  ShieldAlert,
  Target,
} from "lucide-react";
import type { DecisionResult } from "../../types/contracts";
import { AssessmentBadge, Badge, BulletList, DecisionStatusBadge, EvidenceChip, SectionLabel } from "../common/ui";
import { decisionStatus, reasonExplanation } from "../common/vocabulary";
import { formatRelative, formatUtc, shortId } from "../common/format";
import { useApp } from "../../app/AppContext";

interface DecisionPanelProps {
  decision: DecisionResult;
  previous?: DecisionResult | null;
  /** Visual emphasis for the action the operator is focused on (e.g. map hover). */
  focusedActionId?: string | null;
  onFocusAction?: (actionId: string | null) => void;
  footer?: ReactNode;
}

function actionName(decision: DecisionResult, id: string | null) {
  if (!id) return null;
  return decision.candidates.find((c) => c.id === id)?.name ?? id;
}

/** Shared decision panel for every domain. Renders backend output; computes nothing. */
export function DecisionPanel({ decision, previous, focusedActionId, onFocusAction, footer }: DecisionPanelProps) {
  const { mode } = useApp();
  const status = decisionStatus(decision.status);
  const proposed = decision.candidates.find((c) => c.id === decision.proposedActionId) ?? null;
  const proposedAssessment = decision.assessments.find((a) => a.actionId === decision.proposedActionId);
  const changedAction = previous && previous.proposedActionId !== decision.proposedActionId;
  const changedStatus = previous && previous.status !== decision.status;

  return (
    <article className={`decision tone-border-${status.tone}`} aria-live="polite" data-testid="decision-panel">
      <header className="decision-head">
        <div className="decision-kicker">
          <Scale size={14} />
          <span>Decision record</span>
          <code title={decision.id}>{shortId(decision.id)}</code>
          {decision.supersedes && (
            <span className="decision-lineage" title={`Supersedes ${decision.supersedes}`}>
              <GitBranch size={12} /> supersedes <code>{shortId(decision.supersedes)}</code>
            </span>
          )}
        </div>
        <div className="decision-status-row">
          <DecisionStatusBadge status={decision.status} large />
          {decision.synthetic && <Badge tone="slate">Synthetic exercise</Badge>}
          {mode === "mock" && (
            <Badge tone="violet" title="Mock API replay. Not evaluated by a backend in this session.">
              Mock replay
            </Badge>
          )}
        </div>
        <p className="decision-status-summary">{status.summary}</p>
      </header>

      {(changedAction || changedStatus) && previous && (
        <div className="decision-change" data-testid="decision-change">
          <RefreshCw size={14} />
          <div>
            <strong>Recommendation changed after reassessment</strong>
            <div className="decision-change-row">
              <span className="was">{actionName(previous, previous.proposedActionId) ?? "No option shortlisted"}</span>
              <ArrowRight size={13} />
              <span className="now">{actionName(decision, decision.proposedActionId) ?? "No option shortlisted"}</span>
            </div>
            {changedStatus && (
              <div className="decision-change-row muted">
                {decisionStatus(previous.status).label} <ArrowRight size={12} /> {status.label}
              </div>
            )}
          </div>
        </div>
      )}

      <section className="decision-block">
        <SectionLabel>
          <Target size={13} /> Operational objective
        </SectionLabel>
        <p className="decision-objective">{decision.objective}</p>
      </section>

      <section className="decision-block">
        <SectionLabel>{decision.status === "conditional" ? "Shortlisted option" : "Proposed option"}</SectionLabel>
        {proposed ? (
          <div className={`proposed tone-${status.tone}`}>
            <div className="proposed-main">
              <strong>{proposed.name}</strong>
              {proposed.description && <span className="muted">{proposed.description}</span>}
              {proposed.priority !== null && <span className="muted">Exercise priority {proposed.priority}</span>}
            </div>
            {proposedAssessment && <AssessmentBadge status={proposedAssessment.assessment.status} />}
          </div>
        ) : (
          <div className="proposed proposed-none">
            {decision.status === "insufficient_evidence" ? <CircleHelp size={16} /> : <Hand size={16} />}
            <div>
              <strong>
                {decision.status === "insufficient_evidence"
                  ? "No option can be recommended"
                  : "No option shortlisted. Every candidate is held for review"}
              </strong>
              <span className="muted">The backend returned no proposed action for this record.</span>
            </div>
          </div>
        )}
        {decision.status !== "insufficient_evidence" && (
          <p className="decision-note">
            <ShieldAlert size={12} /> A shortlist or proposal is decision support. It does not authorise dispatch or enforcement.
          </p>
        )}
      </section>

      <section className="decision-block">
        <SectionLabel>Supporting reasoning</SectionLabel>
        <p className="decision-rationale">{decision.rationale}</p>
      </section>

      <section className="decision-block">
        <SectionLabel aside={<span className="muted small">{decision.assessments.length} assessed</span>}>Evidence assessments</SectionLabel>
        <div className="assess-list">
          {decision.assessments.map((entry) => {
            const focused = focusedActionId && entry.actionId === focusedActionId;
            return (
              <div
                key={entry.key}
                className={`assess-row${focused ? " focused" : ""}${entry.actionId === decision.proposedActionId ? " proposed-row" : ""}`}
                onMouseEnter={() => entry.actionId && onFocusAction?.(entry.actionId)}
                onMouseLeave={() => onFocusAction?.(null)}
              >
                <div className="assess-top">
                  <span className="assess-label">{entry.label}</span>
                  <AssessmentBadge status={entry.assessment.status} />
                </div>
                <div className="reason-codes">
                  {entry.assessment.reasons.map((code) => (
                    <span key={code} className="reason-code" title={reasonExplanation(code) ?? code}>
                      {code}
                    </span>
                  ))}
                </div>
                {entry.assessment.evidence_ids.length > 0 ? (
                  <div className="chip-row">
                    {entry.assessment.evidence_ids.map((id) => (
                      <EvidenceChip key={id} id={id} decisionId={decision.id} />
                    ))}
                  </div>
                ) : (
                  <span className="muted small">No evidence was available for this assessment.</span>
                )}
                <div className="assess-meta">
                  {entry.assessment.traceability?.policy_id ?? entry.assessment.policy_version} · {entry.assessment.policy_version}
                  {entry.assessment.independence && ` · ${entry.assessment.independence.status.replaceAll("_", " ")}`}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="decision-block">
        <SectionLabel>
          <Ban size={13} /> Excluded alternatives
        </SectionLabel>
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
          <p className="muted">No alternative was excluded in this record.</p>
        )}
      </section>

      <div className="decision-grid">
        <section className="decision-block">
          <SectionLabel>
            <ClipboardList size={13} /> Applicable constraints
          </SectionLabel>
          <BulletList items={decision.constraints} />
        </section>
        <section className="decision-block">
          <SectionLabel>
            <CircleHelp size={13} /> Unresolved uncertainty
          </SectionLabel>
          <BulletList items={decision.unresolvedUncertainties} tone="orange" />
        </section>
        <section className="decision-block">
          <SectionLabel>
            <FileWarning size={13} /> Critical missing information
          </SectionLabel>
          <BulletList items={decision.missingInformation} tone="orange" />
        </section>
        <section className="decision-block">
          <SectionLabel>
            <RefreshCw size={13} /> Reassessment conditions
          </SectionLabel>
          <BulletList items={decision.reassessmentConditions} />
        </section>
      </div>

      <section className="decision-block">
        <SectionLabel aside={<span className="muted small">{decision.supportingEvidenceIds.length}</span>}>Supporting evidence</SectionLabel>
        {decision.supportingEvidenceIds.length ? (
          <div className="chip-row">
            {decision.supportingEvidenceIds.map((id) => (
              <EvidenceChip key={id} id={id} decisionId={decision.id} />
            ))}
          </div>
        ) : (
          <p className="muted">The backend cited no supporting evidence. This record rests on scenario priorities alone.</p>
        )}
      </section>

      <footer className="decision-foot">
        <div>
          <span className="muted">Decision time</span>
          <strong>{formatUtc(decision.decisionTime)}</strong>
          {decision.synthetic && <span className="muted small">exercise clock</span>}
        </div>
        <div>
          <span className="muted">Recorded</span>
          <strong title={decision.recordedAt}>{formatUtc(decision.recordedAt, { seconds: true })}</strong>
          <span className="muted small">{formatRelative(decision.recordedAt)}</span>
        </div>
        <div>
          <span className="muted">Policy</span>
          <strong className="mono">
            {decision.policyId} v{decision.policyVersion}
          </strong>
        </div>
        {decision.resources.length > 0 && (
          <div>
            <span className="muted">Resources</span>
            <strong>{decision.resources.join(", ")}</strong>
          </div>
        )}
      </footer>
      {footer}
    </article>
  );
}
