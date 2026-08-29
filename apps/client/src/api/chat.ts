import type { ChatRequest, ChatResponse, Message, StreamChunk } from '@/types'
import { apiFetch, errorMessage, planLimitError } from '@/api/http'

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
    // A 402 means the month's allowance is gone, which the sidebar turns into
    // an upgrade prompt rather than an error.
    throw (await planLimitError(response)) ??
      new Error(await errorMessage(response, `API error: ${response.status}`))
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
    throw (await planLimitError(response)) ??
      new Error(await errorMessage(response, `API error: ${response.status}`))
  }

  await consumeEventStream(response, callbacks)
}
