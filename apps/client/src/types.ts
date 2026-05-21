export type Role = 'user' | 'assistant'

export interface Message {
  role: Role;
  content: string;
  type?: 'text' | 'fen' | 'error';
}

export interface ChatRequest {
  user_command: string,
  game_state_fen: string
}

export interface ChatResponse {
  answer: string;
  result_type: "fen" | "text" | "error";
  transcription?: string;
}
