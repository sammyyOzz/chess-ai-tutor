import type { ChatResponse, ChatRequest, StreamChunk, Message } from './types'

const API_BASE_URL = 'http://localhost:8000/agent'

export async function sendChat(chatRequest: ChatRequest): Promise<ChatResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/text-chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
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

export async function sendAudioChat(audioBlob: Blob, gameStateFen: string): Promise<ChatResponse> {
  try {
    const formData = new FormData()
    formData.append('audio', audioBlob, 'audio.webm')
    formData.append('game_state_fen', gameStateFen)

    const response = await fetch(`${API_BASE_URL}/audio-chat`, {
      method: 'POST',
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
  const response = await fetch(`${API_BASE_URL}/text-chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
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
                  move_answer: event.move_answer,
                  tutor_answer: event.tutor_answer,
                  answer: event.answer,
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
  gameStateFen: string,
  messages: Message[],  // Full conversation history
  callbacks: StreamCallbacks
): Promise<void> {
  const formData = new FormData()
  formData.append('audio', audioBlob, 'audio.webm')
  formData.append('game_state_fen', gameStateFen)
  // Include conversation history
  formData.append('messages', JSON.stringify(messages))

  const response = await fetch(`${API_BASE_URL}/audio-chat`, {
    method: 'POST',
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
                  move_answer: event.move_answer,
                  tutor_answer: event.tutor_answer,
                  answer: event.answer,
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
