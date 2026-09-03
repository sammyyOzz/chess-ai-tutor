import { api } from './http'

export interface AdminAccount {
  id: string
  email: string
  username: string
  role: string
  plan: string
  created_at: string
}

interface AuthResponse {
  access_token: string
  token_type: string
  user: AdminAccount
}

/** Signs in against the same endpoint the client uses. Whether the account is
 *  allowed *here* is a separate question, answered by the caller checking the
 *  role — the API deliberately does not reject a player at login, it rejects
 *  them at every /admin route. */
export const login = (email: string, password: string) =>
  api<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })

export const getMe = () => api<{ user: AdminAccount }>('/auth/me')
