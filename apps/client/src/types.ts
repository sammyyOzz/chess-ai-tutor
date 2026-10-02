import type { DIFFICULTIES } from '@/lib/difficulty'

export type Role = 'user' | 'assistant'

export interface Message {
  role: Role;
  content: string;
}

export interface ChatRequest {
  game_id: string;
  query: string;
  game_state_fen: string;
  game_history: string[];
  messages?: Message[];
}

export interface ChatResponse {
  from_square: string;
  to_square: string;
  move_error: string;
  tutor_answer: string;
  main_answer: string;
  transcription?: string;
}

export interface ComputerMoveRequest {
  game_state_fen: string;
  difficulty?: Difficulty;
}

interface EvaluationType {
  type: string
  value: number
}

interface TopMove {
  Move: string
  Centipawn: number | null
  Mate: number | null
}

export interface ComputerMoveResponse {
  best_move: string
  evaluation: EvaluationType
  top_moves: TopMove[]
}


// Streaming chunk types

export interface ThoughtChunk {
  type: 'thought';
  agent: string;
  content: string;
}

export interface ContentChunk {
  type: 'content';
  chunk: string;
}

export interface FinalChunk {
  type: 'final';
  from_square: string;
  to_square: string;
  move_error: string;
  tutor_answer: string;
  main_answer: string;
  transcription?: string;
}

export interface ErrorChunk {
  type: 'error';
  message: string;
}

export type StreamChunk = ThoughtChunk | ContentChunk | FinalChunk | ErrorChunk;

export interface VerboseHistoryItem {
  before: string;
  after: string;
  color: 'w' | 'b',
  piece: string,
  from: string;
  to: string;
  san: string;
  lan: string;
  promotion?: string;
}

export interface User {
  id: string
  email: string
  username: string
  role: 'user' | 'admin'
  /** The plan in force now. An admin, and a lapsed subscriber, both differ
   *  from what the account last paid for. */
  plan: 'free' | 'pro'
}

export type BillingInterval = 'monthly' | 'quarterly'

export interface Plan {
  id: 'free' | 'pro-monthly' | 'pro-quarterly'
  name: string
  tagline: string
  /** Smallest currency unit — cents for USD, kobo for NGN. */
  amount: number
  currency: string
  interval: BillingInterval | null
  features: string[]
}

export interface BillingPlans {
  plans: Plan[]
  currency: string
  /** False when the server has no Paystack key: prices show, nothing sells. */
  billing_enabled: boolean
}

/** `limit` and `remaining` are null on an unlimited plan. */
export interface Allowance {
  used: number
  limit: number | null
  remaining: number | null
}

export interface Usage {
  tutor_messages: Allowance
  voice_turns: Allowance
  saved_games: { limit: number | null }
  analysis_depth: number
  period: string
}

export interface Subscription {
  plan: 'free' | 'pro'
  purchased_plan: 'free' | 'pro'
  interval: BillingInterval | null
  expires_at: string | null
  cancelled: boolean
  is_admin: boolean
  can_cancel: boolean
  usage?: Usage
}

export interface CheckoutResponse {
  authorization_url: string
  reference: string
}

export interface VerifyResponse {
  status: string
  applied: boolean
  subscription: Subscription
}

export interface SavedGameHistoryItem {
  from_square: string;
  to_square: string;
  promotion?: string;
  fen_after: string;
}

export type MoveClassification = 'good' | 'inaccuracy' | 'mistake' | 'blunder'

export interface MoveAnalysis {
  move: string;
  best_move: string | null;
  classification: MoveClassification;
  eval_loss: number;
}

export interface GameResult {
  outcome: 'win' | 'loss' | 'draw';
  title: string;
  detail: string;
}

export interface SavedGame {
  id: string;
  fen: string;
  move_history: SavedGameHistoryItem[];
  /** Moves taken back, oldest first, waiting to be replayed. */
  undone_moves: SavedGameHistoryItem[];
  status: string;
  difficulty: Difficulty;
  created_at: string;
  updated_at: string;
}


export type VoiceModeState = "idle" | "listening" | "thinking" | "speaking";

export type Difficulty = (typeof DIFFICULTIES)[number];
