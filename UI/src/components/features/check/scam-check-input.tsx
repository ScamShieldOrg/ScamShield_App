"use client"

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  ArrowCounterClockwise,
  ArrowUp,
  Bank,
  CaretDown,
  ChatText,
  CircleNotch,
  ClipboardText,
  Info,
  Link as LinkIcon,
  Phone,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import type { CheckType } from "@/features/check/types/check.types"
import { formatReportPhoneInput } from "@/features/report/utils/report-phone"
import {
  CHECK_TAB_META,
  countMessageEntities,
  getInlineFormatError,
  inferCheckTypeFromContent,
  sanitizeCheckInput,
  type QuickScenario,
} from "./scam-input-helpers"
import { ScamQuotaBadge, type QuotaSnapshot } from "./scam-quota-strip"
import {
  SCAM_CHECK_THEMES,
  type ScamCheckThemeConfig,
} from "./scam-check-theme"
import {
  ScamCheckModePopover,
  ScamCheckStarterPills,
} from "./scam-check-input-extras"

export interface ScamCheckInputProps {
  mode?: "guest" | "user"
  /** Effective check type (auto-detected by default, or manually pinned). */
  activeTab: CheckType
  onTabChange: (type: CheckType) => void
  /** Per-tab drafts preserved by parent hook. */
  drafts: Record<CheckType, string>
  onDraftChange: (type: CheckType, value: string) => void
  onAnalyze: (content: string, type: CheckType) => void
  isLoading?: boolean
  /** Blocks submitting and explains why when the daily quota is used up. */
  quotaExhausted?: boolean
  /** Increment to smoothly scroll to and focus the composer input. */
  focusSignal?: number
  /** Compact inline quota indicator inside the composer footer. */
  quota?: QuotaSnapshot | null
  quotaLoading?: boolean
  quotaError?: string | null
  onRefreshQuota?: () => void
  /** Shows compact 1-click starter pills beneath the composer when idle. */
  showStarterChips?: boolean
  /** Compact sticky-dock appearance when anchored beneath an active result. */
  compact?: boolean
  /** Active Anti-Scam theme tokens for bezel, CTA, and starter pills. */
  theme?: ScamCheckThemeConfig
}

const TAB_ICONS: Record<CheckType, typeof ChatText> = {
  TEXT: ChatText,
  URL: LinkIcon,
  PHONE: Phone,
  BANK_ACCOUNT: Bank,
}

const UNDO_TIMEOUT_MS = 7000

export function ScamCheckInput({
  mode = "guest",
  activeTab,
  onTabChange,
  drafts,
  onDraftChange,
  onAnalyze,
  isLoading = false,
  quotaExhausted = false,
  focusSignal = 0,
  quota = null,
  quotaLoading = false,
  quotaError = null,
  onRefreshQuota,
  showStarterChips = true,
  compact = false,
  theme = SCAM_CHECK_THEMES["shield-emerald"],
}: ScamCheckInputProps) {
  const fieldId = useId()
  const errorId = useId()
  const noteId = useId()
  const menuId = useId()

  const formRef = useRef<HTMLFormElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const modeButtonRef = useRef<HTMLButtonElement>(null)
  const menuContainerRef = useRef<HTMLDivElement>(null)

  // Auto-detect mode is active by default so users can paste anything freely.
  const [manualModePinned, setManualModePinned] = useState(false)
  const [modeMenuOpen, setModeMenuOpen] = useState(false)
  const [clipboardError, setClipboardError] = useState<string | null>(null)
  const [showInlineValidation, setShowInlineValidation] = useState(false)
  const [undoSnapshot, setUndoSnapshot] = useState<{
    tab: CheckType
    value: string
  } | null>(null)

  const content = drafts[activeTab] ?? ""
  const deferredContent = useDeferredValue(content)
  const trimmedContent = content.trim()
  const tabMeta = CHECK_TAB_META[activeTab]
  const ActiveIcon = TAB_ICONS[activeTab]
  const lastHeightRef = useRef<number>(0)

  // Auto-resize textarea cleanly inside rAF to avoid forced synchronous layout per keystroke
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      const minHeight = compact ? 42 : 72
      const maxHeight = compact ? 140 : 220
      el.style.height = "auto"
      const nextHeight = Math.min(maxHeight, Math.max(minHeight, el.scrollHeight))
      if (nextHeight !== lastHeightRef.current) {
        lastHeightRef.current = nextHeight
      }
      el.style.height = `${nextHeight}px`
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [content, activeTab, compact])

  // Auto-expire Undo bar
  useEffect(() => {
    if (!undoSnapshot) return
    const timer = window.setTimeout(() => setUndoSnapshot(null), UNDO_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [undoSnapshot])

  // Close mode selector on outside click or Escape
  useEffect(() => {
    if (!modeMenuOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setModeMenuOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setModeMenuOpen(false)
        modeButtonRef.current?.focus()
      }
    }
    document.addEventListener("mousedown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [modeMenuOpen])

  // Scroll & focus when parent triggers "Kiểm tra nội dung khác"
  useEffect(() => {
    if (focusSignal <= 0) return
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    textareaRef.current?.focus()
  }, [focusSignal])

  const entities = useMemo(
    () => (activeTab === "TEXT" ? countMessageEntities(deferredContent) : null),
    [activeTab, deferredContent]
  )

  const inlineFormatError = useMemo(
    () => getInlineFormatError(content, activeTab),
    [activeTab, content]
  )

  const visibleInlineError = showInlineValidation ? inlineFormatError : null
  const canSubmit =
    Boolean(trimmedContent) &&
    !isLoading &&
    !quotaExhausted &&
    !(showInlineValidation && inlineFormatError)

  const applyInputChange = (
    rawValue: string,
    caret?: number,
    isComposing = false
  ) => {
    const nextValue = isComposing ? rawValue : sanitizeCheckInput(rawValue)
    setClipboardError(null)
    if (nextValue.length > 0 && undoSnapshot) {
      setUndoSnapshot(null)
    }

    let targetTab = activeTab
    if (!manualModePinned) {
      targetTab = nextValue.trim() ? inferCheckTypeFromContent(nextValue) : "TEXT"
    }

    const draft =
      targetTab === "PHONE" && !isComposing
        ? formatReportPhoneInput(nextValue)
        : nextValue
    if (!isComposing && draft !== nextValue && caret != null) {
      const digitsAfterCaret = nextValue.slice(caret).replace(/\D/g, "").length
      let nextCaret = draft.length
      for (let remaining = digitsAfterCaret; remaining > 0 && nextCaret > 0;) {
        nextCaret--
        if (/\d/.test(draft[nextCaret])) remaining--
      }
      window.requestAnimationFrame(() => {
        const field = textareaRef.current
        if (field && document.activeElement === field && field.value === draft) {
          field.setSelectionRange(nextCaret, nextCaret)
        }
      })
    }

    if (targetTab !== activeTab) {
      onDraftChange(targetTab, draft)
      onDraftChange(activeTab, "")
      onTabChange(targetTab)
    } else {
      onDraftChange(activeTab, draft)
    }

    if (showInlineValidation && !getInlineFormatError(nextValue, targetTab)) {
      setShowInlineValidation(false)
    }
  }

  const handleSelectMode = (nextMode: CheckType | "AUTO") => {
    setModeMenuOpen(false)
    setClipboardError(null)
    setShowInlineValidation(false)

    if (nextMode === "AUTO") {
      setManualModePinned(false)
      const inferred = trimmedContent
        ? inferCheckTypeFromContent(trimmedContent)
        : "TEXT"
      if (inferred !== activeTab) {
        onDraftChange(inferred, content)
        onDraftChange(activeTab, "")
        onTabChange(inferred)
      }
      textareaRef.current?.focus()
      return
    }

    setManualModePinned(true)
    if (nextMode !== activeTab) {
      // Carry current text along seamlessly if user switches mode manually
      if (content && !(drafts[nextMode] ?? "").trim()) {
        onDraftChange(nextMode, content)
        onDraftChange(activeTab, "")
      }
      onTabChange(nextMode)
    }
    textareaRef.current?.focus()
  }

  const handlePaste = async () => {
    setClipboardError(null)
    try {
      const text = await navigator.clipboard.readText()
      if (text) {
        applyInputChange(text)
        textareaRef.current?.focus()
      }
    } catch {
      setClipboardError(
        "Trình duyệt chưa cấp quyền đọc bộ nhớ tạm. Hãy bấm vào ô nhập và dán bằng Ctrl+V."
      )
    }
  }

  const handleClear = () => {
    if (!content) return
    setUndoSnapshot({ tab: activeTab, value: content })
    onDraftChange(activeTab, "")
    if (!manualModePinned && activeTab !== "TEXT") {
      onTabChange("TEXT")
    }
    setClipboardError(null)
    setShowInlineValidation(false)
    textareaRef.current?.focus()
  }

  const handleUndoClear = () => {
    if (!undoSnapshot) return
    onDraftChange(undoSnapshot.tab, undoSnapshot.value)
    if (undoSnapshot.tab !== activeTab) {
      onTabChange(undoSnapshot.tab)
    }
    setUndoSnapshot(null)
    window.requestAnimationFrame(() => textareaRef.current?.focus())
  }

  const handleSelectScenario = (scenario: QuickScenario) => {
    setManualModePinned(false)
    setClipboardError(null)
    setShowInlineValidation(false)
    setUndoSnapshot(null)
    if (scenario.type !== activeTab) {
      onDraftChange(activeTab, "")
      onTabChange(scenario.type)
    }
    onDraftChange(scenario.type, scenario.sample)
    window.requestAnimationFrame(() => textareaRef.current?.focus())
  }

  const triggerSubmit = () => {
    if (!trimmedContent || isLoading || quotaExhausted) return
    if (inlineFormatError) {
      setShowInlineValidation(true)
      return
    }
    onAnalyze(trimmedContent, activeTab)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    triggerSubmit()
  }

  const handleFieldKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl+Z on an empty box restores recently cleared text
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === "z" &&
      !content &&
      undoSnapshot
    ) {
      e.preventDefault()
      handleUndoClear()
      return
    }

    // Enter submits immediately for single-value modes (URL / PHONE / BANK_ACCOUNT)
    if (
      !tabMeta.isMultiline &&
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.nativeEvent.isComposing
    ) {
      e.preventDefault()
      triggerSubmit()
      return
    }

    // Ctrl+Enter / Cmd+Enter submits from any mode (including multiline TEXT)
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault()
      triggerSubmit()
    }
  }

  const autoDetectedActive = !manualModePinned && Boolean(trimmedContent)
  const isMonoMode = activeTab === "PHONE" || activeTab === "BANK_ACCOUNT"
  const describedBy = [
    visibleInlineError ? errorId : null,
    tabMeta.scopeNote ? noteId : null,
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <div className={cn(compact ? "space-y-2" : "space-y-4")}>
      {/* Two-Layer Tactile Bezel Shell */}
      <div
        className={cn(
          "rounded-2xl border transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
          compact
            ? "border-black/10 bg-background/85 p-1 shadow-[0_12px_36px_rgb(15,23,42,0.14)] backdrop-blur-xl dark:border-white/12 dark:bg-card/85 dark:shadow-[0_16px_44px_rgb(0,0,0,0.58)]"
            : cn("p-1.5", theme.composerBezel),
          theme.composerFocus,
          visibleInlineError &&
            "border-rose-500/45 focus-within:border-rose-500/65 focus-within:shadow-[0_0_0_3px_rgba(244,63,94,0.14)]"
        )}
      >
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          aria-busy={isLoading}
          noValidate
          className={cn(
            "scroll-mt-24 rounded-xl border bg-card text-card-foreground transition-[border-color] duration-180 ease-[cubic-bezier(0.16,1,0.3,1)]",
            "border-black/8 dark:border-white/10 dark:bg-card/95 dark:shadow-[inset_0_1px_0_rgb(255,255,255,0.06)]",
            visibleInlineError && "border-rose-500/50"
          )}
        >
          <fieldset disabled={isLoading} className="min-w-0">
            <legend className="sr-only">Nhập nội dung cần kiểm tra lừa đảo</legend>

            {/* Main Seamless Prompt Area (Claude Web Style) */}
            <div
              className={cn(
                compact
                  ? "px-3.5 pt-3 pb-1.5 sm:px-4"
                  : "px-4 pt-4 pb-2 sm:px-5 sm:pt-5"
              )}
            >
              <label htmlFor={fieldId} className="sr-only">
                {tabMeta.label}
              </label>

              <textarea
                ref={textareaRef}
                id={fieldId}
                rows={compact ? 1 : 2}
                value={activeTab === "PHONE" ? formatReportPhoneInput(content) : content}
                inputMode={manualModePinned ? tabMeta.inputMode : "text"}
                spellCheck={!isMonoMode && activeTab !== "URL"}
                onChange={(e) =>
                  applyInputChange(
                    e.target.value,
                    e.target.selectionStart,
                    Boolean((e.nativeEvent as InputEvent)?.isComposing)
                  )
                }
                onCompositionEnd={(e) =>
                  applyInputChange(
                    e.currentTarget.value,
                    e.currentTarget.selectionStart,
                    false
                  )
                }
                onBlur={() => {
                  if (trimmedContent && inlineFormatError) {
                    setShowInlineValidation(true)
                  }
                }}
                onKeyDown={handleFieldKeyDown}
                aria-invalid={Boolean(visibleInlineError)}
                aria-describedby={describedBy || undefined}
                placeholder={
                  compact
                    ? "Dán tin nhắn, đường link, SĐT hoặc STK khác để kiểm tra tiếp…"
                    : manualModePinned
                      ? tabMeta.placeholder
                      : CHECK_TAB_META.TEXT.placeholder
                }
                className={cn(
                  "w-full resize-none bg-transparent text-sm leading-relaxed text-foreground caret-primary selection:bg-primary/15 placeholder:text-muted-foreground/75 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-[15px]",
                  isMonoMode && trimmedContent && "font-mono tracking-tight"
                )}
              />

            {/* Inline Status / Validation / Undo / Scope Messages */}
            <AnimatePresence initial={false}>
              {visibleInlineError && (
                <motion.p
                  key="inline-error"
                  id={errorId}
                  role="alert"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-2 flex items-start gap-2 text-xs font-medium text-rose-700 dark:text-rose-400"
                >
                  <WarningCircle
                    aria-hidden="true"
                    size={15}
                    weight="fill"
                    className="mt-0.5 shrink-0"
                  />
                  <span>{visibleInlineError}</span>
                </motion.p>
              )}

              {undoSnapshot && !content && (
                <motion.div
                  key="undo-bar"
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-foreground dark:border-white/10"
                >
                  <span>Đã xóa nội dung vừa nhập.</span>
                  <button
                    type="button"
                    onClick={handleUndoClear}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-background px-3 py-1 text-xs font-semibold text-foreground ring-1 ring-border transition-colors duration-120 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:ring-white/15"
                  >
                    <ArrowCounterClockwise
                      aria-hidden="true"
                      size={13}
                      weight="bold"
                    />
                    <span>Hoàn tác</span>
                  </button>
                </motion.div>
              )}

              {clipboardError && (
                <motion.p
                  key="clipboard-error"
                  role="alert"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="mt-2 flex items-start gap-2 text-xs font-medium text-rose-700 dark:text-rose-400"
                >
                  <WarningCircle
                    aria-hidden="true"
                    size={15}
                    weight="fill"
                    className="mt-0.5 shrink-0"
                  />
                  <span>{clipboardError}</span>
                </motion.p>
              )}

              {tabMeta.scopeNote && (
                <motion.p
                  key="scope-note"
                  id={noteId}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="mt-2 flex items-start gap-2 text-xs text-muted-foreground"
                >
                  <Info
                    aria-hidden="true"
                    size={14}
                    weight="bold"
                    className="mt-0.5 shrink-0"
                  />
                  <span>{tabMeta.scopeNote}</span>
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          {/* Sleek Bottom Control Bar (single icon-only row on mobile < sm, full labels on sm+) */}
          <div
            className={cn(
              "flex flex-col gap-2",
              compact
                ? "px-2.5 pt-1 pb-2.5 sm:px-3.5"
                : "px-3 pt-1.5 pb-2.5 sm:px-4 sm:pb-4"
            )}
          >
            {/* Mobile Entity Chips (visible on < sm above the icon row) */}
            {activeTab === "TEXT" &&
              entities &&
              (entities.urls > 0 || entities.phones > 0) && (
                <div
                  role="status"
                  aria-atomic="true"
                  className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums sm:hidden"
                >
                  {entities.urls > 0 && (
                    <span className="rounded-md bg-sky-500/10 px-2 py-0.5 font-medium whitespace-nowrap text-sky-800 dark:bg-sky-500/15 dark:text-sky-300">
                      {entities.urls} liên kết
                    </span>
                  )}
                  {entities.phones > 0 && (
                    <span className="rounded-md bg-amber-500/10 px-2 py-0.5 font-medium whitespace-nowrap text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                      {entities.phones} SĐT
                    </span>
                  )}
                </div>
              )}

            <div className="flex items-center justify-between gap-1.5 sm:flex-wrap sm:gap-2">
              {/* Left Controls: Mode Icon/Pill + Mobile Quota Badge + Desktop Paste/Clear/Entity Pills */}
              <div className="flex min-w-0 items-center gap-1.5 sm:flex-wrap sm:gap-2">
                <div ref={menuContainerRef} className="relative shrink-0">
                  <button
                    ref={modeButtonRef}
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={modeMenuOpen}
                    aria-controls={menuId}
                    aria-label={
                      autoDetectedActive && activeTab !== "TEXT"
                        ? `Tự nhận diện: ${tabMeta.shortLabel}`
                        : tabMeta.shortLabel
                    }
                    title={
                      autoDetectedActive && activeTab !== "TEXT"
                        ? `Tự nhận diện: ${tabMeta.shortLabel}`
                        : tabMeta.shortLabel
                    }
                    onClick={() => setModeMenuOpen((prev) => !prev)}
                    className={cn(
                      "inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border text-xs font-semibold transition-[background-color,border-color,color] duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:w-auto sm:gap-2 sm:px-3",
                      autoDetectedActive && activeTab !== "TEXT"
                        ? theme.modeActiveChip
                        : "border-border bg-muted/50 text-foreground hover:bg-muted dark:border-white/10"
                    )}
                  >
                    <ActiveIcon
                      aria-hidden="true"
                      size={16}
                      weight="fill"
                      className={cn(
                        "shrink-0",
                        autoDetectedActive && activeTab !== "TEXT"
                          ? "text-emerald-600 dark:text-emerald-300"
                          : "text-primary"
                      )}
                    />
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={`${activeTab}-${manualModePinned}`}
                        initial={{ opacity: 0, y: 3 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -3 }}
                        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                        className="hidden whitespace-nowrap sm:inline"
                      >
                        {autoDetectedActive && activeTab !== "TEXT"
                          ? `Tự nhận diện: ${tabMeta.shortLabel}`
                          : tabMeta.shortLabel}
                      </motion.span>
                    </AnimatePresence>
                    <CaretDown
                      aria-hidden="true"
                      size={12}
                      weight="bold"
                      className={cn(
                        "hidden shrink-0 text-muted-foreground transition-transform duration-150 sm:inline",
                        modeMenuOpen && "rotate-180"
                      )}
                    />
                  </button>

                  {/* Spring Mode Selector Popover (opens upward when docked at bottom) */}
                  <ScamCheckModePopover
                    menuId={menuId}
                    open={modeMenuOpen}
                    compact={compact}
                    manualModePinned={manualModePinned}
                    activeTab={activeTab}
                    tabIcons={TAB_ICONS}
                    onSelectMode={handleSelectMode}
                  />
                </div>

                {/* Mobile Inline Quota Badge (right next to Mode Icon, matching Mobile app) */}
                {onRefreshQuota && (
                  <div className="sm:hidden">
                    <ScamQuotaBadge
                      mode={mode}
                      quota={quota}
                      isLoading={quotaLoading}
                      isBusy={isLoading}
                      error={quotaError}
                      onRefresh={onRefreshQuota}
                    />
                  </div>
                )}

                {/* Desktop Paste + Clear */}
                <button
                  type="button"
                  onClick={() => void handlePaste()}
                  className="hidden h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted-foreground transition-[color,background-color] duration-120 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 sm:inline-flex"
                >
                  <ClipboardText aria-hidden="true" size={15} weight="bold" />
                  <span>Dán</span>
                  <kbd className="ml-0.5 rounded border border-border/90 bg-muted/80 px-1.5 py-0.5 font-mono text-xs leading-none text-muted-foreground shadow-[0_1px_0_rgba(15,23,42,0.12)] dark:border-white/15 dark:bg-white/[0.06] dark:shadow-[0_1px_0_rgba(0,0,0,0.45)]">
                    Ctrl V
                  </kbd>
                </button>

                <AnimatePresence initial={false}>
                  {content.length > 0 && (
                    <motion.button
                      key="clear-btn-desktop"
                      type="button"
                      initial={{ opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.94 }}
                      transition={{ duration: 0.12 }}
                      onClick={handleClear}
                      className="hidden h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-[color,background-color] duration-120 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:inline-flex"
                    >
                      <Trash aria-hidden="true" size={15} weight="bold" />
                      <span>Xóa</span>
                    </motion.button>
                  )}
                </AnimatePresence>

                {/* Desktop Live Detected Entity Chips */}
                {activeTab === "TEXT" &&
                  entities &&
                  (entities.urls > 0 || entities.phones > 0) && (
                    <div
                      role="status"
                      aria-atomic="true"
                      className="hidden items-center gap-1.5 text-xs tabular-nums sm:flex"
                    >
                      {entities.urls > 0 && (
                        <span className="rounded-md bg-sky-500/10 px-2 py-0.5 font-medium whitespace-nowrap text-sky-800 dark:bg-sky-500/15 dark:text-sky-300">
                          {entities.urls} liên kết
                        </span>
                      )}
                      {entities.phones > 0 && (
                        <span className="rounded-md bg-amber-500/10 px-2 py-0.5 font-medium whitespace-nowrap text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                          {entities.phones} SĐT
                        </span>
                      )}
                    </div>
                  )}
              </div>

              {/* Right Controls: Mobile Icon-only [Clear] [Paste] [↑] | Desktop [Quota] [Keycap] [Submit Pill] */}
              <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
                {content.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClear}
                    aria-label="Xóa nội dung"
                    title="Xóa nội dung"
                    className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-120 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:hidden"
                  >
                    <Trash aria-hidden="true" size={17} weight="bold" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handlePaste()}
                  aria-label="Dán nội dung"
                  title="Dán nhanh"
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-120 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 sm:hidden"
                >
                  <ClipboardText aria-hidden="true" size={18} weight="bold" />
                </button>

                {onRefreshQuota && (
                  <div className="hidden sm:block">
                    <ScamQuotaBadge
                      mode={mode}
                      quota={quota}
                      isLoading={quotaLoading}
                      isBusy={isLoading}
                      error={quotaError}
                      onRefresh={onRefreshQuota}
                    />
                  </div>
                )}

                {!compact && (
                  <span
                    aria-hidden="true"
                    className="hidden items-center gap-1 text-xs text-muted-foreground md:inline-flex"
                  >
                    {tabMeta.isMultiline ? (
                      <>
                        <kbd className="rounded border border-border/90 bg-muted/80 px-1.5 py-0.5 font-mono text-xs leading-none text-muted-foreground shadow-[0_1px_0_rgba(15,23,42,0.12)] dark:border-white/15 dark:bg-white/[0.06] dark:shadow-[0_1px_0_rgba(0,0,0,0.45)]">
                          Ctrl
                        </kbd>
                        <span>+</span>
                        <kbd className="rounded border border-border/90 bg-muted/80 px-1.5 py-0.5 font-mono text-xs leading-none text-muted-foreground shadow-[0_1px_0_rgba(15,23,42,0.12)] dark:border-white/15 dark:bg-white/[0.06] dark:shadow-[0_1px_0_rgba(0,0,0,0.45)]">
                          Enter
                        </kbd>
                      </>
                    ) : (
                      <kbd className="rounded border border-border/90 bg-muted/80 px-1.5 py-0.5 font-mono text-xs leading-none text-muted-foreground shadow-[0_1px_0_rgba(15,23,42,0.12)] dark:border-white/15 dark:bg-white/[0.06] dark:shadow-[0_1px_0_rgba(0,0,0,0.45)]">
                        Enter
                      </kbd>
                    )}
                  </span>
                )}

                <motion.button
                  type="submit"
                  disabled={!canSubmit}
                  whileHover={canSubmit ? { scale: 1.02 } : undefined}
                  whileTap={canSubmit ? { scale: 0.96 } : undefined}
                  transition={{ type: "spring", stiffness: 450, damping: 28 }}
                  title={
                    quotaExhausted
                      ? "Bạn đã dùng hết lượt kiểm tra hôm nay"
                      : !trimmedContent
                        ? "Dán hoặc nhập nội dung để kiểm tra"
                        : `${tabMeta.submitLabel} (${tabMeta.isMultiline ? "Ctrl+Enter" : "Enter"})`
                  }
                  aria-label={
                    isLoading
                      ? tabMeta.loadingLabel
                      : quotaExhausted
                        ? "Hết lượt hôm nay"
                        : tabMeta.submitLabel
                  }
                  className={cn(
                    "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-sm font-semibold transition-[background-color,color,opacity,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed sm:w-auto sm:gap-2",
                    compact ? "sm:h-9 sm:px-4" : "sm:h-10 sm:px-5",
                    canSubmit
                      ? theme.ctaButton
                      : "bg-muted text-muted-foreground opacity-70"
                  )}
                >
                  {isLoading ? (
                    <span
                      aria-hidden="true"
                      className="inline-flex motion-safe:animate-spin"
                    >
                      <CircleNotch size={16} weight="bold" />
                    </span>
                  ) : (
                    <ArrowUp aria-hidden="true" size={17} weight="bold" />
                  )}
                  <span className="hidden sm:inline">
                    {isLoading
                      ? tabMeta.loadingLabel
                      : quotaExhausted
                        ? "Hết lượt"
                        : tabMeta.submitLabel}
                  </span>
                </motion.button>
              </div>
            </div>
          </div>
        </fieldset>
      </form>
      </div>

      {/* Compact 1-Click Starter Pills (Classic Pill Layout, Idle Only) */}
      <ScamCheckStarterPills
        visible={showStarterChips && !compact && !trimmedContent && !isLoading}
        tabIcons={TAB_ICONS}
        theme={theme}
        onSelectScenario={handleSelectScenario}
      />
    </div>
  )
}
