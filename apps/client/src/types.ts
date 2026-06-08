export type Role = 'user' | 'assistant'

export interface Message {
  role: Role;
  content: string;
}

export interface ChatRequest {
  query: string,
  game_state_fen: string
}

export interface ChatResponse {
  move_answer: string;
  tutor_answer: string;
  answer: string;
  transcription?: string;
}
