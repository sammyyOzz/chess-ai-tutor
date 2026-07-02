import type { ChatResponse, ChatRequest, StreamChunk, Message, ComputerMoveResponse, ComputerMoveRequest, User } from './types'
import { config } from '@/config'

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

function getAuthHeaders(includeJson = false): HeadersInit {
  const headers: Record<string, string> = {}
  const token = localStorage.getItem('token')

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  if (includeJson) {
    headers['Content-Type'] = 'application/json'
  }

  return headers
}

export async function loginUser(credentials: LoginRequest): Promise<AuthResponse> {
  try {
    const response = await fetch(`${config.apiBaseUrl}/auth/login`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(credentials),
    })

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`)
    }

    const data = await response.json() as AuthResponse
    localStorage.setItem('token', data.access_token)
    return data
  } catch (error) {
    throw new Error(`API error: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

export async function registerUser(credentials: RegisterRequest): Promise<AuthResponse> {
  try {
    const response = await fetch(`${config.apiBaseUrl}/auth/register`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(credentials),
    })

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`)
    }

    const data = await response.json() as AuthResponse
    localStorage.setItem('token', data.access_token)
    return data
  } catch (error) {
    throw new Error(`API error: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

export async function getMe(): Promise<AuthResponse> {
  const response = await fetch(`${config.apiBaseUrl}/auth/me`, {
    headers: getAuthHeaders(true),
  })

  if (!response.ok) {
    throw new Error("Failed to fetch user")
  }

  return response.json()
}

export async function sendChat(chatRequest: ChatRequest): Promise<ChatResponse> {
  try {
    const response = await fetch(`${config.apiBaseUrl}/agent/text-chat`, {
      method: 'POST',
      headers: {
        ...getAuthHeaders(true),
      },
      body: JSON.stringify(chatRequest),
    })

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    throw new Error(`API error: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

export async function sendAudioChat(audioBlob: Blob, gameStateFen: string, gameHistory: string[]): Promise<ChatResponse> {
  try {
    const formData = new FormData()
    formData.append('audio', audioBlob, 'audio.webm')
    formData.append('game_state_fen', gameStateFen)
    formData.append('game_history', JSON.stringify(gameHistory))

    const response = await fetch(`${config.apiBaseUrl}/agent/audio-chat`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: formData,
    })

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    throw new Error(`API error: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

// Streaming versions

export interface StreamCallbacks {
  onThought?: (agent: string, content: string) => void;
  onChunk?: (chunk: string) => void;
  onFinal?: (response: ChatResponse) => void;
  onError?: (error: string) => void;
  onTranscription?: (transcription: string) => void;
}

export async function sendChatStream(
  chatRequest: ChatRequest,
  callbacks: StreamCallbacks
): Promise<void> {
  const response = await fetch(`${config.apiBaseUrl}/agent/text-chat`, {
    method: 'POST',
    headers: {
      ...getAuthHeaders(true),
    },
    body: JSON.stringify(chatRequest),
  })

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`)
  }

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
        if (line.startsWith('data: ')) {
          try {
            const event: StreamChunk = JSON.parse(line.slice(6))

            switch (event.type) {
              case 'thought':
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
    }
  } finally {
    reader.releaseLock()
  }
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

  const response = await fetch(`${config.apiBaseUrl}/agent/audio-chat`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: formData,
  })

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`)
  }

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
        if (line.startsWith('data: ')) {
          try {
            const event: StreamChunk = JSON.parse(line.slice(6))

            switch (event.type) {
              case 'thought':
                if (event.agent === 'transcription') {
                  // Extract transcription from content
                  const match = event.content.match(/Transcribed: (.+)/)
                  if (match) {
                    callbacks.onTranscription?.(match[1])
                  }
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
    }
  } finally {
    reader.releaseLock()
  }
}

export async function computerMove(computerMoveRequest: ComputerMoveRequest): Promise<ComputerMoveResponse> {
  try {
    const response = await fetch(`${config.apiBaseUrl}/computer-move`, {
      method: 'POST',
      headers: {
        ...getAuthHeaders(true),
      },
      body: JSON.stringify(computerMoveRequest),
    })

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    throw new Error(`API error: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

export function analyzeMove(gameId: string, gameHistory: string[]) {
  fetch(`${config.apiBaseUrl}/analyze/${gameId}`, {
    method: 'POST',
    headers: {
      ...getAuthHeaders(true),
    },
    body: JSON.stringify({ game_history: gameHistory }),
  }).catch(error => {
    console.error('Analysis request failed:', error)
  })
}