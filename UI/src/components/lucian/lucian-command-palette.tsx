// Lucian UX/UI Prompt #046 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#046
"use client"

import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import "./lucian-046.css"

export interface LucianCommandItem {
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

interface LucianCommandPaletteProps {
  commands: LucianCommandItem[]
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
      <mark>{label.slice(idx, idx + query.length)}</mark>
      {label.slice(idx + query.length)}
    </>
  )
}

export function LucianCommandPalette({
  commands,
  triggerLabel = "Tìm nhanh lệnh…",
  placeholder = "Tìm trang quản trị, kiểm duyệt hoặc thao tác…",
  className = "",
}: LucianCommandPaletteProps) {
  const router = useRouter()
  const rawId = useId()
  const uid = `u046-${rawId.replace(/:/g, "")}`
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [activeIdx, setActiveIdx] = useState(0)
  const [doneMsg, setDoneMsg] = useState("")
  const [shortcutHint, setShortcutHint] = useState("Ctrl K")

  const inputRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const hlRef = useRef<HTMLSpanElement>(null)
  const itemRefs = useRef<Array<HTMLLIElement | null>>([])
  const closeTimerRef = useRef<number>(0)

  useEffect(() => {
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform || "")
    setShortcutHint(isMac ? "⌘K" : "Ctrl K")
  }, [])

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault()
        setOpen((prev) => !prev)
      }
    }
    document.addEventListener("keydown", onGlobalKeyDown)
    return () => {
      document.removeEventListener("keydown", onGlobalKeyDown)
      window.clearTimeout(closeTimerRef.current)
    }
  }, [])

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
    const map: Array<{ group: string; items: Array<{ cmd: LucianCommandItem; flatIndex: number }> }> = []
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

  useEffect(() => {
    setActiveIdx(0)
  }, [query, open])

  useEffect(() => {
    if (!open) return
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [open])

  useEffect(() => {
    if (!open) return
    const hl = hlRef.current
    const el = itemRefs.current[activeIdx]
    const body = bodyRef.current
    if (!hl) return
    if (!el || filtered.length === 0) {
      hl.style.opacity = "0"
      return
    }
    hl.style.opacity = "1"
    const top = el.offsetTop + 6
    hl.style.setProperty("--y", `${top}px`)
    if (body) {
      if (top + el.offsetHeight > body.scrollTop + body.clientHeight) {
        body.scrollTo({
          top: top + el.offsetHeight - body.clientHeight + 6,
          behavior: "smooth",
        })
      } else if (top < body.scrollTop + 30) {
        body.scrollTo({
          top: activeIdx === 0 ? 0 : top - 30,
          behavior: "smooth",
        })
      }
    }
  }, [activeIdx, filtered.length, open, query])

  const executeCommand = (cmd: LucianCommandItem) => {
    setDoneMsg(`Đang mở “${cmd.label}”`)
    window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false)
      setQuery("")
      setDoneMsg("")
      if (cmd.onSelect) {
        cmd.onSelect()
      } else if (cmd.href) {
        router.push(cmd.href)
      }
    }, 180)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`ux u046-trigger ${className}`.trim()}
        aria-label="Mở bảng lệnh nhanh (Ctrl+K)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
        <span className="hidden sm:inline">{triggerLabel}</span>
        <kbd className="u046-kbd">{shortcutHint}</kbd>
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              className="ux u046-backdrop"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) {
                  setOpen(false)
                  setQuery("")
                }
              }}
            >
              <div
                className="u046"
                role="dialog"
                aria-modal="true"
                aria-label="Bảng lệnh điều hướng nhanh"
              >
                <div className="u046-pal">
                  <label className="u046-field">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="11" cy="11" r="6.5" />
                      <path d="M16 16l4.5 4.5" />
                    </svg>
                    <input
                      ref={inputRef}
                      className="u046-in"
                      type="text"
                      role="combobox"
                      aria-expanded="true"
                      aria-autocomplete="list"
                      aria-controls={`${uid}-list`}
                      aria-activedescendant={
                        filtered[activeIdx] ? `${uid}-${activeIdx}` : undefined
                      }
                      autoComplete="off"
                      spellCheck={false}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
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
                              (i) => (i - 1 + filtered.length) % filtered.length
                            )
                          }
                        } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                          e.preventDefault()
                          const chosen = filtered[activeIdx]
                          if (chosen) executeCommand(chosen)
                        } else if (e.key === "Escape") {
                          e.preventDefault()
                          setOpen(false)
                          setQuery("")
                        }
                      }}
                      placeholder={placeholder}
                      aria-label="Tìm kiếm lệnh"
                    />
                    <kbd className="u046-kbd">esc</kbd>
                  </label>

                  <div ref={bodyRef} className="u046-body">
                    <span ref={hlRef} className="u046-hl" aria-hidden="true" />
                    <ul
                      id={`${uid}-list`}
                      className="u046-list"
                      role="listbox"
                      aria-label="Danh sách lệnh"
                    >
                      {filtered.length === 0 ? (
                        <li className="u046-empty" role="presentation">
                          <b>Không tìm thấy kết quả cho “{query.trim()}”</b>
                          Thử nhập từ khóa khác
                        </li>
                      ) : (
                        grouped.map((section) => (
                          <Fragment key={section.group}>
                            <li className="u046-g" role="presentation">
                              {section.group}
                            </li>
                            {section.items.map(({ cmd, flatIndex }) => (
                              <li
                                key={cmd.id}
                                ref={(node) => {
                                  itemRefs.current[flatIndex] = node
                                }}
                                id={`${uid}-${flatIndex}`}
                                role="option"
                                aria-selected={flatIndex === activeIdx}
                                className="u046-op"
                                style={{ "--i": flatIndex } as React.CSSProperties}
                                onPointerMove={() => {
                                  if (activeIdx !== flatIndex) setActiveIdx(flatIndex)
                                }}
                                onClick={() => executeCommand(cmd)}
                              >
                                <span
                                  className={`u046-ic${cmd.gradient ? "" : " plain"}`}
                                  style={
                                    cmd.gradient
                                      ? ({ "--c": cmd.gradient } as React.CSSProperties)
                                      : undefined
                                  }
                                  aria-hidden="true"
                                >
                                  {cmd.badge ?? cmd.label.charAt(0).toUpperCase()}
                                </span>
                                <span>{highlightMatch(cmd.label, query.trim())}</span>
                                {cmd.shortcut ? (
                                  <kbd className="u046-kbd">{cmd.shortcut}</kbd>
                                ) : null}
                              </li>
                            ))}
                          </Fragment>
                        ))
                      )}
                    </ul>
                  </div>

                  <div className="u046-foot" aria-hidden="true">
                    <span>
                      <kbd className="u046-kbd">↑↓</kbd>Di chuyển
                    </span>
                    <span>
                      <kbd className="u046-kbd">↵</kbd>Mở
                    </span>
                    <span className={`u046-done${doneMsg ? " show" : ""}`}>
                      {doneMsg}
                    </span>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  )
}
