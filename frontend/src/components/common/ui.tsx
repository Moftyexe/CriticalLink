import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2, RotateCw } from "lucide-react";
import type { DataOrigin } from "../../types/contracts";
import { describeError } from "../../services/errors";
import { assessmentStatus, decisionStatus, ORIGIN_META, type Tone } from "./vocabulary";
import { shortId } from "./format";
import { useApp } from "../../app/AppContext";

export function Badge({ tone = "slate", children, title, strong }: { tone?: Tone; children: ReactNode; title?: string; strong?: boolean }) {
  return (
    <span className={`badge tone-${tone}${strong ? " badge-strong" : ""}`} title={title}>
      {children}
    </span>
  );
}

export function OriginBadge({ origin }: { origin: DataOrigin }) {
  const meta = ORIGIN_META[origin];
  return (
    <span className={`origin origin-${origin}`} title={meta.description}>
      {meta.label}
    </span>
  );
}

export function DecisionStatusBadge({ status, large }: { status: string; large?: boolean }) {
  const meta = decisionStatus(status);
  return (
    <span className={`badge tone-${meta.tone} badge-strong${large ? " badge-lg" : ""}`} title={meta.summary}>
      <span className="dot" aria-hidden />
      {meta.label}
    </span>
  );
}

export function AssessmentBadge({ status }: { status: string }) {
  const meta = assessmentStatus(status);
  return (
    <Badge tone={meta.tone} title={status}>
      {meta.label}
    </Badge>
  );
}

export function Panel({
  title,
  icon,
  actions,
  children,
  className = "",
  subtitle,
  flush,
}: {
  title?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  subtitle?: ReactNode;
  flush?: boolean;
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || actions) && (
        <header className="panel-head">
          <div className="panel-title">
            {icon && <span className="panel-icon">{icon}</span>}
            <div>
              {title && <h2>{title}</h2>}
              {subtitle && <p className="panel-subtitle">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="panel-actions">{actions}</div>}
        </header>
      )}
      <div className={flush ? "panel-body flush" : "panel-body"}>{children}</div>
    </section>
  );
}

export function SectionLabel({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="section-label">
      <span>{children}</span>
      {aside}
    </div>
  );
}

export function LoadingState({ label = "Loading" }: { label?: string }) {
  return (
    <div className="state state-loading" role="status">
      <Loader2 size={16} className="spin" aria-hidden />
      <span>{label}…</span>
    </div>
  );
}

export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="state state-empty">
      <span className="state-icon">{icon ?? <Inbox size={18} />}</span>
      <div>
        <strong>{title}</strong>
        {children && <div className="state-text">{children}</div>}
      </div>
    </div>
  );
}

export function ErrorState({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const { title, details } = describeError(error);
  const notProvided = typeof error === "object" && error !== null && "kind" in error && (error as { kind: string }).kind === "not_provided";
  return (
    <div className={`state ${notProvided ? "state-empty" : "state-error"}${compact ? " compact" : ""}`} role={notProvided ? undefined : "alert"}>
      <span className="state-icon">
        <AlertTriangle size={18} />
      </span>
      <div>
        <strong>{title}</strong>
        {details.map((line, index) => (
          <div className="state-text" key={index}>
            {line}
          </div>
        ))}
        {onRetry && (
          <button className="btn btn-ghost btn-sm" onClick={onRetry}>
            <RotateCw size={13} /> Retry
          </button>
        )}
      </div>
    </div>
  );
}

export function EvidenceChip({ id, label, decisionId, tone }: { id: string; label?: string; decisionId?: string; tone?: Tone }) {
  const { openEvidence, evidence } = useApp();
  const known = evidence[id];
  return (
    <button
      type="button"
      className={`evidence-chip${tone ? ` tone-${tone}` : ""}`}
      onClick={() => openEvidence(id, decisionId)}
      title={known ? `${known.title} · ${id}` : id}
    >
      <span className="evidence-chip-label">{label ?? known?.title ?? "Evidence"}</span>
      <span className="mono evidence-chip-id">{shortId(id)}</span>
    </button>
  );
}

export function KeyValue({ items }: { items: Array<[ReactNode, ReactNode] | null | false> }) {
  return (
    <dl className="kv">
      {items.filter(Boolean).map((item, index) => {
        const [key, value] = item as [ReactNode, ReactNode];
        return (
          <div className="kv-row" key={index}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function BulletList({ items, empty = "None reported", tone }: { items: string[]; empty?: string; tone?: Tone }) {
  if (!items.length) return <p className="muted">{empty}</p>;
  return (
    <ul className={`bullets${tone ? ` bullets-${tone}` : ""}`}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: Array<{ id: T; label: ReactNode }>; active: T; onChange: (id: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((tab) => (
        <button key={tab.id} role="tab" aria-selected={active === tab.id} className={active === tab.id ? "active" : ""} onClick={() => onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}
