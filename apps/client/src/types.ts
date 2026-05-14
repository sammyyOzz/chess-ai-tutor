export type Role = 'user' | 'assistant'

export interface Message {
  role: Role
  content: string
}

export interface ChatRequest {
  messages: Message[]
}

export interface ChatResponse {
  response: string
}
