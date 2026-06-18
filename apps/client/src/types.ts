export type Role = 'user' | 'assistant'

export interface Message {
  role: Role;
  content: string;
}

export interface ChatRequest {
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
