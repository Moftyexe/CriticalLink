import { useMemo } from "react";
import type { Evidence } from "../../types/contracts";
import { useApp } from "../../app/AppContext";
import { formatTimeUtc } from "../common/format";

interface Marker {
  label: string;
  at: string;
  tone: "blue" | "teal";
}

/**
 * Observation → availability timeline. The bar between the two times makes processing and
 * delivery delay visible, so periodic satellite products are not mistaken for live monitoring.
 */
export function ObservationTimeline({ items, markers }: { items: Evidence[]; markers: Marker[] }) {
  const { openEvidence } = useApp();
  const timed = items.filter((e) => e.observed_at);
  const { start, end } = useMemo(() => {
    const times = [
      ...timed.flatMap((e) => [e.observed_at, e.available_at, (e.attributes?.observation_window as string[] | undefined)?.[1]]),
      ...markers.map((m) => m.at),
    ]
      .filter((t): t is string => !!t)
      .map((t) => Date.parse(t));
    const min = Math.min(...times);
    const max = Math.max(...times);
    const pad = Math.max((max - min) * 0.04, 5 * 60e3);
    return { start: min - pad, end: max + pad };
  }, [timed, markers]);

  if (!timed.length) return <p className="muted">No timed observations.</p>;
  const frac = (iso: string) => (Date.parse(iso) - start) / (end - start);
  const pct = (iso: string) => `${frac(iso) * 100}%`;
  const ticks = Array.from({ length: 6 }, (_, i) => new Date(start + ((end - start) * i) / 5).toISOString());

  return (
    <div className="timeline" role="figure" aria-label="Observation and availability timeline">
      <div className="timeline-axis">
        {ticks.map((t) => (
          <span key={t} style={{ left: pct(t) }}>
            {formatTimeUtc(t)}
          </span>
        ))}
      </div>
      <div className="timeline-rows">
        {markers.map((m, index) => (
          <div key={m.label} className={`timeline-marker tone-${m.tone}`} style={{ left: pct(m.at) }}>
            {/* Labels near the right edge sit to the left of their line so they are not clipped. */}
            <span className={frac(m.at) > 0.6 ? "flip" : undefined} style={{ top: index % 2 ? 13 : 0 }}>
              {m.label}
            </span>
          </div>
        ))}
        {timed.map((e) => {
          const windowEnd = (e.attributes?.observation_window as string[] | undefined)?.[1];
          const gaps = (e.attributes?.reception_gaps as Array<{ from: string; to: string }> | undefined) ?? [];
          return (
            <button key={e.id} className="timeline-row" onClick={() => openEvidence(e.id)} title={e.title}>
              <span className="timeline-label">{e.title}</span>
              <span className="timeline-track">
                {windowEnd ? (
                  <span className="tl-window" style={{ left: pct(e.observed_at!), width: `calc(${pct(windowEnd)} - ${pct(e.observed_at!)})` }} />
                ) : (
                  <span className="tl-observed" style={{ left: pct(e.observed_at!) }} />
                )}
                {gaps.map((g) => (
                  <span key={g.from} className="tl-gap" style={{ left: pct(g.from), width: `calc(${pct(g.to)} - ${pct(g.from)})` }} title="Reception gap" />
                ))}
                {e.available_at && (
                  <>
                    <span
                      className="tl-delay"
                      style={{ left: pct(windowEnd ?? e.observed_at!), width: `calc(${pct(e.available_at)} - ${pct(windowEnd ?? e.observed_at!)})` }}
                    />
                    <span className="tl-available" style={{ left: pct(e.available_at) }} />
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="timeline-key">
        <span>
          <i className="k-observed" /> observed
        </span>
        <span>
          <i className="k-window" /> observation window
        </span>
        <span>
          <i className="k-gap" /> reception gap
        </span>
        <span>
          <i className="k-delay" /> processing and delivery delay
        </span>
        <span>
          <i className="k-available" /> available to decision-makers
        </span>
      </div>
    </div>
  );
}
