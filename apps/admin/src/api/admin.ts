import { api, qs } from './http'
import type {
  AdminGame,
  AdminGameDetail,
  AdminPayment,
  AdminUser,
  Breakdown,
  Overview,
  SystemStatus,
  SupportMessage,
  Timeseries,
  UserDetail,
} from '@/types'

export const getOverview = () => api<Overview>('/admin/overview')

export const getTimeseries = (days: number) =>
  api<Timeseries>(`/admin/timeseries${qs({ days })}`)

export const getBreakdown = () => api<Breakdown>('/admin/breakdown')

export interface UserQuery {
  search?: string
  plan?: string
  role?: string
  account?: string
  sort?: string
  direction?: string
  page?: number
  page_size?: number
}

export const listUsers = (query: UserQuery) =>
  api<{ users: AdminUser[]; total: number; page: number; page_size: number; currency: string }>(
    `/admin/users${qs(query as Record<string, string | number | undefined>)}`
  )

export const getUser = (id: string) => api<UserDetail>(`/admin/users/${id}`)

export interface UserUpdate {
  is_active?: boolean
  role?: 'admin' | 'user'
  plan?: 'pro' | 'free'
  plan_days?: number
}

export const updateUser = (id: string, body: UserUpdate) =>
  api<{ user: AdminUser }>(`/admin/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })

export const deleteUser = (id: string) =>
  api<void>(`/admin/users/${id}`, { method: 'DELETE' })

export interface GameQuery {
  search?: string
  game_status?: string
  difficulty?: string
  user_id?: string
  sort?: string
  direction?: string
  page?: number
  page_size?: number
}

export const listGames = (query: GameQuery) =>
  api<{ games: AdminGame[]; total: number; page: number; page_size: number; difficulties: string[] }>(
    `/admin/games${qs(query as Record<string, string | number | undefined>)}`
  )

export const getGame = (id: string) => api<{ game: AdminGameDetail }>(`/admin/games/${id}`)

export const deleteGame = (id: string) =>
  api<void>(`/admin/games/${id}`, { method: 'DELETE' })

export interface PaymentQuery {
  search?: string
  payment_status?: string
  interval?: string
  page?: number
  page_size?: number
}

export const listPayments = (query: PaymentQuery) =>
  api<{
    payments: AdminPayment[]
    total: number
    page: number
    page_size: number
    filtered_gross: number
    currency: string
  }>(`/admin/payments${qs(query as Record<string, string | number | undefined>)}`)

export const getSystem = () => api<SystemStatus>('/admin/system')

export const listSupportMessages = (page: number, pageSize = 25) =>
  api<{ messages: SupportMessage[]; total: number; page: number; page_size: number }>(
    `/admin/support-messages${qs({ page, page_size: pageSize })}`
  )
