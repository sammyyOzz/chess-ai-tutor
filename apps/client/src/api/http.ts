import { config } from "@/config";

/** Thrown when the server rejects our token, so callers can tell an expired
 *  session apart from a genuine request failure. */
export class UnauthorizedError extends Error {
  constructor() {
    super("Your session has expired. Please sign in again.");
    this.name = "UnauthorizedError";
  }
}

let onUnauthorized: (() => void) | null = null;

/** Registered once by AuthProvider so a 401 anywhere can clear the session. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

export function authHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {};

  if (config.token) {
    headers.Authorization = `Bearer ${config.token}`;
  }

  if (includeJson) {
    headers["Content-Type"] = "application/json";
  }

  return headers;
}

interface ApiFetchOptions extends RequestInit {
  /** Set false for FormData bodies — the browser must pick its own boundary. */
  json?: boolean;
}

/**
 * fetch against the API with auth attached. A 401 means the token is gone or
 * expired: it is cleared here and the session handler fires, so no caller has
 * to remember to handle it.
 */
export async function apiFetch(path: string, options: ApiFetchOptions = {}): Promise<Response> {
  const { json = true, headers, ...init } = options;

  const response = await fetch(`${config.apiBaseUrl}${path}`, {
    ...init,
    headers: { ...authHeaders(json), ...(headers as Record<string, string> | undefined) },
  });

  if (response.status === 401) {
    localStorage.removeItem(config.tokenStorageKey);
    onUnauthorized?.();
    throw new UnauthorizedError();
  }

  return response;
}

/** Surfaces the API's own `detail` message ("Email already registered") instead
 *  of a bare status code.
 *
 *  A plan limit answers with an object rather than a string, so it can say
 *  which allowance ran out as well as what to tell the player. */
export async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") return body.detail;
    if (typeof body?.detail?.message === "string") return body.detail.message;
  } catch {
    // no JSON body — fall through
  }
  return fallback;
}

/** Codes the API uses on a 402, so the client can react to the plan limit
 *  rather than only showing its message. */
export type QuotaCode = "quota_exhausted" | "saved_games_limit";

/** Thrown when a plan limit stops a request. Callers turn this into an upgrade
 *  prompt instead of a generic error toast. */
export class PlanLimitError extends Error {
  code: QuotaCode;
  bucket?: string;

  constructor(message: string, code: QuotaCode, bucket?: string) {
    super(message);
    this.name = "PlanLimitError";
    this.code = code;
    this.bucket = bucket;
  }
}

/** Reads a 402 body into a PlanLimitError. Returns null for any other status,
 *  so callers can fall through to their normal error handling. */
export async function planLimitError(response: Response): Promise<PlanLimitError | null> {
  if (response.status !== 402) return null;

  try {
    const body = await response.clone().json();
    const detail = body?.detail;
    if (detail?.code) {
      return new PlanLimitError(
        detail.message ?? "You've reached a limit on the free plan.",
        detail.code,
        detail.bucket,
      );
    }
  } catch {
    // no JSON body — fall through
  }

  return new PlanLimitError("You've reached a limit on the free plan.", "quota_exhausted");
}
