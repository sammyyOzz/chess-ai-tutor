export type Role = 'user' | 'assistant'

export interface Message {
  role: Role;
  content: string;
}

export interface ChatRequest {
  query: string;
  game_state_fen: string;
  messages?: Message[];  // Full conversation history for context
}

export interface ChatResponse {
  move_answer: string;
  tutor_answer: string;
  answer: string;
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
  move_answer: string;
  tutor_answer: string;
  answer: string;
  transcription?: string;
}

export interface ErrorChunk {
  type: 'error';
  message: string;
}

export type StreamChunk = ThoughtChunk | ContentChunk | FinalChunk | ErrorChunk;
