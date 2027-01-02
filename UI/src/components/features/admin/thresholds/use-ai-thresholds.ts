"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import axios from "axios"
import {
  getAdminAiThresholds,
  previewAdminAiThresholds,
  resetAdminAiThresholds,
  rollbackAdminAiThresholds,
  updateAdminAiThresholds,
  type AdminAiThresholdPreview,
  type AdminAiThresholdState,
} from "@/features/admin/services/admin-ai-thresholds"
import {
  getAdminAuditLogs,
  type AuditLogEntry,
} from "@/features/admin/services/admin-audit-logs"
import {
  areThresholdsEqual,
  getActivePresetId,
  getDeviationWarnings,
  parseDraftThresholds,
  parseTier1Thresholds,
  THRESHOLD_PRESETS,
  toThresholdDraft,
  validateDraftThresholds,
  validateReason,
  validateThresholdNumbers,
  validateTier1Numbers,
  type ThresholdDraft,
  type ThresholdFieldKey,
  type ThresholdPresetId,
} from "./threshold-presets"

export interface ThresholdNotice {
  tone: "success" | "error"
  text: string
}

const EMPTY_DRAFT: ThresholdDraft = {
  tier1TauLow: "",
  tier1TauHigh: "",
  tier2LowRiskThreshold: "",
  tier2ScamRiskThreshold: "",
  reason: "",
}

function isAbortError(error: unknown): boolean {
  return (
    axios.isCancel(error) ||
    (error instanceof Error && error.name === "AbortError")
  )
}

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message
  }
  return fallback
}

export function useAiThresholds() {
  const [state, setState] = useState<AdminAiThresholdState | null>(null)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [auditError, setAuditError] = useState<string | null>(null)

  const [draft, setDraft] = useState<ThresholdDraft>(EMPTY_DRAFT)
  const [confirmed, setConfirmed] = useState(false)
  const [submittingAction, setSubmittingAction] = useState<
    "update" | "reset" | "rollback" | null
  >(null)
  const [notice, setNotice] = useState<ThresholdNotice | null>(null)

  const [preview, setPreview] = useState<AdminAiThresholdPreview | null>(null)
  const [previewMessage, setPreviewMessage] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const fetchControllerRef = useRef<AbortController | null>(null)
  const requestGenerationRef = useRef(0)
  const draftRevisionRef = useRef(0)
  const previewGenerationRef = useRef(0)
  const activeVersionRef = useRef<number | null>(null)

  const invalidatePreview = useCallback(() => {
    previewGenerationRef.current += 1
    setPreview(null)
    setPreviewMessage(null)
    setPreviewError(null)
  }, [])

  const fetchAuditLogs = useCallback(async (signal: AbortSignal) => {
    try {
      const page = await getAdminAuditLogs(
        { entityType: "AI_THRESHOLD_CONFIG" },
        0,
        20,
        signal
      )
      if (!signal.aborted) {
        setAuditLogs(page.data)
        setAuditError(null)
      }
    } catch (err) {
      if (!signal.aborted && !isAbortError(err)) {
        setAuditError(
          toErrorMessage(err, "Không thể tải nhật ký cấu hình ngưỡng AI.")
        )
      }
    }
  }, [])

  const runWorkspaceFetch = useCallback(
    async (controller: AbortController, syncDraft: boolean) => {
      const requestGeneration = ++requestGenerationRef.current
      const startDraftRevision = draftRevisionRef.current
      const auditPromise = fetchAuditLogs(controller.signal)

      try {
        const nextState = await getAdminAiThresholds(controller.signal)
        if (
          !controller.signal.aborted &&
          requestGenerationRef.current === requestGeneration
        ) {
          if (
            activeVersionRef.current !== null &&
            activeVersionRef.current !== nextState.active.version
          ) {
            invalidatePreview()
          }
          activeVersionRef.current = nextState.active.version
          setState(nextState)
          setError(null)
          if (syncDraft && draftRevisionRef.current === startDraftRevision) {
            setDraft(toThresholdDraft(nextState.active))
            setConfirmed(false)
          }
        }
      } catch (err) {
        if (
          !controller.signal.aborted &&
          requestGenerationRef.current === requestGeneration &&
          !isAbortError(err)
        ) {
          setError(
            toErrorMessage(err, "Không thể tải cấu hình ngưỡng AI Pipeline.")
          )
        }
      } finally {
        await auditPromise
        if (
          !controller.signal.aborted &&
          requestGenerationRef.current === requestGeneration
        ) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [fetchAuditLogs, invalidatePreview]
  )

  useEffect(() => {
    const controller = new AbortController()
    fetchControllerRef.current = controller
    const requestGeneration = ++requestGenerationRef.current
    const startDraftRevision = draftRevisionRef.current

    async function loadInitial() {
      const auditPromise = getAdminAuditLogs(
        { entityType: "AI_THRESHOLD_CONFIG" },
        0,
        20,
        controller.signal
      )
        .then((page) => {
          if (
            !controller.signal.aborted &&
            requestGenerationRef.current === requestGeneration
          ) {
            setAuditLogs(page.data)
            setAuditError(null)
          }
        })
        .catch((err: unknown) => {
          if (
            !controller.signal.aborted &&
            requestGenerationRef.current === requestGeneration &&
            !isAbortError(err)
          ) {
            setAuditError(
              toErrorMessage(err, "Không thể tải nhật ký cấu hình ngưỡng AI.")
            )
          }
        })

      try {
        const nextState = await getAdminAiThresholds(controller.signal)
        if (
          !controller.signal.aborted &&
          requestGenerationRef.current === requestGeneration
        ) {
          if (
            activeVersionRef.current !== null &&
            activeVersionRef.current !== nextState.active.version
          ) {
            invalidatePreview()
          }
          activeVersionRef.current = nextState.active.version
          setState(nextState)
          setError(null)
          if (draftRevisionRef.current === startDraftRevision) {
            setDraft(toThresholdDraft(nextState.active))
            setConfirmed(false)
          }
        }
      } catch (err) {
        if (
          !controller.signal.aborted &&
          requestGenerationRef.current === requestGeneration &&
          !isAbortError(err)
        ) {
          setError(
            toErrorMessage(err, "Không thể tải cấu hình ngưỡng AI Pipeline.")
          )
        }
      } finally {
        await auditPromise
        if (
          !controller.signal.aborted &&
          requestGenerationRef.current === requestGeneration
        ) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }

    void loadInitial()
    return () => {
      controller.abort()
    }
  }, [invalidatePreview])

  const parsedDraft = useMemo(() => parseDraftThresholds(draft), [draft])

  const isDirty = useMemo(() => {
    if (!state) return false
    if (!parsedDraft) return true
    return !areThresholdsEqual(parsedDraft, state.active)
  }, [parsedDraft, state])

  const numericError = useMemo(() => {
    if (!state) return null
    return validateThresholdNumbers(draft, state.bounds)
  }, [draft, state])

  const tier1Error = useMemo(() => {
    if (!state) return null
    return validateTier1Numbers(draft, state.bounds)
  }, [draft, state])

  const validationError = useMemo(() => {
    if (!state) return null
    return validateDraftThresholds(draft, state.bounds)
  }, [draft, state])

  const deviationWarnings = useMemo(() => {
    if (!state) return []
    return getDeviationWarnings(parsedDraft, state.defaults)
  }, [parsedDraft, state])

  const activePresetId = useMemo(() => {
    if (!state) return null
    return getActivePresetId(parsedDraft, state.defaults)
  }, [parsedDraft, state])

  const updateField = useCallback(
    (key: ThresholdFieldKey, value: string) => {
      draftRevisionRef.current += 1
      setDraft((prev) => ({ ...prev, [key]: value }))
      setConfirmed(false)
      setNotice(null)
      if (key === "tier1TauLow" || key === "tier1TauHigh") {
        invalidatePreview()
      }
    },
    [invalidatePreview]
  )

  const setReason = useCallback((value: string) => {
    draftRevisionRef.current += 1
    setDraft((prev) => ({ ...prev, reason: value }))
    setNotice(null)
  }, [])

  const applyPreset = useCallback(
    (presetId: ThresholdPresetId) => {
      if (!state) return
      const preset = THRESHOLD_PRESETS.find((item) => item.id === presetId)
      if (!preset) return
      const values = preset.getValues(state.defaults)
      draftRevisionRef.current += 1
      setDraft((prev) => toThresholdDraft(values, prev.reason))
      setConfirmed(false)
      setNotice(null)
      invalidatePreview()
    },
    [invalidatePreview, state]
  )

  const resetDraftToActive = useCallback(() => {
    if (!state) return
    draftRevisionRef.current += 1
    setDraft(toThresholdDraft(state.active))
    setConfirmed(false)
    setNotice(null)
    invalidatePreview()
  }, [invalidatePreview, state])

  const cancelPendingReads = useCallback(() => {
    fetchControllerRef.current?.abort()
    fetchControllerRef.current = null
    requestGenerationRef.current += 1
    setRefreshing(false)
  }, [])

  const refreshAuditLogsOnly = useCallback(async () => {
    const controller = new AbortController()
    await fetchAuditLogs(controller.signal)
  }, [fetchAuditLogs])

  const reconcileAfterMutationError = useCallback(async () => {
    const controller = new AbortController()
    fetchControllerRef.current?.abort()
    fetchControllerRef.current = controller
    await runWorkspaceFetch(controller, true)
  }, [runWorkspaceFetch])

  const applyChanges = useCallback(async (): Promise<boolean> => {
    if (!state || submittingAction) return false
    const errorMessage = validateDraftThresholds(draft, state.bounds)
    if (errorMessage || !parsedDraft) {
      setNotice({
        tone: "error",
        text: errorMessage ?? "Giá trị ngưỡng không hợp lệ.",
      })
      return false
    }
    if (!confirmed) {
      setNotice({
        tone: "error",
        text: "Vui lòng đánh dấu xác nhận trước khi áp dụng cấu hình.",
      })
      return false
    }

    cancelPendingReads()
    setSubmittingAction("update")
    setNotice(null)
    try {
      const updated = await updateAdminAiThresholds({
        ...parsedDraft,
        reason: draft.reason.trim(),
      })
      requestGenerationRef.current += 1
      draftRevisionRef.current += 1
      activeVersionRef.current = updated.active.version
      setState(updated)
      setError(null)
      setDraft(toThresholdDraft(updated.active))
      setConfirmed(false)
      invalidatePreview()
      setNotice({
        tone: "success",
        text: `Đã áp dụng cấu hình phiên bản v${updated.active.version} cho AI Pipeline.`,
      })
      await refreshAuditLogsOnly()
      return true
    } catch (err) {
      setNotice({
        tone: "error",
        text: toErrorMessage(
          err,
          "Không thể cập nhật cấu hình ngưỡng AI Pipeline."
        ),
      })
      await reconcileAfterMutationError()
      return false
    } finally {
      setSubmittingAction(null)
    }
  }, [
    cancelPendingReads,
    confirmed,
    draft,
    invalidatePreview,
    parsedDraft,
    reconcileAfterMutationError,
    refreshAuditLogsOnly,
    state,
    submittingAction,
  ])

  const resetToDefault = useCallback(
    async (reason: string): Promise<boolean> => {
      if (!state || submittingAction) return false
      const reasonErr = validateReason(reason)
      if (reasonErr) {
        setNotice({ tone: "error", text: reasonErr })
        return false
      }

      cancelPendingReads()
      setSubmittingAction("reset")
      setNotice(null)
      try {
        const updated = await resetAdminAiThresholds(reason.trim())
        requestGenerationRef.current += 1
        draftRevisionRef.current += 1
        setState(updated)
        setError(null)
        setDraft(toThresholdDraft(updated.active))
        setConfirmed(false)
        invalidatePreview()
        setNotice({
          tone: "success",
          text: `Đã khôi phục ngưỡng mặc định đã hiệu chuẩn (phiên bản v${updated.active.version}).`,
        })
        await refreshAuditLogsOnly()
        return true
      } catch (err) {
        setNotice({
          tone: "error",
          text: toErrorMessage(
            err,
            "Không thể khôi phục ngưỡng AI Pipeline mặc định."
          ),
        })
        await reconcileAfterMutationError()
        return false
      } finally {
        setSubmittingAction(null)
      }
    },
    [
      cancelPendingReads,
      invalidatePreview,
      reconcileAfterMutationError,
      refreshAuditLogsOnly,
      state,
      submittingAction,
    ]
  )

  const rollbackToVersion = useCallback(
    async (version: number, reason: string): Promise<boolean> => {
      if (!state || submittingAction) return false
      const reasonErr = validateReason(reason)
      if (reasonErr) {
        setNotice({ tone: "error", text: reasonErr })
        return false
      }

      cancelPendingReads()
      setSubmittingAction("rollback")
      setNotice(null)
      try {
        const updated = await rollbackAdminAiThresholds(version, reason.trim())
        requestGenerationRef.current += 1
        draftRevisionRef.current += 1
        setState(updated)
        setError(null)
        setDraft(toThresholdDraft(updated.active))
        setConfirmed(false)
        invalidatePreview()
        setNotice({
          tone: "success",
          text: `Đã hoàn tác về cấu hình từ v${version} (tạo phiên bản áp dụng v${updated.active.version}).`,
        })
        await refreshAuditLogsOnly()
        return true
      } catch (err) {
        setNotice({
          tone: "error",
          text: toErrorMessage(
            err,
            `Không thể hoàn tác về phiên bản v${version}.`
          ),
        })
        await reconcileAfterMutationError()
        return false
      } finally {
        setSubmittingAction(null)
      }
    },
    [
      cancelPendingReads,
      invalidatePreview,
      reconcileAfterMutationError,
      refreshAuditLogsOnly,
      state,
      submittingAction,
    ]
  )

  const runPreview = useCallback(
    async (message: string): Promise<boolean> => {
      if (!state || previewLoading) return false
      const trimmed = message.trim()
      if (!trimmed) {
        setPreviewError("Vui lòng nhập nội dung tin nhắn mẫu để chạy thử.")
        return false
      }
      const tier1Values = parseTier1Thresholds(draft)
      if (tier1Error || !tier1Values) {
        setPreviewError(
          tier1Error ??
            "Ngưỡng Tầng 1 hiện tại không hợp lệ, hãy điều chỉnh trước khi chạy thử."
        )
        return false
      }

      const previewGen = ++previewGenerationRef.current
      setPreviewLoading(true)
      setPreviewError(null)
      try {
        const result = await previewAdminAiThresholds({
          message: trimmed,
          tier1TauLow: tier1Values.tier1TauLow,
          tier1TauHigh: tier1Values.tier1TauHigh,
        })
        if (previewGenerationRef.current === previewGen) {
          setPreview(result)
          setPreviewMessage(trimmed)
        }
        return true
      } catch (err) {
        if (previewGenerationRef.current === previewGen) {
          setPreviewError(
            toErrorMessage(err, "Không thể chạy thử nghiệm phân loại Tier-1.")
          )
        }
        return false
      } finally {
        if (previewGenerationRef.current === previewGen) {
          setPreviewLoading(false)
        }
      }
    },
    [draft, previewLoading, state, tier1Error]
  )

  const reload = useCallback(() => {
    fetchControllerRef.current?.abort()
    const controller = new AbortController()
    fetchControllerRef.current = controller
    if (state !== null) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)
    void runWorkspaceFetch(controller, !isDirty)
  }, [isDirty, runWorkspaceFetch, state])

  const retryLoad = useCallback(() => {
    fetchControllerRef.current?.abort()
    const controller = new AbortController()
    fetchControllerRef.current = controller
    setLoading(true)
    setError(null)
    void runWorkspaceFetch(controller, true)
  }, [runWorkspaceFetch])

  return {
    state,
    auditLogs,
    loading,
    refreshing,
    error,
    auditError,
    draft,
    parsedDraft,
    isDirty,
    numericError,
    tier1Error,
    validationError,
    deviationWarnings,
    activePresetId,
    confirmed,
    submittingAction,
    notice,
    preview,
    previewMessage,
    previewLoading,
    previewError,
    invalidatePreview,
    setConfirmed,
    updateField,
    setReason,
    applyPreset,
    resetDraftToActive,
    applyChanges,
    resetToDefault,
    rollbackToVersion,
    runPreview,
    reload,
    retryLoad,
    refreshAuditLogs: refreshAuditLogsOnly,
  }
}

export type AiThresholdsController = ReturnType<typeof useAiThresholds>
