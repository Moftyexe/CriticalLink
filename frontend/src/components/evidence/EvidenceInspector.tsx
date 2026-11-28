import { useEffect, useMemo } from "react";
import { EvidenceGraphView } from "@eip/components/EvidenceGraphView";
import { INDEPENDENCE_LABELS } from "@eip/types/contract";
import { ExternalLink, Fingerprint, Globe2, Link2, MapPin, ShieldQuestion, X } from "lucide-react";
import { useApp } from "../../app/AppContext";
import type { AssessmentEntry, DecisionResult, Evidence } from "../../types/contracts";
import { AssessmentBadge, Badge, BulletList, EmptyState, KeyValue, OriginBadge, SectionLabel } from "../common/ui";
import { AUTHENTICATION_META, ORIGIN_META, RELATION_META, reasonExplanation } from "../common/vocabulary";
import { formatCoordinates, formatDelta, formatUtc, shortId } from "../common/format";

function geometrySummary(evidence: Evidence): string {
  const g = evidence.geometry;
  if (!g) return "No geometry (non-spatial evidence)";
  if (g.type === "Point") return `Point · ${formatCoordinates(g.coordinates)}`;
  if (g.type === "LineString") return `Line · ${g.coordinates.length} vertices`;
  if (g.type === "Polygon") return `Polygon · ${g.coordinates[0]?.length ?? 0} vertices`;
  return `MultiPolygon · ${g.coordinates.length} parts`;
}

interface Reference {
  decision: DecisionResult;
  entry: AssessmentEntry;
}

/** Shared evidence inspector drawer. Displays backend assessments of one evidence item. */
export function EvidenceInspector() {
  const { inspector, closeInspector, evidence, decisions, openEvidence } = useApp();

  useEffect(() => {
    if (!inspector) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && closeInspector();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inspector, closeInspector]);

  const item = inspector ? evidence[inspector.evidenceId] : undefined;

  const { context, references, referencingDecisions } = useMemo(() => {
    if (!inspector) return { context: null, references: [] as Reference[], referencingDecisions: [] as DecisionResult[] };
    const all = Object.values(decisions).filter((d) => d.evidenceIds.includes(inspector.evidenceId));
    all.sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
    const ctx = (inspector.decisionId && decisions[inspector.decisionId]) || all[0] || null;
    const refs: Reference[] = ctx
      ? ctx.assessments
          .filter(
            (entry) =>
              entry.assessment.evidence_ids.includes(inspector.evidenceId) ||
              entry.assessment.findings.some((f) => f.evidence_id === inspector.evidenceId) ||
              entry.relations.some((r) => r.evidenceId === inspector.evidenceId),
          )
          .map((entry) => ({ decision: ctx, entry }))
      : [];
    return { context: ctx, references: refs, referencingDecisions: all };
  }, [inspector, decisions]);

  if (!inspector) return null;

  const auth = item ? AUTHENTICATION_META[item.authentication] ?? AUTHENTICATION_META.unknown : null;
  const candidateId = typeof item?.attributes?.candidate_id === "string" ? item.attributes.candidate_id : null;
  const candidate = candidateId && context ? context.candidates.find((c) => c.id === candidateId) : null;

  return (
    <>
      <div className="drawer-scrim" onClick={closeInspector} aria-hidden />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Evidence inspector" data-testid="evidence-inspector">
        <header className="drawer-head">
          <div>
            <div className="drawer-kicker">Evidence inspector</div>
            <h2>{item?.title ?? "Evidence record"}</h2>
            <code className="muted">{inspector.evidenceId}</code>
          </div>
          <button className="icon-btn" onClick={closeInspector} aria-label="Close inspector">
            <X size={18} />
          </button>
        </header>

        <div className="drawer-body">
          {!item ? (
            <EmptyState title="Evidence details not loaded">
              The decision references this ID, but this client has not retrieved the evidence record. Open the scenario workspace or the Evidence page to load it.
            </EmptyState>
          ) : (
            <>
              <div className={`classification-banner origin-banner-${item.origin}`}>
                <OriginBadge origin={item.origin} />
                <span>{ORIGIN_META[item.origin].description}</span>
                {item.synthetic && item.origin !== "synthetic" && <Badge tone="slate">synthetic flag</Badge>}
              </div>

              <section className="drawer-section">
                <SectionLabel>
                  <Globe2 size={13} /> Source
                </SectionLabel>
                <KeyValue
                  items={[
                    ["Source", <code>{item.source}</code>],
                    ["Kind", <code>{item.kind}</code>],
                    item.provenance?.original_source ? ["Original source", item.provenance.original_source] : null,
                    item.provenance?.publishing_organisation ? ["Publisher", item.provenance.publishing_organisation] : null,
                    item.provenance?.measurement_method ? ["Method", item.provenance.measurement_method] : null,
                    item.product_id ? ["Product", <code>{item.product_id}</code>] : null,
                    item.source_url
                      ? [
                          "Source link",
                          <a href={item.source_url} target="_blank" rel="noreferrer">
                            Provider record <ExternalLink size={11} />
                          </a>,
                        ]
                      : null,
                    item.licence ? ["Licence", item.licence] : null,
                  ]}
                />
              </section>

              <section className="drawer-section">
                <SectionLabel>Timing</SectionLabel>
                <div className="time-grid">
                  <div>
                    <span className="muted">Observed</span>
                    <strong>{formatUtc(item.observed_at, { seconds: true })}</strong>
                  </div>
                  <div>
                    <span className="muted">Available</span>
                    <strong>{formatUtc(item.available_at)}</strong>
                    {formatDelta(item.observed_at, item.available_at) && (
                      <span className="small muted">{formatDelta(item.observed_at, item.available_at)} after observation</span>
                    )}
                  </div>
                  <div>
                    <span className="muted">Retrieved</span>
                    <strong>{formatUtc(item.retrieved_at)}</strong>
                  </div>
                  {context && (
                    <div>
                      <span className="muted">Decision time</span>
                      <strong>{formatUtc(context.decisionTime)}</strong>
                      {formatDelta(item.observed_at, context.decisionTime) && (
                        <span className="small muted">observation age {formatDelta(item.observed_at, context.decisionTime)}</span>
                      )}
                    </div>
                  )}
                </div>
                {!item.observed_at && <p className="note-orange">Observation time is unknown. It must not be read as current.</p>}
                {typeof item.attributes?.availability_source === "string" && (
                  <p className="muted small">Availability time: {item.attributes.availability_source}</p>
                )}
              </section>

              <section className="drawer-section">
                <SectionLabel>
                  <MapPin size={13} /> Geographic relevance
                </SectionLabel>
                <KeyValue
                  items={[
                    ["Geometry", geometrySummary(item)],
                    ["Coverage", item.coverage ? "Declared coverage footprint" : "No coverage footprint declared"],
                    candidateId ? ["Nominated for", candidate?.name ?? candidateId] : null,
                  ]}
                />
                {candidateId && <p className="muted small">Nomination associates the point with a candidate. It does not establish that the point lies on a navigable road.</p>}
              </section>

              <section className="drawer-section">
                <SectionLabel>
                  <Fingerprint size={13} /> Source authentication
                </SectionLabel>
                <div className="auth-row">
                  <Badge tone={auth!.tone}>{auth!.label}</Badge>
                  <span className="muted">{auth!.description}</span>
                </div>
                {item.sha256 && (
                  <p className="muted small">
                    SHA-256 <code>{item.sha256.slice(0, 16)}…</code> proves local byte integrity only, not source authenticity.
                  </p>
                )}
              </section>

              <section className="drawer-section">
                <SectionLabel aside={context && <span className="muted small">record {shortId(context.id)}</span>}>Evidence assessment</SectionLabel>
                {references.length === 0 ? (
                  <EmptyState title="Not assessed in the current decision" icon={<ShieldQuestion size={18} />}>
                    {item.attributes?.assessed_by_backend === false
                      ? "Reference geometry. It is shown for orientation and is not an input to the backend assessment."
                      : "No loaded decision record assesses this evidence."}
                  </EmptyState>
                ) : (
                  references.map(({ entry }) => {
                    const finding = entry.assessment.findings.find((f) => f.evidence_id === item.id);
                    const relations = entry.relations;
                    const own = relations.filter((r) => r.evidenceId === item.id);
                    const others = relations.filter((r) => r.evidenceId !== item.id);
                    const peers = entry.assessment.evidence_ids.filter((id) => id !== item.id);
                    const contradictionFlag = entry.assessment.reasons.includes("CONTRADICTORY_UNVERIFIED_REPORTS");
                    return (
                      <div className="inspect-assessment" key={entry.key}>
                        <div className="assess-top">
                          <strong>{entry.label}</strong>
                          <AssessmentBadge status={entry.assessment.status} />
                        </div>
                        {finding && (
                          <div className="finding">
                            <span className="muted">Finding for this item</span>
                            <AssessmentBadge status={finding.status} />
                            <span className="muted small">{finding.age_hours === null ? "age unknown" : `${finding.age_hours} h at decision time`}</span>
                          </div>
                        )}
                        <ul className="reason-list">
                          {(finding?.reasons ?? entry.assessment.reasons).map((code) => (
                            <li key={code}>
                              <code>{code}</code>
                              <span>{reasonExplanation(code) ?? "Reason code returned by the backend."}</span>
                            </li>
                          ))}
                        </ul>
                        {own.map((r) => (
                          <p key={r.note} className="relation-note">
                            <Badge tone={RELATION_META[r.relation]?.tone ?? "slate"}>{RELATION_META[r.relation]?.label ?? r.relation}</Badge> {r.note}
                          </p>
                        ))}

                        <div className="relations">
                          <div>
                            <span className="muted small">Supporting observations</span>
                            <div className="chip-row">
                              {others.filter((r) => r.relation === "supports" || r.relation === "explains").map((r) => (
                                <button key={r.evidenceId} className="evidence-chip tone-blue" onClick={() => openEvidence(r.evidenceId, context?.id)} title={r.note}>
                                  <Link2 size={11} /> {evidence[r.evidenceId]?.title ?? r.evidenceId}
                                </button>
                              ))}
                              {!others.some((r) => r.relation === "supports" || r.relation === "explains") && <span className="muted small">None declared</span>}
                            </div>
                          </div>
                          <div>
                            <span className="muted small">Contradictions</span>
                            <div className="chip-row">
                              {others.filter((r) => r.relation === "contradicts").map((r) => (
                                <button key={r.evidenceId} className="evidence-chip tone-orange" onClick={() => openEvidence(r.evidenceId, context?.id)} title={r.note}>
                                  {evidence[r.evidenceId]?.title ?? r.evidenceId}
                                </button>
                              ))}
                              {contradictionFlag &&
                                peers.map((id) => (
                                  <button key={id} className="evidence-chip tone-orange" onClick={() => openEvidence(id, context?.id)}>
                                    {evidence[id]?.title ?? shortId(id)}
                                  </button>
                                ))}
                              {!others.some((r) => r.relation === "contradicts") && !contradictionFlag && <span className="muted small">None flagged by the backend</span>}
                            </div>
                          </div>
                        </div>

                        {entry.assessment.independence && (
                          <p className="muted small">
                            Independence:{" "}
                            {INDEPENDENCE_LABELS[entry.assessment.independence.status] ?? entry.assessment.independence.status}.{" "}
                            {entry.assessment.independence.notes.join(" ")}
                          </p>
                        )}
                        {entry.graph && (
                          <div className="eip-scope">
                            <EvidenceGraphView graph={entry.graph} />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                {referencingDecisions.length > 1 && <p className="muted small">Referenced in {referencingDecisions.length} decision records.</p>}
              </section>

              <section className="drawer-section">
                <SectionLabel>Limitations</SectionLabel>
                <BulletList
                  items={Array.from(new Set([...item.limitations, ...references.flatMap((r) => r.entry.assessment.limitations)]))}
                  empty="No limitations declared"
                />
              </section>

              {item.attributes && Object.keys(item.attributes).length > 0 && (
                <details className="drawer-section raw">
                  <summary>Record attributes</summary>
                  <pre>{JSON.stringify(item.attributes, null, 2)}</pre>
                </details>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}
