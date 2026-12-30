// Lucian UX/UI Prompt #070 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#070

export type LucianToastKind = "ok" | "err" | "info" | "wait"

export interface LucianToastAction {
  label: string
  onClick: () => void
}

export interface LucianToastItem {
  id: number
  kind: LucianToastKind
  title: string
  description?: string
  action?: LucianToastAction
  durationMs: number
  leaving?: boolean
  leaveDir?: 1 | -1
}

type Listener = (items: LucianToastItem[]) => void

const DEFAULT_DURATION_MS = 4500
let seq = 0
let items: LucianToastItem[] = []
const listeners = new Set<Listener>()

function emit() {
  const snapshot = items.slice()
  listeners.forEach((fn) => fn(snapshot))
}

function push(
  kind: LucianToastKind,
  title: string,
  description?: string,
  action?: LucianToastAction,
  durationMs = DEFAULT_DURATION_MS
): number {
  const id = ++seq
  items = [
    {
      id,
      kind,
      title,
      description,
      action,
      durationMs: kind === "wait" ? Number.POSITIVE_INFINITY : durationMs,
    },
    ...items,
  ]
  emit()
  return id
}

function dismiss(id: number, dir?: 1 | -1) {
  const target = items.find((item) => item.id === id)
  if (!target || target.leaving) return
  items = items.map((item) =>
    item.id === id ? { ...item, leaving: true, leaveDir: dir } : item
  )
  emit()
  window.setTimeout(() => {
    items = items.filter((item) => item.id !== id)
    emit()
  }, 420)
}

function update(
  id: number,
  patch: Partial<Omit<LucianToastItem, "id">>
) {
  let changed = false
  items = items.map((item) => {
    if (item.id !== id) return item
    changed = true
    return { ...item, ...patch }
  })
  if (changed) emit()
}

export const lucianToast = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener)
    listener(items.slice())
    return () => {
      listeners.delete(listener)
    }
  },
  getSnapshot(): LucianToastItem[] {
    return items
  },
  success(title: string, description?: string, action?: LucianToastAction) {
    return push("ok", title, description, action)
  },
  error(title: string, description?: string, action?: LucianToastAction) {
    return push("err", title, description, action, 5500)
  },
  info(title: string, description?: string, action?: LucianToastAction) {
    return push("info", title, description, action)
  },
  loading(title: string, description?: string) {
    const id = push("wait", title, description, undefined, Number.POSITIVE_INFINITY)
    return {
      id,
      resolve(doneTitle: string, doneDescription?: string) {
        update(id, {
          kind: "ok",
          title: doneTitle,
          description: doneDescription,
          durationMs: DEFAULT_DURATION_MS,
        })
      },
      reject(errTitle: string, errDescription?: string, action?: LucianToastAction) {
        update(id, {
          kind: "err",
          title: errTitle,
          description: errDescription,
          action,
          durationMs: 5500,
        })
      },
      dismiss() {
        dismiss(id)
      },
    }
  },
  dismiss,
}
