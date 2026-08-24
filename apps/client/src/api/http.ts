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
 *  of a bare status code. */
export async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") return body.detail;
  } catch {
    // no JSON body — fall through
  }
  return fallback;
}
