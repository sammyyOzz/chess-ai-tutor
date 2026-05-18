import axios from 'axios'
import type { Message, ChatResponse } from './types'

const api = axios.create({
  baseURL: 'http://localhost:8000/agent',
  headers: {
    'Content-Type': 'application/json',
  },
})

export async function testServer(random: string): Promise<string> {
  try {
    const { data } = await api.post('/test', { data: random })
    return data.message
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(`API error: ${error.response?.status || error.message}`)
    }
    throw error
  }
}

export async function sendChat(messages: Message[]): Promise<string> {
  try {
    const { data } = await api.post<ChatResponse>('/chat', { messages })
    return data.response
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(`API error: ${error.response?.status || error.message}`)
    }
    throw error
  }
}
