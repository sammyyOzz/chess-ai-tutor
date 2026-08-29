import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react'
import type { Subscription } from '@/types'
import { fetchSubscription } from '@/api/billing'
import { useAuth } from '@/context/auth-context'

interface SubscriptionContextType {
  subscription: Subscription | null
  isLoading: boolean
  /** Re-reads the plan and this month's usage. Called after a tutor reply so
   *  the remaining count in the sidebar stays honest, and after a payment. */
  refresh: () => Promise<void>
}

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined)

export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!isAuthenticated) {
      setSubscription(null)
      return
    }

    setIsLoading(true)
    try {
      setSubscription(await fetchSubscription())
    } catch {
      // The plan is a display concern. Failing to read it must not break the
      // page — the server enforces the limits either way.
      setSubscription(null)
    } finally {
      setIsLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    refresh()
  }, [refresh])

  return (
    <SubscriptionContext.Provider value={{ subscription, isLoading, refresh }}>
      {children}
    </SubscriptionContext.Provider>
  )
}

export function useSubscription() {
  const context = useContext(SubscriptionContext)
  if (context === undefined) {
    throw new Error('useSubscription must be used within a SubscriptionProvider')
  }
  return context
}
