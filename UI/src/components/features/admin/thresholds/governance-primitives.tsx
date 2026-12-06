import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export const controlClass =
  "mt-2 min-h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
export function Panel({
  id,
  title,
  description,
  children,
  action,
}: {
  id: string
  title: string
  description: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="min-w-0 scroll-mt-6 rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-4 sm:p-5">
        <div>
          <h2
            id={`${id}-heading`}
            className="font-heading text-base font-semibold"
          >
            {title}
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {description}
          </p>
        </div>
        {action}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}
export function Status({
  children,
  success = false,
}: {
  children: ReactNode
  success?: boolean
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2 py-1 text-xs font-medium",
        success &&
          "border-emerald-700/20 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
      )}
    >
      {children}
    </span>
  )
}
export function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-sm font-semibold break-words tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
