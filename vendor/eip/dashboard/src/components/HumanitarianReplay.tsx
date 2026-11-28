import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import type { Feature, FeatureCollection, LineString } from "geojson";
import { API_BASE_URL } from "../api/client";
import type { AssessmentResponse } from "../types/contract";
import "./HumanitarianReplay.css";

interface Candidate {
  id: string;
  name: string;
  attributes: { staging_priority: number; classification: string; source_ref: string };
  geometry: LineString;
}

interface Scenario {
  title: string;
  source_url: string;
  catalogue_activation_date: string;
  aois: FeatureCollection;
  candidates: Candidate[];
  limitations: string[];
}

interface Decision {
  id: string;
  supersedes: string | null;
  inputs: {
    objective: string;
    decision_time: string;
    policy_id: string;
    policy_version: string;
    assessments: Record<string, AssessmentResponse>;
  };
  outcome: {
    status: string;
    proposed_action_id: string | null;
    excluded_actions: Record<string, string>;
    missing_information: string[];
    supporting_evidence_ids: string[];
    unresolved_uncertainties: string[];
    reassessment_conditions: string[];
    rationale: string;
  };
}

async function request<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(API_BASE_URL + path, body && {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Request failed (HTTP ${response.status}).`);
  return response.json();
}

function ReplayMap({ scenario }: { scenario: Scenario }) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!container.current) return;
    const corridors: Feature<LineString>[] = scenario.candidates.map(candidate => ({
      type: "Feature", geometry: candidate.geometry, properties: { id: candidate.id },
    }));
    const hubs: Feature[] = corridors.flatMap(corridor =>
      corridor.geometry.coordinates.map(coordinates => ({
        type: "Feature", geometry: { type: "Point", coordinates }, properties: {},
      }))
    );
    try {
      const map = new maplibregl.Map({
        container: container.current,
        bounds: [[-7.8, 52.04], [-5.95, 53.04]],
        fitBoundsOptions: { padding: 20 },
        attributionControl: false,
        style: {
          version: 8,
          sources: {
            aois: { type: "geojson", data: scenario.aois },
            corridors: { type: "geojson", data: { type: "FeatureCollection", features: corridors } },
            hubs: { type: "geojson", data: { type: "FeatureCollection", features: hubs } },
          },
          layers: [
            { id: "background", type: "background", paint: { "background-color": "#101a28" } },
            { id: "aois", type: "fill", source: "aois", paint: {
              "fill-color": "#eebc66", "fill-opacity": 0.2, "fill-outline-color": "#eebc66",
            }},
            { id: "corridors", type: "line", source: "corridors", paint: {
              "line-color": "#8cdbf2", "line-width": 3, "line-dasharray": [2, 2],
            }},
            { id: "hubs", type: "circle", source: "hubs", paint: { "circle-color": "#8cdbf2" }},
          ],
        },
      });
      return () => map.remove();
    } catch {
      setError("Map unavailable on this device. The candidate list remains available.");
    }
  }, [scenario]);
  return <>
    <div ref={container} className="cl-map" aria-label="Wexford and Kilkenny areas of interest with illustrative corridors" />
    <p>{error || "Gold areas are CEMS mapping scope. Dashed blue lines and points are simulated corridors and hubs."}</p>
  </>;
}

export function HumanitarianReplay() {
  const [scenario, setScenario] = useState<Scenario>();
  const [decision, setDecision] = useState<Decision>();
  const [prior, setPrior] = useState<Decision>();
  const [report, setReport] = useState<{ id: string; observed_at: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await action(); } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Request failed.");
    } finally { setBusy(false); }
  }

  function actionName(id: string | null) {
    return scenario?.candidates.find(candidate => candidate.id === id)?.name || "No candidate shortlisted";
  }

  return <details className="cl-replay">
    <summary>CriticalLink humanitarian replay</summary>
    <p>Historical EMSR860 reference geometry · synthetic planning and ground report</p>
    {error && <p role="alert">{error}</p>}
    {!scenario && <button disabled={busy} onClick={() => void run(async () => {
      setScenario(await request<Scenario>("/v1/scenarios/emsr860-leinster-replay"));
    })}>Load Leinster scenario</button>}
    {scenario && <>
      <h2>{scenario.title}</h2>
      <p><a href={scenario.source_url} target="_blank" rel="noreferrer">Copernicus EMS</a> · catalogue activation {scenario.catalogue_activation_date} · AOI observation time unknown</p>
      <ReplayMap scenario={scenario} />
      <ul>{scenario.limitations.map(text => <li key={text}>{text}</li>)}</ul>
      <ol>{scenario.candidates.map(candidate => <li key={candidate.id}>{candidate.name} · exercise priority {candidate.attributes.staging_priority}</li>)}</ol>
      <div className="cl-controls">
        <button disabled={busy} onClick={() => void run(async () => {
          setDecision(await request<Decision>("/v1/decisions/evaluate", {}));
          setPrior(undefined);
          setReport(undefined);
        })}>Evaluate baseline</button>
        <button disabled={busy || !decision || !!report} onClick={() => void run(async () => {
          const candidate = scenario.candidates[0];
          setReport(await request("/v1/reports", {
            candidate_id: candidate.id, observation: "possible_access_restriction", synthetic: true,
            observed_at: "2026-01-28T12:04:00Z",
            location: { type: "Point", coordinates: candidate.geometry.coordinates[0] },
          }));
        })}>Submit simulated restriction</button>
        <button disabled={busy || !report || !decision || !!prior} onClick={() => void run(async () => {
          if (!report || !decision) return;
          const updated = await request<Decision>(`/v1/decisions/${decision.id}/reassess`, { report_ids: [report.id] });
          setPrior(decision);
          setDecision(updated);
        })}>Reassess decision</button>
      </div>
      {report && <p>Unverified synthetic report {report.id} · observed {report.observed_at}</p>}
      {decision && <section aria-live="polite">
        {prior && <p>Prior shortlist · {actionName(prior.outcome.proposed_action_id)}</p>}
        <h3>{decision.outcome.status.replaceAll("_", " ")} · {actionName(decision.outcome.proposed_action_id)}</h3>
        <p>{decision.inputs.objective} · replay time {decision.inputs.decision_time}</p>
        <p>{decision.outcome.rationale}</p>
        {Object.entries(decision.outcome.excluded_actions).map(([id, reason]) =>
          <p key={id}>{actionName(id)} · {reason}</p>)}
        <p>Missing information · {decision.outcome.missing_information.join(", ")}</p>
        <p>{decision.outcome.unresolved_uncertainties.join(" ")}</p>
        <p>Reassessment · {decision.outcome.reassessment_conditions.join(" ")}</p>
        {Object.entries(decision.inputs.assessments).map(([id, result]) =>
          <div key={id}>
            <p>{actionName(id)} · {result.status} · {result.reasons.join(", ")}</p>
            <ul>{result.findings.map(finding => <li key={finding.evidence_id}>
              {finding.evidence_id} · {finding.age_hours == null ? "age unknown" : `${finding.age_hours} h at replay time`}
            </li>)}</ul>
          </div>)}
        <p>Decision {decision.id} · policy {decision.inputs.policy_id} v{decision.inputs.policy_version}</p>
      </section>}
    </>}
  </details>;
}

