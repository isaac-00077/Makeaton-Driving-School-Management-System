import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { registerUnauthorizedHandler, setAuthToken } from '../services/api'
import { loginRequest } from '../services/auth'

const AuthContext = createContext(null)

/**
 * AuthContext stores the JWT strictly in memory (never localStorage/password storage).
 * Note: Client-side logout clears React state and query cache, but does not revoke
 * an already-issued JWT on the server prior to its expiry.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const queryClient = useQueryClient()

  const logout = useCallback(
    (reason) => {
      setAuthToken(null)
      setToken(null)
      setUser(null)
      queryClient.clear()
      if (reason) {
        toast.info(reason)
      }
    },
    [queryClient]
  )

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      logout('Your session expired. Please sign in again.')
    })
    return () => registerUnauthorizedHandler(null)
  }, [logout])

  const login = useCallback(async (email, password) => {
    const response = await loginRequest(email, password)
    setAuthToken(response.access_token)
    setToken(response.access_token)
    setUser(response.user)
    return response.user
  }, [])

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      login,
      logout,
    }),
    [user, token, login, logout]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.')
  }
  return ctx
}
