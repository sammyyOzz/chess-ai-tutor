import axios from 'axios'
import type { ChatResponse, ChatRequest, StreamChunk } from './types'

const api = axios.create({
  baseURL: 'http://localhost:8000/agent',
  headers: {
    'Content-Type': 'application/json',
  },
})

export async function sendChat(chatRequest: ChatRequest): Promise<ChatResponse> {
  try {
    const { data } = await api.post('/text-chat', chatRequest)
    return data
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(`API error: ${error.response?.status || error.message}`)
    }
    throw error
  }
}

export async function sendAudioChat(audioBlob: Blob, gameStateFen: string): Promise<ChatResponse> {
  try {
    const formData = new FormData()
    formData.append('audio', audioBlob, 'audio.webm')
    formData.append('game_state_fen', gameStateFen)

    const { data } = await api.post('/audio-chat', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })
    return data
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(`API error: ${error.response?.status || error.message}`)
    }
    throw error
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
  const response = await fetch('http://localhost:8000/agent/text-chat', {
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
  callbacks: StreamCallbacks
): Promise<void> {
  const formData = new FormData()
  formData.append('audio', audioBlob, 'audio.webm')
  formData.append('game_state_fen', gameStateFen)

  const response = await fetch('http://localhost:8000/agent/audio-chat', {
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
