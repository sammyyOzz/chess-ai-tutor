import { config } from '@/config'

/** The token is gone or expired — the session is over and the app goes back to
 *  the login page. */
export class UnauthorizedError extends Error {
  constructor() {
    super('Your session has expired. Please sign in again.')
    this.name = 'UnauthorizedError'
  }
}

/** The token is valid but the account is not an admin. Deliberately distinct
 *  from Unauthorized: signing in again would not help, so the login page says
 *  so instead of looping. */
export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ForbiddenError'
  }
}

/** The API answered, but not with success. Carries the API's own `detail`. */
export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

let onUnauthorized: (() => void) | null = null

/** Registered once by AuthProvider so a 401 anywhere clears the session. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

async function detailOf(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json()
    if (typeof body?.detail === 'string') return body.detail
    if (typeof body?.detail?.message === 'string') return body.detail.message
  } catch {
    // no JSON body — fall through
  }
  return fallback
}

/**
 * fetch against the API with the admin token attached, returning parsed JSON.
 *
 * Every non-2xx becomes a typed error, so no caller has to remember to check
 * `response.ok` — a forgotten check is how a failed request ends up rendered
 * as an empty table rather than an error.
 */
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(options.headers as Record<string, string>) }

  if (config.token) headers.Authorization = `Bearer ${config.token}`
  if (options.body) headers['Content-Type'] = 'application/json'

  const response = await fetch(`${config.apiBaseUrl}${path}`, { ...options, headers })

  if (response.status === 401) {
    localStorage.removeItem(config.tokenStorageKey)
    onUnauthorized?.()
    throw new UnauthorizedError()
  }

  if (response.status === 403) {
    throw new ForbiddenError(await detailOf(response, 'This account is not an admin.'))
  }

  if (!response.ok) {
    throw new ApiError(await detailOf(response, `Request failed (${response.status})`), response.status)
  }

  // 204, which every delete answers with.
  if (response.status === 204) return undefined as T

  return response.json() as Promise<T>
}

/** Builds a query string, dropping empty values so the URL only carries the
 *  filters that are actually set. */
export function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue
    search.set(key, String(value))
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}
