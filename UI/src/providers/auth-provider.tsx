"use client"

import * as React from "react"
import { useRefreshToken } from "@/hooks/use-refresh-token"
import type { UserRole } from "@/types/user"

const AuthSessionContext = React.createContext<{
  isInitialized: boolean
  token: string | null
  role: UserRole | null
}>({
  isInitialized: false,
  token: null,
  role: null,
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { isInitialized, token, role } = useRefreshToken()
  return (
    <AuthSessionContext.Provider value={{ isInitialized, token, role }}>
      {children}
    </AuthSessionContext.Provider>
  )
}

export function useAuthSession() {
  return React.useContext(AuthSessionContext)
}
