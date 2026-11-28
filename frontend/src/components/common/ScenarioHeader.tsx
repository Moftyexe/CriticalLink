import { useState } from "react";
import { ChevronDown, ExternalLink, Info } from "lucide-react";
import type { ReactNode } from "react";
import type { Scenario } from "../../types/contracts";
import { OriginBadge } from "./ui";
import { formatUtc } from "./format";

export function ScenarioHeader({ scenario, children }: { scenario: Scenario; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="scenario-header">
      <div className="scenario-header-main">
        <div className="scenario-kicker">
          <span className="domain-tag">{scenario.domain}</span>
          {scenario.origins.map((o) => (
            <OriginBadge key={o} origin={o} />
          ))}
        </div>
        <h1>{scenario.title}</h1>
        <p className="scenario-summary">{scenario.summary}</p>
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
              {scenario.domain === "humanitarian" ? "Catalogue activation" : "Incident date"} {formatUtc(scenario.referenceDate, { dateOnly: true })}
            </span>
          )}
          {scenario.domain === "humanitarian" && <span>AOI observation time {scenario.observedAt ? formatUtc(scenario.observedAt) : "unknown"}</span>}
          {scenario.exerciseClock && <span>{scenario.exerciseClock.label}</span>}
        </div>
      </div>
      <div className="scenario-header-side">
        {children}
        <button className="btn btn-ghost btn-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <Info size={13} /> Limitations ({scenario.limitations.length}) <ChevronDown size={13} className={open ? "rot" : ""} />
        </button>
      </div>
      {open && (
        <ul className="scenario-limitations">
          {scenario.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
    </header>
  );
}
