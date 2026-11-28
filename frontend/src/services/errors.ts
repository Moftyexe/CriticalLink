export type ApiErrorKind =
  | "network" // backend unreachable, timeout or CORS failure
  | "not_provided" // endpoint does not exist on this backend (404/405 on a proposed route)
  | "not_found" // resource missing (404 on an implemented route)
  | "validation" // 422
  | "conflict" // 409
  | "forbidden" // 403
  | "server" // 5xx
  | "mock_unscripted"; // mock API has no recorded outcome for this input

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly details: string[];

  constructor(kind: ApiErrorKind, message: string, status: number | null = null, details: string[] = []) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.details = details;
  }
}

export function describeError(error: unknown): { title: string; details: string[] } {
  if (error instanceof ApiError) {
    const titles: Record<ApiErrorKind, string> = {
      network: "Backend unreachable",
      not_provided: "Not provided by this backend",
      not_found: "Not found",
      validation: "Rejected by backend validation",
      conflict: "Conflict",
      forbidden: "Request refused",
      server: "Backend error",
      mock_unscripted: "No scripted mock outcome",
    };
    return { title: titles[error.kind], details: [error.message, ...error.details] };
  }
  if (error instanceof Error) return { title: "Unexpected error", details: [error.message] };
  return { title: "Unexpected error", details: [String(error)] };
}

/** Parse FastAPI error bodies ({detail: string | object | ValidationError[]}). */
export async function errorFromResponse(res: Response, proposedRoute: boolean): Promise<ApiError> {
  const details: string[] = [];
  let message = `HTTP ${res.status}`;
  try {
    const body = await res.json();
    const detail = body?.detail;
    if (Array.isArray(detail)) {
      for (const item of detail) {
        const loc = Array.isArray(item?.loc) ? item.loc.filter((p: unknown) => p !== "body").join(".") : "";
        details.push(loc ? `${loc}: ${item?.msg ?? "invalid"}` : String(item?.msg ?? item));
      }
      message = "The backend rejected the request.";
    } else if (typeof detail === "string") {
      message = detail;
    } else if (detail && typeof detail === "object" && typeof detail.message === "string") {
      message = detail.message;
    }
  } catch {
    /* non-JSON body */
  }
  if ((res.status === 404 || res.status === 405) && proposedRoute) {
    return new ApiError("not_provided", `${message}. This endpoint is proposed and not implemented by the backend yet.`, res.status, details);
  }
  const kind =
    res.status === 404 ? "not_found"
    : res.status === 409 ? "conflict"
    : res.status === 403 ? "forbidden"
    : res.status === 422 ? "validation"
    : "server";
  return new ApiError(kind, message, res.status, details);
}
