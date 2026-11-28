const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "28 Jan 2026 12:04Z". Always UTC; null becomes "Unknown". */
export function formatUtc(iso: string | null | undefined, opts: { seconds?: boolean; dateOnly?: boolean } = {}): string {
  if (!iso) return "Unknown";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  if (opts.dateOnly) return date;
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}${opts.seconds ? `:${pad(d.getUTCSeconds())}` : ""}`;
  return `${date} ${time}Z`;
}

export function formatTimeUtc(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}Z`;
}

export function formatRelative(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "never";
  const diff = Math.round((now - Date.parse(iso)) / 1000);
  if (Number.isNaN(diff)) return "unknown";
  // The display clock ticks periodically, so a timestamp slightly ahead of it is still "now".
  if (diff < 10 && diff > -60) return "just now";
  const units: Array<[number, string]> = [
    [86400, "d"],
    [3600, "h"],
    [60, "min"],
    [1, "s"],
  ];
  for (const [size, label] of units) {
    if (Math.abs(diff) >= size) {
      const value = Math.floor(Math.abs(diff) / size);
      return diff >= 0 ? `${value} ${label} ago` : `in ${value} ${label}`;
    }
  }
  return "just now";
}

/** Signed hour difference b − a, e.g. "+2.4 h". */
export function formatDelta(fromIso: string | null | undefined, toIso: string | null | undefined): string | null {
  if (!fromIso || !toIso) return null;
  const hours = (Date.parse(toIso) - Date.parse(fromIso)) / 36e5;
  if (Number.isNaN(hours)) return null;
  if (Math.abs(hours) < 1) return `${hours >= 0 ? "+" : "−"}${Math.round(Math.abs(hours) * 60)} min`;
  return `${hours >= 0 ? "+" : "−"}${Math.abs(hours).toFixed(1)} h`;
}

export function shortId(id: string): string {
  return id.length > 14 ? `${id.slice(0, 8)}…` : id;
}

export function formatCoordinates(coords: number[] | undefined): string {
  if (!coords || coords.length < 2) return "—";
  const [lon, lat] = coords;
  return `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? "N" : "S"} ${Math.abs(lon).toFixed(4)}°${lon >= 0 ? "E" : "W"}`;
}
