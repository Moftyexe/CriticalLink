import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import type { Scenario } from "../../types/contracts";
import { ORIGIN_META } from "./vocabulary";
import { formatUtc } from "./format";

/** One-line scenario header. Summary, sources and limitations sit behind "About". */
export function ScenarioHeader({ scenario, children }: { scenario: Scenario; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="scenario-header">
      <div className="scenario-title-row">
        <h1>{scenario.title}</h1>
        <span className="scenario-origins" title={scenario.origins.map((o) => `${ORIGIN_META[o].label}: ${ORIGIN_META[o].description}`).join("\n")}>
          {scenario.origins.map((o) => ORIGIN_META[o].label).join(" · ")}
        </span>
        <div className="scenario-header-side">
          {children}
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            About <ChevronDown size={13} className={open ? "rot" : ""} />
          </button>
        </div>
      </div>
      {open && (
        <div className="scenario-about">
          <p>{scenario.summary}</p>
          <div className="scenario-facts">
            <span>{scenario.region}</span>
            {scenario.sourceLabel && (
              <span>
                {scenario.sourceUrl ? (
                  <a href={scenario.sourceUrl} target="_blank" rel="noreferrer">
                    {scenario.sourceLabel} <ExternalLink size={11} />
                  </a>
                ) : (
                  scenario.sourceLabel
                )}
              </span>
            )}
            {scenario.referenceDate && (
              <span>
                {scenario.domain === "humanitarian" ? "Activated" : "Incident"} {formatUtc(scenario.referenceDate, { dateOnly: true })}
              </span>
            )}
            {scenario.domain === "humanitarian" && <span>AOI observation time {scenario.observedAt ? formatUtc(scenario.observedAt) : "unknown"}</span>}
            {scenario.exerciseClock && <span>{scenario.exerciseClock.label}</span>}
          </div>
          <ul className="scenario-limitations">
            {scenario.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      )}
    </header>
  );
}
