import { useState, type FormEvent } from "react";
import { CheckCircle2, Crosshair, ImageOff, Loader2, LocateFixed, Send, Sparkles } from "lucide-react";
import type { ApiCapabilities, ObservationCategory, ObservationReport, ObservationReportInput, Scenario } from "../../types/contracts";
import { ErrorState } from "../../components/common/ui";
import { formatCoordinates, formatTimeUtc, formatUtc } from "../../components/common/format";

interface ReportFormProps {
  scenario: Scenario;
  capabilities: ApiCapabilities;
  location: [number, number] | null;
  onLocationChange: (location: [number, number] | null) => void;
  /** Map picking is handled by the parent's map, so the form stays layout-independent. */
  picking: boolean;
  onTogglePick: () => void;
  onSubmit: (input: ObservationReportInput) => Promise<ObservationReport | undefined>;
  submitting: boolean;
  error: unknown;
  disabled?: boolean;
  disabledReason?: string;
  onDone?: (report: ObservationReport) => void;
  bounds: [[number, number], [number, number]];
}

const CATEGORIES: Array<{ value: ObservationCategory; label: string; hint: string }> = [
  { value: "possible_access_restriction", label: "Possible access restriction", hint: "Something may block or limit passage" },
  { value: "reported_clear", label: "Reported clear", hint: "Passage appeared possible when observed" },
];

const DEMO = {
  candidateId: "kilkenny-aid",
  category: "possible_access_restriction" as ObservationCategory,
  location: [-7.2521, 52.6541] as [number, number],
  date: "2026-01-28",
  time: "12:04",
  description: "Water across the carriageway at the Kilkenny staging exit. Depth unknown. (Synthetic exercise report.)",
};

export function ReportForm(props: ReportFormProps) {
  const { scenario, capabilities, location, onLocationChange, picking, onTogglePick, onSubmit, submitting, error, disabled, disabledReason, onDone, bounds } = props;
  const clock = scenario.exerciseClock;
  const [candidateId, setCandidateId] = useState("");
  const [category, setCategory] = useState<ObservationCategory | "">("");
  const [description, setDescription] = useState("");
  const [supporting, setSupporting] = useState("");
  const [date, setDate] = useState(clock?.reportWindowEnd.slice(0, 10) ?? new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("12:04");
  const [timeUnknown, setTimeUnknown] = useState(false);
  const [touched, setTouched] = useState(false);
  const [geoState, setGeoState] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<ObservationReport | null>(null);

  const observedAt = timeUnknown ? null : `${date}T${time}:00Z`;
  const observedMs = observedAt ? Date.parse(observedAt) : NaN;

  const errors: Record<string, string> = {};
  if (!candidateId) errors.candidate = "Select the corridor this observation relates to.";
  if (!category) errors.category = "Select an observation category.";
  if (!location) errors.location = "Set a location on the map, by coordinates or from this device.";
  else if (Math.abs(location[1]) > 90 || Math.abs(location[0]) > 180) errors.location = "Coordinates are out of range.";
  if (!timeUnknown && Number.isNaN(observedMs)) errors.time = "Enter a valid UTC date and time.";
  else if (clock && observedAt && observedMs > Date.parse(clock.reportWindowEnd)) {
    errors.time = `The backend accepts observations up to ${formatTimeUtc(clock.reportWindowEnd)} (exercise publication time).`;
  }
  if (description.length > 500) errors.description = "Keep the description under 500 characters.";

  const warnings: string[] = [];
  if (clock && observedAt && !Number.isNaN(observedMs) && observedMs <= Date.parse(clock.reportWindowStart)) {
    warnings.push(`Observed at or before ${formatTimeUtc(clock.reportWindowStart)}. The backend will treat it as outside the exercise window.`);
  }
  if (timeUnknown) warnings.push("Without an observation time the backend cannot assess freshness. The report will count as insufficient evidence.");
  if (location) {
    const [[w, s], [e, n]] = bounds;
    if (location[0] < w || location[0] > e || location[1] < s || location[1] > n) warnings.push("The location is outside the scenario area.");
  }

  const valid = Object.keys(errors).length === 0;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!valid || !location || !category) return;
    const report = await onSubmit({
      scenarioId: scenario.id,
      candidateId,
      category,
      description: description.trim(),
      supportingInformation: supporting.trim(),
      location: { type: "Point", coordinates: location },
      observedAt,
    });
    if (report) {
      setSubmitted(report);
      onDone?.(report);
    }
  };

  const useDeviceLocation = () => {
    if (!("geolocation" in navigator)) {
      setGeoState("This browser does not provide geolocation.");
      return;
    }
    setGeoState("Requesting device location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onLocationChange([Number(pos.coords.longitude.toFixed(5)), Number(pos.coords.latitude.toFixed(5))]);
        setGeoState(`Device location set (±${Math.round(pos.coords.accuracy)} m).`);
      },
      (err) => setGeoState(err.code === err.PERMISSION_DENIED ? "Location permission was denied." : "Device location is unavailable."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const fillDemo = () => {
    setCandidateId(DEMO.candidateId);
    setCategory(DEMO.category);
    onLocationChange(DEMO.location);
    setDate(DEMO.date);
    setTime(DEMO.time);
    setTimeUnknown(false);
    setDescription(DEMO.description);
  };

  if (submitted) {
    return (
      <div className="report-success" role="status" data-testid="report-success">
        <CheckCircle2 size={18} />
        <div>
          <strong>Report stored as an unverified claim</strong>
          <p className="muted">
            {submitted.simulated ? "Simulated submission. Stored by the mock API in this browser." : "Stored by the backend."} Status{" "}
            <code>{submitted.status}</code> · ID <code>{submitted.id}</code>
          </p>
          <p className="muted small">
            The report changes nothing until the backend reassesses the decision. Its assessment will appear in the decision panel.
          </p>
          <button className="btn btn-ghost btn-sm" onClick={() => setSubmitted(null)}>
            Submit another observation
          </button>
        </div>
      </div>
    );
  }

  const show = (key: string) => touched && errors[key];

  return (
    <form className="report-form" onSubmit={handleSubmit} noValidate data-testid="report-form">
      <div className="report-form-head">
        <span className="badge tone-slate">Synthetic exercise report</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={fillDemo}>
          <Sparkles size={13} /> Use demonstration observation
        </button>
      </div>

      <label className="field">
        <span>Related corridor</span>
        <select value={candidateId} onChange={(e) => setCandidateId(e.target.value)} aria-invalid={!!show("candidate")}>
          <option value="">Select candidate corridor…</option>
          {scenario.candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {show("candidate") && <small className="field-error">{errors.candidate}</small>}
      </label>

      <fieldset className="field">
        <legend>Observation category</legend>
        <div className="radio-cards">
          {CATEGORIES.map((c) => (
            <label key={c.value} className={`radio-card${category === c.value ? " selected" : ""}`}>
              <input type="radio" name="category" value={c.value} checked={category === c.value} onChange={() => setCategory(c.value)} />
              <strong>{c.label}</strong>
              <span>{c.hint}</span>
            </label>
          ))}
        </div>
        {show("category") && <small className="field-error">{errors.category}</small>}
      </fieldset>

      <label className="field">
        <span>Description</span>
        <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What was observed, where, and how" />
        <small className={description.length > 500 ? "field-error" : "muted"}>
          {description.length}/500
          {!capabilities.reportFreeText && " · Kept in this browser only. Backend v1 has no description field."}
        </small>
      </label>

      <div className="field">
        <span>Location</span>
        <div className="location-row">
          <input
            aria-label="Latitude"
            inputMode="decimal"
            placeholder="Latitude"
            value={location ? location[1] : ""}
            onChange={(e) => onLocationChange([location?.[0] ?? 0, Number(e.target.value)])}
          />
          <input
            aria-label="Longitude"
            inputMode="decimal"
            placeholder="Longitude"
            value={location ? location[0] : ""}
            onChange={(e) => onLocationChange([Number(e.target.value), location?.[1] ?? 0])}
          />
        </div>
        <div className="location-actions">
          <button type="button" className={`btn btn-sm ${picking ? "btn-primary" : "btn-ghost"}`} onClick={onTogglePick}>
            <Crosshair size={13} /> {picking ? "Click the map…" : "Pick on map"}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={useDeviceLocation}>
            <LocateFixed size={13} /> Use device location
          </button>
          {location && <span className="muted small">{formatCoordinates(location)}</span>}
        </div>
        {geoState && <small className="muted">{geoState}</small>}
        {show("location") && <small className="field-error">{errors.location}</small>}
      </div>

      <div className="field">
        <span>Observation time (UTC)</span>
        <div className="location-row">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={timeUnknown} aria-label="Observation date (UTC)" />
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} disabled={timeUnknown} aria-label="Observation time (UTC)" />
        </div>
        <label className="check">
          <input type="checkbox" checked={timeUnknown} onChange={(e) => setTimeUnknown(e.target.checked)} /> Observation time unknown
        </label>
        {clock && (
          <small className="muted">
            {clock.label}: reports observed after {formatTimeUtc(clock.reportWindowStart)} and up to {formatTimeUtc(clock.reportWindowEnd)} enter the reassessment at{" "}
            {formatTimeUtc(clock.reassessmentDecisionTime)}.
          </small>
        )}
        {show("time") && <small className="field-error">{errors.time}</small>}
      </div>

      <label className="field">
        <span>Supporting information (optional)</span>
        <input value={supporting} onChange={(e) => setSupporting(e.target.value)} placeholder="Reporter role, conditions, reference numbers" />
      </label>

      <div className="field">
        <span>Photograph</span>
        {capabilities.reportPhotos ? (
          <input type="file" accept="image/*" />
        ) : (
          <div className="unsupported">
            <ImageOff size={14} /> Photo attachments are not supported by the current backend.
          </div>
        )}
      </div>

      {warnings.length > 0 && (
        <ul className="warnings">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {error ? <ErrorState error={error} compact /> : null}
      {disabled && disabledReason && <p className="note-orange">{disabledReason}</p>}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={submitting || disabled}>
          {submitting ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
          {submitting ? "Submitting…" : "Submit observation"}
        </button>
        {touched && !valid && <span className="field-error">Fix the highlighted fields.</span>}
        {observedAt && !Number.isNaN(observedMs) && <span className="muted small">Observed {formatUtc(observedAt)}</span>}
      </div>
    </form>
  );
}
