import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { User } from '@/types'
import { getMe } from '@/api'
import { config } from '@/config'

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

  useEffect(() => {
    const handleGetMe = async () => {
      const authResponse = await getMe()
      setUser(authResponse.user)
    }

    if (config.token) {
      try {
        handleGetMe()
      } catch {
        localStorage.removeItem(config.tokenStorageKey)
        window.location.href = '/login'
      } finally {
        setIsLoading(false)
      }
    } else {
      setIsLoading(false)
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
