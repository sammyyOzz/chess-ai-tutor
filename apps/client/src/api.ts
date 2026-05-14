import type { Message, ChatResponse } from './types'

export async function sendChat(messages: Message[]): Promise<string> {
  const res = await fetch('/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  })

  if (!res.ok) {
    throw new Error(`API error: ${res.status}`)
  }

  const data: ChatResponse = await res.json()
  return data.response
}
