import type { ChatResponse, ChatRequest, StreamChunk, Message, ComputerMoveResponse, ComputerMoveRequest, MoveAnalysis, User } from './types'
import { config } from '@/config'
import { apiFetch } from '@/api/http'

export interface LoginRequest {
  email: string
  password: string
}

export interface RegisterRequest {
  email: string
  username: string
  password: string
}

interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}

/** Surfaces the API's own `detail` message ("Email already registered") instead
 *  of a bare status code, which is all the user used to see. */
async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json()
    if (typeof body?.detail === 'string') return body.detail
  } catch {
    // no JSON body — fall through
  }
  return fallback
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

export async function getMe(): Promise<AuthResponse> {
  const response = await apiFetch('/auth/me')

  if (!response.ok) {
    throw new Error('Failed to fetch user')
  }

  return response.json()
}

// Streaming

export interface StreamCallbacks {
  onThought?: (agent: string, content: string) => void;
  onChunk?: (chunk: string) => void;
  onFinal?: (response: ChatResponse) => void;
  onError?: (error: string) => void;
  onTranscription?: (transcription: string) => void;
}

/** Reads an SSE stream to completion, dispatching each event to `callbacks`. */
async function consumeEventStream(response: Response, callbacks: StreamCallbacks): Promise<void> {
  if (!response.body) {
    throw new Error('No response body')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue

        try {
          const event: StreamChunk = JSON.parse(line.slice(6))

          switch (event.type) {
            case 'thought':
              if (event.agent === 'transcription') {
                const match = event.content.match(/Transcribed: (.+)/)
                if (match) callbacks.onTranscription?.(match[1])
              }
              callbacks.onThought?.(event.agent, event.content)
              break
            case 'content':
              callbacks.onChunk?.(event.chunk)
              break
            case 'final':
              callbacks.onFinal?.({
                from_square: event.from_square,
                to_square: event.to_square,
                move_error: event.move_error,
                tutor_answer: event.tutor_answer,
                main_answer: event.main_answer,
                transcription: event.transcription,
              })
              break
            case 'error':
              callbacks.onError?.(event.message)
              break
          }
        } catch (e) {
          console.error('Failed to parse SSE event:', line, e)
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}

export async function sendChatStream(
  chatRequest: ChatRequest,
  callbacks: StreamCallbacks
): Promise<void> {
  const response = await apiFetch('/agent/text-chat', {
    method: 'POST',
    body: JSON.stringify(chatRequest),
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, `API error: ${response.status}`))
  }

  await consumeEventStream(response, callbacks)
}

export async function sendAudioChatStream(
  audioBlob: Blob,
  gameId: string,
  gameStateFen: string,
  gameHistory: string[],
  messages: Message[],
  callbacks: StreamCallbacks
): Promise<void> {
  const formData = new FormData()
  formData.append('audio', audioBlob, 'audio.webm')
  formData.append('game_id', gameId)
  formData.append('game_state_fen', gameStateFen)
  formData.append('game_history', JSON.stringify(gameHistory))
  formData.append('messages', JSON.stringify(messages))

  const response = await apiFetch('/agent/audio-chat', {
    method: 'POST',
    json: false,
    body: formData,
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, `API error: ${response.status}`))
  }

  await consumeEventStream(response, callbacks)
}

export async function computerMove(computerMoveRequest: ComputerMoveRequest): Promise<ComputerMoveResponse> {
  const response = await apiFetch('/computer-move', {
    method: 'POST',
    body: JSON.stringify(computerMoveRequest),
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, `API error: ${response.status}`))
  }

  return response.json()
}

export function analyzeMove(gameId: string, gameHistory: string[]) {
  apiFetch(`/analyze/${gameId}`, {
    method: 'POST',
    body: JSON.stringify({ game_history: gameHistory }),
  }).catch(error => {
    console.error('Analysis request failed:', error)
  })
}

/** Reads whatever the background worker has classified so far. Entry `i`
 *  describes ply `i` of the game. */
export async function fetchAnalysis(gameId: string): Promise<MoveAnalysis[]> {
  const response = await apiFetch(`/analyze/${gameId}`)

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`)
  }

  const data = await response.json()
  return data.analysis ?? []
}
