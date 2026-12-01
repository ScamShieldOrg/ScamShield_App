"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { isAxiosError } from "axios"
import {
  normalizeScamCheckRequest,
  validateScamCheck,
} from "../utils/check-validation"
import { findGuestQuickDemo } from "../utils/guest-quick-demo"
import {
  getGuestQuota,
  restoreGuestSession,
  submitGuestCheck,
} from "../services/guest-check.service"
import type {
  GuestCheckRequest,
  GuestCheckResult,
  GuestQuota,
  GuestInputType,
} from "../types/guest-check.types"

type Phase = "initializing" | "idle" | "scanning" | "updating"

const VISIBILITY_REFRESH_COOLDOWN_MS = 60_000

type ResultMap = Partial<Record<GuestInputType, GuestCheckResult | null>>
type ErrorMap = Partial<Record<GuestInputType, string | null>>
type ElapsedMap = Partial<Record<GuestInputType, number>>
type SubmittedContentMap = Partial<Record<GuestInputType, string>>

/** Real measurement helper; never a made-up duration. */
function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now()
}

function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    if (!error.response) {
      return "Kết nối bị gián đoạn hoặc quá thời gian chờ. Yêu cầu có thể đã được xử lý. Kiểm tra lại lượt còn lại trước khi thử lại."
    }
    if (error.response.status === 429)
      return "Bạn đã sử dụng hết lượt kiểm tra trong ngày."
    if (error.response.status === 401)
      return "Phiên khách đã hết hạn. Vui lòng cập nhật lượt còn lại rồi thử lại."
    return (
      error.response.data?.message ||
      "Chưa thể kiểm tra nội dung. Vui lòng thử lại sau."
    )
  }
  return error instanceof Error
    ? error.message
    : "Đã xảy ra lỗi. Vui lòng thử lại."
}

/**
 * Guest scan state machine.
 *
 * Results, submitted content and errors are keyed by the input type of the
 * submitted request, not by a render-time prop, so switching tabs mid-flight
 * never files a result under the wrong type.
 */
export function useGuestScamCheck(inputType: GuestInputType) {
  const [phase, setPhase] = useState<Phase>("initializing")
  const [quota, setQuota] = useState<GuestQuota | null>(null)
  const [quotaRefreshing, setQuotaRefreshing] = useState(false)
  const [results, setResults] = useState<ResultMap>({})
  const [errors, setErrors] = useState<ErrorMap>({})
  const [elapsedByType, setElapsedByType] = useState<ElapsedMap>({})
  const [submittedByType, setSubmittedByType] = useState<SubmittedContentMap>(
    {}
  )
  const [quotaError, setQuotaError] = useState<string | null>(null)
  const [lastSubmittedType, setLastSubmittedType] =
    useState<GuestInputType | null>(null)

  const resultType = lastSubmittedType ?? inputType
  const result = results[resultType] ?? null
  const error = errors[resultType] ?? null
  const executionTimeMs = elapsedByType[resultType] ?? 0
  const lastSubmittedContent = submittedByType[resultType] ?? ""

  const locked = useRef(false)
  const quotaRefreshLocked = useRef(false)
  const token = useRef<string | null>(null)
  const lastQuotaFetchedAt = useRef(0)
  const quotaRef = useRef<GuestQuota | null>(null)

  const updateQuota = useCallback((next: GuestQuota) => {
    quotaRef.current = next
    lastQuotaFetchedAt.current = Date.now()
    setQuota(next)
    setQuotaError(null)
  }, [])

  const writeResult = useCallback(
    (type: GuestInputType, value: GuestCheckResult | null) => {
      setResults((previous) => ({ ...previous, [type]: value }))
    },
    []
  )

  const writeError = useCallback(
    (type: GuestInputType, value: string | null) => {
      setErrors((previous) => ({ ...previous, [type]: value }))
    },
    []
  )

  const refreshQuota = useCallback(async () => {
    if (locked.current || quotaRefreshLocked.current) return
    quotaRefreshLocked.current = true
    setQuotaRefreshing(true)
    try {
      let activeToken = token.current
      if (!activeToken) {
        const session = await restoreGuestSession()
        activeToken = session.sessionToken
        token.current = activeToken
      }
      try {
        updateQuota(await getGuestQuota(activeToken))
      } catch (err) {
        if (isAxiosError(err) && err.response?.status === 401) {
          const session = await restoreGuestSession()
          token.current = session.sessionToken
          updateQuota(await getGuestQuota(session.sessionToken))
        } else {
          throw err
        }
      }
    } catch (err) {
      setQuotaError(errorMessage(err))
    } finally {
      quotaRefreshLocked.current = false
      setQuotaRefreshing(false)
    }
  }, [updateQuota])

  useEffect(() => {
    let active = true
    locked.current = true
    async function initialize() {
      try {
        const session = await restoreGuestSession()
        const initialQuota = await getGuestQuota(session.sessionToken)
        if (active) {
          token.current = session.sessionToken
          updateQuota(initialQuota)
        }
      } catch (err) {
        if (active) setQuotaError(errorMessage(err))
      } finally {
        if (active) {
          locked.current = false
          setPhase("idle")
        }
      }
    }
    void initialize()
    return () => {
      active = false
    }
  }, [updateQuota])

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden || locked.current || quotaRefreshLocked.current) return
      const currentTime = Date.now()
      const resetsAtMs = quotaRef.current?.resetsAt
        ? Date.parse(quotaRef.current.resetsAt)
        : Number.NaN
      const crossedReset =
        Number.isFinite(resetsAtMs) && currentTime >= resetsAtMs
      const stale =
        currentTime - lastQuotaFetchedAt.current >= VISIBILITY_REFRESH_COOLDOWN_MS
      if (crossedReset || stale) {
        void refreshQuota()
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange)
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange)
  }, [refreshQuota])

  const submit = async (request: GuestCheckRequest) => {
    if (locked.current) return
    const payload = normalizeScamCheckRequest(request)
    const submittedType = payload.inputType
    setLastSubmittedType(submittedType)
    setSubmittedByType((previous) => ({
      ...previous,
      [submittedType]: payload.content,
    }))
    const validationError = validateScamCheck(payload)
    writeError(submittedType, validationError)
    if (validationError) return
    const demoResult = findGuestQuickDemo(submittedType, payload.content)
    if (demoResult) {
      const startedAt = now()
      setElapsedByType((previous) => ({
        ...previous,
        [submittedType]: Math.max(1, Math.round(now() - startedAt)),
      }))
      writeResult(submittedType, demoResult)
      return
    }
    locked.current = true
    writeResult(submittedType, null)
    setPhase("scanning")
    let attemptedScan = false
    try {
      let activeToken = token.current
      if (!activeToken) {
        const session = await restoreGuestSession()
        activeToken = session.sessionToken
        token.current = activeToken
      }
      const currentQuota = await getGuestQuota(activeToken)
      updateQuota(currentQuota)
      if (currentQuota.remaining <= 0) {
        writeError(
          submittedType,
          "Bạn đã sử dụng hết lượt kiểm tra trong ngày."
        )
        return
      }
      attemptedScan = true
      const startedAt = now()
      const scanResult = await submitGuestCheck(activeToken, payload)
      const durationMs = now() - startedAt
      setElapsedByType((previous) => ({
        ...previous,
        [submittedType]: durationMs,
      }))
      writeResult(submittedType, scanResult)
    } catch (err) {
      writeError(submittedType, errorMessage(err))
      if (!attemptedScan)
        setQuotaError(
          "Chưa xác minh được lượt còn lại. Vui lòng cập nhật và thử lại."
        )
      if (isAxiosError(err) && err.response?.status === 401) {
        try {
          token.current = (await restoreGuestSession()).sessionToken
          writeError(
            submittedType,
            "Phiên khách đã được khôi phục. Vui lòng bấm Thử lại."
          )
        } catch {
          token.current = null
        }
      }
    } finally {
      if (attemptedScan && token.current) {
        setPhase("updating")
        try {
          updateQuota(await getGuestQuota(token.current))
        } catch {
          setQuotaError(
            "Chưa cập nhật được lượt còn lại. Vui lòng thử làm mới lại."
          )
        }
      }
      locked.current = false
      setPhase("idle")
    }
  }

  const clearResult = (type: GuestInputType = resultType) => {
    writeResult(type, null)
    writeError(type, null)
  }

  return {
    phase,
    quota,
    quotaLoading: phase === "initializing" || quotaRefreshing,
    result,
    error,
    quotaError,
    lastSubmittedType,
    lastSubmittedContent,
    executionTimeMs,
    submit,
    refreshQuota,
    clearResult,
  }
}
