import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { getMe, login as loginRequest, type AdminAccount } from '@/api/auth'
import { config } from '@/config'
import { ForbiddenError, setUnauthorizedHandler } from '@/api/http'

interface AuthContextType {
  admin: AdminAccount | null
  isAuthenticated: boolean
  isLoading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<AdminAccount | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Any 401 means the stored token is dead. Dropping the account sends the
  // route guard to /login instead of leaving the app behind a spinner.
  useEffect(() => {
    setUnauthorizedHandler(() => setAdmin(null))
    return () => setUnauthorizedHandler(null)
  }, [])

  useEffect(() => {
    let cancelled = false

    const restoreSession = async () => {
      if (!config.token) {
        setIsLoading(false)
        return
      }

      try {
        const { user } = await getMe()
        // A token minted for a player is a perfectly valid token — it is only
        // useless here. Rejected on restore as well as at sign-in, so an
        // account demoted since its last visit cannot keep the panel open.
        if (user.role !== 'admin') throw new ForbiddenError('This account is not an admin.')
        if (!cancelled) setAdmin(user)
      } catch {
        localStorage.removeItem(config.tokenStorageKey)
        if (!cancelled) setAdmin(null)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
  }, [])

  const signIn = async (email: string, password: string) => {
    const response = await loginRequest(email, password)

    if (response.user.role !== 'admin') {
      // Never stored: a player's token in the admin's slot would survive the
      // reload and put the app in a state only a manual clear could fix.
      throw new ForbiddenError('This account is not an admin.')
    }

    localStorage.setItem(config.tokenStorageKey, response.access_token)
    setAdmin(response.user)
  }

  const signOut = () => {
    setAdmin(null)
    localStorage.removeItem(config.tokenStorageKey)
  }

  return (
    <AuthContext.Provider
      value={{ admin, isAuthenticated: !!admin, isLoading, signIn, signOut }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
