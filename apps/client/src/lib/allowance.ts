import type { Allowance } from '@/types'

/** Whether an allowance is close enough to gone to be worth flagging.
 *
 *  The last fifth of it: 10 of the free plan's 50 tutor messages, 1 of its 5
 *  voice turns. A single threshold for both would either shout about voice
 *  from the first turn or never mention it at all.
 */
export function isLow(allowance: Allowance): boolean {
  if (allowance.limit === null || allowance.remaining === null) return false
  return allowance.remaining <= Math.max(1, Math.round(allowance.limit * 0.2))
}
