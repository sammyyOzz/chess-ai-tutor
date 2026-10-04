import type { User } from '@/types'
import { config } from '@/config'
import { apiFetch, errorMessage } from '@/api/http'

export interface LoginRequest {
  email: string
  password: string
}

export interface RegisterRequest {
  email: string
  username: string
  password: string
}

export interface PasswordResetRequest {
  token: string
  new_password: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}

export async function loginUser(credentials: LoginRequest): Promise<AuthResponse> {
  const response = await apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'Login failed. Please try again.'))
  }

  const data = await response.json() as AuthResponse
  localStorage.setItem(config.tokenStorageKey, data.access_token)
  return data
}

export async function registerUser(credentials: RegisterRequest): Promise<AuthResponse> {
  const response = await apiFetch('/auth/register', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'Registration failed. Please try again.'))
  }

  const data = await response.json() as AuthResponse
  localStorage.setItem(config.tokenStorageKey, data.access_token)
  return data
}

export async function requestPasswordReset(email: string): Promise<void> {
  const response = await apiFetch('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'Could not request a password reset'))
  }
}

export async function resetPassword(credentials: PasswordResetRequest): Promise<void> {
  const response = await apiFetch('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'This reset link is invalid or has expired. Request a new one.'))
  }
}

/** Trades the ID token Google gave the browser for one of our own. The server
 *  matches it to an existing account by email, so a player who signed up with a
 *  password lands back in that same account. */
export async function googleSignIn(credential: string): Promise<AuthResponse> {
  const response = await apiFetch('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'Google sign-in failed. Please try again.'))
  }

  const data = await response.json() as AuthResponse
  localStorage.setItem(config.tokenStorageKey, data.access_token)
  return data
}

export async function getMe(): Promise<AuthResponse> {
  const response = await apiFetch('/auth/me')

  if (!response.ok) {
    throw new Error('Failed to fetch user')
  }

  return response.json()
}
