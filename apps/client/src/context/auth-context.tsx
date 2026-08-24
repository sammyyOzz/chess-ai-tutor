import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { User } from '@/types'
import { getMe } from '@/api/auth'
import { config } from '@/config'
import { setUnauthorizedHandler } from '@/api/http'

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  logout: () => void
  _setUser: (user: User | null) => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Any 401 means the stored token is dead. Dropping the user sends the route
  // guard to /login instead of leaving the app stuck behind a spinner.
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null))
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
        const authResponse = await getMe()
        if (!cancelled) setUser(authResponse.user)
      } catch {
        // Expired or tampered token — clear it so the next load starts clean.
        localStorage.removeItem(config.tokenStorageKey)
        if (!cancelled) setUser(null)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
  }, [])

  const logout = () => {
    setUser(null)
    localStorage.removeItem(config.tokenStorageKey)
  }

  const _setUser = (user: User | null) => {
    setUser(user)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        logout,
        _setUser,
      }}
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
