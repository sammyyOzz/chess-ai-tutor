import { apiFetch, errorMessage } from '@/api/http'
import type { BillingPlans, CheckoutResponse, Subscription, VerifyResponse } from '@/types'

/** The plan catalogue. Public — the prices are on the pricing page. */
export async function fetchPlans(): Promise<BillingPlans> {
  const response = await apiFetch('/billing/plans')

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'Could not load the plans.'))
  }

  return response.json()
}

/** This account's plan, and how much of the month's allowance is left. */
export async function fetchSubscription(): Promise<Subscription> {
  const response = await apiFetch('/billing/subscription')

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'Could not load your subscription.'))
  }

  return response.json()
}

/** Starts a Paystack checkout. The caller sends the browser to the URL. */
export async function startCheckout(interval: 'monthly' | 'quarterly'): Promise<CheckoutResponse> {
  const response = await apiFetch('/billing/checkout', {
    method: 'POST',
    body: JSON.stringify({ interval }),
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'Could not start checkout. Please try again.'))
  }

  return response.json()
}

/** Confirms a payment as soon as Paystack sends the browser back.
 *
 *  The webhook is what really grants the plan; this is so the player is not
 *  left staring at a free account for however long delivery takes. Both go
 *  through the same idempotent path on the server. */
export async function verifyPayment(reference: string): Promise<VerifyResponse> {
  const response = await apiFetch('/billing/verify', {
    method: 'POST',
    body: JSON.stringify({ reference }),
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'We could not confirm that payment.'))
  }

  return response.json()
}

export async function cancelSubscription(): Promise<Subscription> {
  const response = await apiFetch('/billing/cancel', {
    method: 'POST',
  })

  if (!response.ok) {
    throw new Error(await errorMessage(response, 'Could not cancel your subscription.'))
  }

  return response.json()
}

/** Amounts come from the API in the currency's smallest unit. */
export function formatPrice(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: amount % 100 === 0 ? 0 : 2,
    }).format(amount / 100)
  } catch {
    // An unrecognised currency code would otherwise throw and blank the page.
    return `${(amount / 100).toFixed(2)} ${currency}`
  }
}
