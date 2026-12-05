"use client"

import { useEffect } from "react"
import { useAuthStore } from "@/store/auth.store"
import { useUserQuotaStore } from "../store/user-quota.store"
import { quotaResetDate } from "../utils/quota-time"

export function useUserQuota() {
  const token = useAuthStore((state) => state.token)
  const state = useUserQuotaStore()
  const quota = state.sourceToken === token ? state.quota : null
  const refresh = state.fetchQuota

  useEffect(() => {
    if (!token) return
    void refresh()
    const onFocus = () => {
      void refresh()
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh()
    }
    window.addEventListener("focus", onFocus)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      window.removeEventListener("focus", onFocus)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [token, refresh])

  useEffect(() => {
    if (!token || !quota?.resetsAt) return
    const delay = quotaResetDate(quota.resetsAt).getTime() - Date.now()
    if (!Number.isFinite(delay) || delay < 0) return
    const timer = window.setTimeout(
      () => {
        void refresh()
      },
      Math.min(delay + 250, 2147483647)
    )
    return () => window.clearTimeout(timer)
  }, [token, quota?.resetsAt, refresh])

  return { quota, isLoading: state.isLoading, error: state.error, refresh }
}
