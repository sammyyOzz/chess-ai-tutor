import { apiFetch, errorMessage } from '@/api/http'

export async function sendSupportMessage(subject: string, message: string): Promise<void> {
  const response = await apiFetch('/support/messages', {
    method: 'POST',
    body: JSON.stringify({ subject, message }),
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'Could not send your message'))
  }
}