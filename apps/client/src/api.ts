import axios from 'axios'
import type { Message, ChatResponse, ChatRequest } from './types'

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
