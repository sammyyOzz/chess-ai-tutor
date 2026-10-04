export interface AdminUser {
  id: string
  email: string
  username: string
  role: 'admin' | 'user'
  is_active: boolean
  /** The plan column. */
  plan: 'free' | 'pro'
  /** What the account can actually do right now — expiry and admin bypass
   *  applied. A lapsed subscriber is `plan: "pro"` with `effective_plan: "free"`. */
  effective_plan: 'free' | 'pro'
  plan_interval: 'monthly' | 'quarterly' | null
  plan_expires_at: string | null
  plan_cancelled_at: string | null
  auth_methods: ('password' | 'google')[]
  has_subscription: boolean
  created_at: string
  games: number
  /** In the currency's smallest unit, as the payments table stores it. */
  total_spend: number
  last_active_at: string | null
}

export type GameOutcome =
  | 'white_won'
  | 'black_won'
  | 'stalemate'
  | 'insufficient_material'
  | 'draw_claimable'
  | 'ongoing'
  | 'unknown'

export interface AdminGame {
  id: string
  user: { id: string; email: string; username: string } | null
  status: string
  difficulty: string
  moves: number
  outcome: GameOutcome
  created_at: string
  updated_at: string
}

export interface GameMove {
  from_square: string
  to_square: string
  promotion?: string | null
  fen_after?: string
}

export interface AdminGameDetail extends AdminGame {
  fen: string
  move_history: GameMove[]
  undone_moves: GameMove[]
}

export interface AdminPayment {
  id: string
  reference: string
  user: { id: string; email: string; username: string } | null
  amount: number
  currency: string
  interval: string | null
  status: string
  created_at: string
}

export interface SupportMessage {
  id: string
  subject: string
  message: string
  created_at: string
  user: { id: string; username: string; email: string }
}

export interface Overview {
  users: {
    total: number
    active: number
    disabled: number
    admins: number
    new_7d: number
    new_30d: number
    paying: number
    cancelling: number
    lapsed: number
    conversion_rate: number
  }
  games: {
    total: number
    active: number
    completed: number
    abandoned: number
    new_7d: number
    new_30d: number
    moves_total: number
    avg_moves: number
    players_7d: number
    players_30d: number
  }
  revenue: {
    currency: string
    gross_total: number
    gross_7d: number
    gross_30d: number
    payments_succeeded: number
    payments_failed: number
    mrr: number
    monthly_subs: number
    quarterly_subs: number
    arpu: number
    by_currency: { currency: string; gross: number; count: number }[]
  }
  usage: {
    period: string
    /** null when Redis is unreachable — which is not zero, and is rendered as
     *  "unavailable" rather than a flat line. */
    tutor_messages: number | null
    voice_turns: number | null
  }
}

export interface TimeseriesPoint {
  date: string
  signups: number
  games: number
  players: number
  revenue: number
}

export interface Timeseries {
  days: number
  currency: string
  series: TimeseriesPoint[]
}

export interface Breakdown {
  games_by_difficulty: { difficulty: string; games: number }[]
  games_by_status: { status: string; games: number }[]
  users_by_plan: { plan: string; users: number }[]
  users_by_auth: { method: string; users: number }[]
  revenue_by_interval: { interval: string; gross: number; payments: number }[]
  currency: string
}

export interface UserDetail {
  user: AdminUser
  usage: {
    tutor_messages: { used: number; limit: number | null; remaining: number | null }
    voice_turns: { used: number; limit: number | null; remaining: number | null }
    saved_games: { limit: number | null }
    analysis_depth: number
    period: string
  }
  recent_games: AdminGame[]
  payments: AdminPayment[]
}

export interface SystemStatus {
  services: { name: string; status: 'up' | 'down' | 'unknown'; detail: string }[]
  integrations: { name: string; configured: boolean; detail: string }[]
  plans: {
    plan: string
    tutor_messages_per_month: number | null
    voice_turns_per_month: number | null
    saved_games: number | null
    analysis_depth: number
  }[]
  pricing: { currency: string; monthly: number; quarterly: number }
  settings: {
    cors_origins: string[]
    jwt_expire_minutes: number
    billing_callback_url: string
    difficulties: Record<string, { skill_level: number; depth: number }>
  }
}

export interface Paged<T> {
  total: number
  page: number
  page_size: number
  items: T[]
}
