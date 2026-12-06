import { create } from "zustand"
import { useAuthStore } from "@/store/auth.store"
import {
  getUserScamCheckQuota,
  type UserScamCheckQuota,
} from "../services/user-quota.service"

interface UserQuotaState {
  quota: UserScamCheckQuota | null
  sourceToken: string | null
  isLoading: boolean
  error: string | null
  fetchQuota: () => Promise<void>
}

let requestId = 0
let pending: { token: string; promise: Promise<void> } | null = null

export const useUserQuotaStore = create<UserQuotaState>((set) => ({
  quota: null,
  sourceToken: null,
  isLoading: false,
  error: null,
  fetchQuota: () => {
    const token = useAuthStore.getState().token
    if (!token) return Promise.resolve()
    if (pending?.token === token) return pending.promise
    const currentRequest = ++requestId
    set((state) => ({
      isLoading: true,
      error: null,
      sourceToken: token,
      quota: state.sourceToken === token ? state.quota : null,
    }))
    const promise = getUserScamCheckQuota()
      .then((quota) => {
        if (
          currentRequest === requestId &&
          useAuthStore.getState().token === token
        ) {
          set({ quota, isLoading: false, error: null })
        }
      })
      .catch(() => {
        if (
          currentRequest === requestId &&
          useAuthStore.getState().token === token
        ) {
          set({ isLoading: false, error: "Chưa cập nhật được hạn mức." })
        }
      })
      .finally(() => {
        if (currentRequest === requestId) pending = null
      })
    pending = { token, promise }
    return promise
  },
}))

// A previous identity must never retain data or block the new owner.
useAuthStore.subscribe((state, previous) => {
  if (state.token === previous.token) return
  requestId++
  pending = null
  useUserQuotaStore.setState({
    quota: null,
    sourceToken: null,
    isLoading: false,
    error: null,
  })
  if (state.token) void useUserQuotaStore.getState().fetchQuota()
})
