// Lucian UX/UI Prompt #046 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#046
"use client"

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import {
  ArrowDown,
  ArrowUp,
  KeyReturn,
  MagnifyingGlass,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

export interface CommandPaletteItem {
  id: string
  group: string
  label: string
  href?: string
  keywords?: string[]
  badge?: string
  gradient?: string
  shortcut?: string
  onSelect?: () => void
}

export interface CommandPaletteProps {
  commands: CommandPaletteItem[]
  triggerLabel?: string
  placeholder?: string
  className?: string
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
}

function highlightMatch(label: string, query: string) {
  if (!query) return label
  const idx = label.toLowerCase().indexOf(query.toLowerCase())
  if (idx < 0) return label
  return (
    <>
      {label.slice(0, idx)}
      <mark className="rounded bg-emerald-500/20 px-0.5 text-emerald-900 dark:bg-emerald-500/25 dark:text-emerald-200">
        {label.slice(idx, idx + query.length)}
      </mark>
      {label.slice(idx + query.length)}
    </>
  )
}

const emptySubscribe = () => () => {}

function getShortcutHint() {
  if (typeof navigator === "undefined") return "Ctrl K"
  return /Mac|iPhone|iPad/.test(navigator.platform || "") ? "⌘K" : "Ctrl K"
}

export function CommandPalette({
  commands,
  triggerLabel = "Tìm nhanh lệnh…",
  placeholder = "Tìm trang quản trị, kiểm duyệt hoặc thao tác…",
  className = "",
}: CommandPaletteProps) {
  const router = useRouter()
  const rawId = useId()
  const uid = `cmd-${rawId.replace(/:/g, "")}`
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [activeIdx, setActiveIdx] = useState(0)
  const [pendingCmd, setPendingCmd] = useState<CommandPaletteItem | null>(null)

  const shortcutHint = useSyncExternalStore(
    emptySubscribe,
    getShortcutHint,
    () => "Ctrl K"
  )

  const inputRef = useRef<HTMLInputElement>(null)
  const itemRefs = useRef<Array<HTMLLIElement | null>>([])

  const closePalette = useCallback(() => {
    setOpen(false)
    setQuery("")
    setActiveIdx(0)
    setPendingCmd(null)
  }, [])

  const togglePalette = useCallback(() => {
    setOpen((prev) => {
      const next = !prev
      if (!next) {
        setQuery("")
        setPendingCmd(null)
      }
      setActiveIdx(0)
      return next
    })
  }, [])

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault()
        togglePalette()
      }
    }
    document.addEventListener("keydown", onGlobalKeyDown)
    return () => {
      document.removeEventListener("keydown", onGlobalKeyDown)
    }
  }, [togglePalette])

  useEffect(() => {
    if (!pendingCmd) return
    const timer = window.setTimeout(() => {
      setOpen(false)
      setQuery("")
      setActiveIdx(0)
      setPendingCmd(null)
      if (pendingCmd.onSelect) {
        pendingCmd.onSelect()
      } else if (pendingCmd.href) {
        router.push(pendingCmd.href)
      }
    }, 160)
    return () => window.clearTimeout(timer)
  }, [pendingCmd, router])

  const filtered = useMemo(() => {
    const q = normalizeText(query.trim())
    if (!q) return commands
    return commands.filter((cmd) => {
      const hay = normalizeText(
        [cmd.label, cmd.group, ...(cmd.keywords ?? [])].join(" ")
      )
      return hay.includes(q)
    })
  }, [commands, query])

  const grouped = useMemo(() => {
    const map: Array<{
      group: string
      items: Array<{ cmd: CommandPaletteItem; flatIndex: number }>
    }> = []
    let idx = 0
    filtered.forEach((cmd) => {
      let bucket = map.find((g) => g.group === cmd.group)
      if (!bucket) {
        bucket = { group: cmd.group, items: [] }
        map.push(bucket)
      }
      bucket.items.push({ cmd, flatIndex: idx++ })
    })
    return map
  }, [filtered])

  const safeActiveIdx =
    filtered.length > 0 ? Math.min(activeIdx, filtered.length - 1) : 0

  useEffect(() => {
    if (!open) return
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [open])

  useEffect(() => {
    if (!open) return
    const el = itemRefs.current[safeActiveIdx]
    el?.scrollIntoView({ block: "nearest" })
  }, [safeActiveIdx, open, query])

  const doneMsg = pendingCmd ? `Đang mở “${pendingCmd.label}”` : ""

  const executeCommand = useCallback((cmd: CommandPaletteItem) => {
    setPendingCmd(cmd)
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <button
        type="button"
        onClick={() => {
          setActiveIdx(0)
          setOpen(true)
        }}
        className={cn(
          "inline-flex min-h-10 items-center gap-2.5 rounded-full border border-black/10 bg-white/90 px-3.5 py-2 text-xs font-medium text-slate-600 shadow-xs transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/5 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:border-white/12 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-emerald-400/40 dark:hover:text-slate-100",
          className
        )}
        aria-label="Mở bảng lệnh nhanh (Ctrl+K)"
      >
        <MagnifyingGlass
          size={15}
          weight="bold"
          aria-hidden="true"
          className="text-slate-400 dark:text-slate-500"
        />
        <span className="hidden sm:inline">{triggerLabel}</span>
        <kbd className="rounded-md border border-black/10 bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-medium text-slate-600 dark:border-white/12 dark:bg-slate-800 dark:text-slate-300">
          {shortcutHint}
        </kbd>
      </button>

      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="fixed inset-0 z-[90] flex items-start justify-center bg-slate-950/50 px-4 pt-[12vh] backdrop-blur-[2px]"
                  onMouseDown={(e) => {
                    if (e.target === e.currentTarget) {
                      closePalette()
                    }
                  }}
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: -8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className={cn(
                      "w-full max-w-xl overflow-hidden rounded-xl border border-black/10 bg-white dark:border-white/12 dark:bg-slate-900",
                      "shadow-[0_16px_48px_rgb(15,23,42,0.16),0_2px_6px_rgb(15,23,42,0.06)] dark:shadow-[0_24px_64px_rgb(0,0,0,0.55),inset_0_1px_0_rgb(255,255,255,0.08)]"
                    )}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Bảng lệnh điều hướng nhanh"
                  >
                    <label className="flex items-center gap-3 border-b border-black/8 px-4 py-3.5 dark:border-white/10">
                      <MagnifyingGlass
                        size={18}
                        weight="bold"
                        aria-hidden="true"
                        className="shrink-0 text-emerald-600 dark:text-emerald-400"
                      />
                      <input
                        ref={inputRef}
                        className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
                        type="text"
                        role="combobox"
                        aria-expanded="true"
                        aria-autocomplete="list"
                        aria-controls={`${uid}-list`}
                        aria-activedescendant={
                          filtered[safeActiveIdx]
                            ? `${uid}-${safeActiveIdx}`
                            : undefined
                        }
                        autoComplete="off"
                        spellCheck={false}
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value)
                          setActiveIdx(0)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowDown") {
                            e.preventDefault()
                            if (filtered.length) {
                              setActiveIdx((i) => (i + 1) % filtered.length)
                            }
                          } else if (e.key === "ArrowUp") {
                            e.preventDefault()
                            if (filtered.length) {
                              setActiveIdx(
                                (i) =>
                                  (i - 1 + filtered.length) % filtered.length
                              )
                            }
                          } else if (
                            e.key === "Enter" &&
                            !e.nativeEvent.isComposing
                          ) {
                            e.preventDefault()
                            const chosen = filtered[safeActiveIdx]
                            if (chosen) executeCommand(chosen)
                          } else if (e.key === "Escape") {
                            e.preventDefault()
                            closePalette()
                          }
                        }}
                        placeholder={placeholder}
                        aria-label="Tìm kiếm lệnh"
                      />
                      <kbd className="shrink-0 rounded-md border border-black/10 bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-medium text-slate-500 dark:border-white/12 dark:bg-slate-800 dark:text-slate-400">
                        esc
                      </kbd>
                    </label>

                    <div className="max-h-80 overflow-y-auto p-2">
                      <ul
                        id={`${uid}-list`}
                        role="listbox"
                        aria-label="Danh sách lệnh"
                        className="space-y-1"
                      >
                        {filtered.length === 0 ? (
                          <li
                            className="flex flex-col items-center gap-1 px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                            role="presentation"
                          >
                            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                              Không tìm thấy kết quả cho “{query.trim()}”
                            </span>
                            <span>Thử nhập từ khóa khác</span>
                          </li>
                        ) : (
                          grouped.map((section) => (
                            <Fragment key={section.group}>
                              <li
                                className="px-2.5 pt-2.5 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400"
                                role="presentation"
                              >
                                {section.group}
                              </li>
                              {section.items.map(({ cmd, flatIndex }) => {
                                const isActive = flatIndex === safeActiveIdx
                                return (
                                  <li
                                    key={cmd.id}
                                    ref={(node) => {
                                      itemRefs.current[flatIndex] = node
                                    }}
                                    id={`${uid}-${flatIndex}`}
                                    role="option"
                                    aria-selected={isActive}
                                    onPointerMove={() => {
                                      if (safeActiveIdx !== flatIndex) {
                                        setActiveIdx(flatIndex)
                                      }
                                    }}
                                    onClick={() => executeCommand(cmd)}
                                    className={cn(
                                      "relative flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm transition-colors",
                                      isActive
                                        ? "text-emerald-950 dark:text-emerald-100"
                                        : "text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"
                                    )}
                                  >
                                    {isActive ? (
                                      <motion.span
                                        layoutId={`${uid}-active`}
                                        transition={{
                                          type: "spring",
                                          stiffness: 420,
                                          damping: 32,
                                        }}
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0 rounded-lg bg-emerald-500/12 ring-1 ring-emerald-500/25 dark:bg-emerald-500/18 dark:ring-emerald-400/25"
                                      />
                                    ) : null}

                                    <span
                                      className={cn(
                                        "relative z-10 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold",
                                        cmd.gradient
                                          ? "text-white"
                                          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                      )}
                                      style={
                                        cmd.gradient
                                          ? { background: cmd.gradient }
                                          : undefined
                                      }
                                      aria-hidden="true"
                                    >
                                      {cmd.badge ??
                                        cmd.label.charAt(0).toUpperCase()}
                                    </span>

                                    <span className="relative z-10 min-w-0 flex-1 truncate font-medium">
                                      {highlightMatch(cmd.label, query.trim())}
                                    </span>

                                    {cmd.shortcut ? (
                                      <kbd className="relative z-10 shrink-0 rounded-md border border-black/10 bg-white/80 px-1.5 py-0.5 font-mono text-xs text-slate-600 dark:border-white/12 dark:bg-slate-800 dark:text-slate-300">
                                        {cmd.shortcut}
                                      </kbd>
                                    ) : null}
                                  </li>
                                )
                              })}
                            </Fragment>
                          ))
                        )}
                      </ul>
                    </div>

                    <div
                      className="flex items-center justify-between gap-3 border-t border-black/8 bg-slate-50/80 px-4 py-2.5 text-xs text-slate-500 dark:border-white/10 dark:bg-slate-950/60 dark:text-slate-400"
                      aria-hidden="true"
                    >
                      <div className="flex items-center gap-4">
                        <span className="inline-flex items-center gap-1.5">
                          <kbd className="inline-flex items-center gap-0.5 rounded-md border border-black/10 bg-white px-1.5 py-0.5 text-slate-600 dark:border-white/12 dark:bg-slate-800 dark:text-slate-300">
                            <ArrowUp size={11} weight="bold" />
                            <ArrowDown size={11} weight="bold" />
                          </kbd>
                          <span>Di chuyển</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <kbd className="inline-flex items-center rounded-md border border-black/10 bg-white px-1.5 py-0.5 text-slate-600 dark:border-white/12 dark:bg-slate-800 dark:text-slate-300">
                            <KeyReturn size={12} weight="bold" />
                          </kbd>
                          <span>Mở</span>
                        </span>
                      </div>

                      <span
                        className={cn(
                          "truncate font-medium text-emerald-700 transition-opacity dark:text-emerald-300",
                          doneMsg ? "opacity-100" : "opacity-0"
                        )}
                      >
                        {doneMsg}
                      </span>
                    </div>
                  </motion.div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
    </MotionConfig>
  )
}
