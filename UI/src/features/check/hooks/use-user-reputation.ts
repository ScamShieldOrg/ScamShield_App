"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useAuthStore } from "@/store/auth.store"
import {
  getUserReputation,
  type UserReputation,
} from "../services/user-reputation.service"
import { useUserQuota } from "./use-user-quota"

export function useUserReputation() {
  const token = useAuthStore((state) => state.token)
  const { quota, error: quotaError, refresh: refreshQuota } = useUserQuota()
  const [snapshot, setSnapshot] = useState<{
    token: string
    data: UserReputation
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const requestId = useRef(0)

  const refresh = useCallback(async () => {
    const id = ++requestId.current
    if (!token) return
    setIsLoading(true)
    setError(null)
    try {
      const data = await getUserReputation()
      if (id !== requestId.current || useAuthStore.getState().token !== token)
        return
      setSnapshot({ token, data })
    } catch (err) {
      if (id === requestId.current && useAuthStore.getState().token === token) {
        setError(
          err instanceof Error ? err.message : "Chưa tải được hạng uy tín."
        )
      }
    } finally {
      if (id === requestId.current) setIsLoading(false)
    }
  }, [token])

  const invalidate = useCallback(() => {
    requestId.current++
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh()
    }, 0)
    const onFocus = () => {
      void refresh()
    }
    window.addEventListener("focus", onFocus)
    return () => {
      invalidate()
      window.clearTimeout(timer)
      window.removeEventListener("focus", onFocus)
    }
  }, [refresh, invalidate, quota?.rankName])

  const data = snapshot?.token === token ? snapshot.data : null
  return {
    data,
    quota: quota ?? data?.quota ?? null,
    error: error ?? quotaError,
    isLoading,
    refresh: async () => {
      await Promise.all([refresh(), refreshQuota()])
    },
  }
}
