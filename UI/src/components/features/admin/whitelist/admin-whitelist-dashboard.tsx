"use client"

import { useEffect, useState, type ReactNode } from "react"
import {
  Buildings,
  CalendarBlank,
  ChatCircleText,
  CheckCircle,
  EnvelopeSimple,
  Globe,
  Hash,
  HourglassMedium,
  MagnifyingGlass,
  Phone,
  ShieldCheck,
  User,
  X,
} from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import {
  adminPartnerRegistrations,
  type PartnerRegistrationCounts,
  type PartnerRegistrationItem,
  type PartnerRegistrationPage,
  type PartnerReviewStatus,
} from "@/features/admin/services/admin-partner-registrations"
import { cn } from "@/lib/utils"
import { WhitelistReviewDialog } from "./whitelist-review-dialog"
import { WhitelistStatusBadge } from "./whitelist-status-badge"

type FilterOption = "all" | PartnerReviewStatus

const filters: { key: FilterOption; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "PENDING", label: "Đang chờ" },
  { key: "VERIFIED", label: "Đã phê duyệt" },
  { key: "REJECTED", label: "Đã từ chối" },
]

function formatDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short" }).format(
    new Date(value)
  )
}

function Identifier({
  icon,
  label,
  value,
}: {
  icon: ReactNode
  label: string
  value: string
}) {
  const hasValue = Boolean(value?.trim())
  return (
    <div className="min-w-0 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        <span className="shrink-0 text-primary">{icon}</span>
        <span>{label}</span>
      </div>
      <p
        className={cn(
          "mt-1 truncate font-mono text-xs font-semibold sm:text-sm",
          hasValue ? "text-foreground" : "text-muted-foreground/60 italic"
        )}
        title={hasValue ? value : "Chưa cung cấp"}
      >
        {hasValue ? value : "Chưa cung cấp"}
      </p>
    </div>
  )
}

export function AdminWhitelistDashboard() {
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<FilterOption>("all")
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<PartnerRegistrationPage | null>(null)
  const [counts, setCounts] = useState<PartnerRegistrationCounts | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (search.trim() !== query) {
        setLoading(true)
        setPage(0)
        setQuery(search.trim())
      }
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, query])

  useEffect(() => {
    let active = true
    adminPartnerRegistrations
      .list(query, filter === "all" ? null : filter, page)
      .then((data) => {
        if (!active) return
        setResult(data)
        setError(null)
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Không thể tải hồ sơ đối tác."
          )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [query, filter, page, revision])

  useEffect(() => {
    let active = true
    adminPartnerRegistrations
      .counts()
      .then((data) => {
        if (active) setCounts(data)
      })
      .catch(() => {
        if (active) setCounts(null)
      })
    return () => {
      active = false
    }
  }, [revision])

  function refresh() {
    setLoading(true)
    setRevision((value) => value + 1)
  }

  function changeFilter(next: FilterOption) {
    setFilter(next)
    setPage(0)
    setLoading(true)
  }

  function getFilterCount(key: FilterOption): number | null {
    if (!counts) return null
    if (key === "all") return counts.pending + counts.verified + counts.rejected
    if (key === "PENDING") return counts.pending
    if (key === "VERIFIED") return counts.verified
    return counts.rejected
  }

  const items: PartnerRegistrationItem[] = result?.data ?? []

  return (
    <section
      aria-labelledby="whitelist-heading"
      className="mx-auto max-w-screen-2xl space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck size={22} weight="duotone" aria-hidden="true" />
          </div>
          <div>
            <h1
              id="whitelist-heading"
              className="font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl"
            >
              Whitelist Chính thức
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              Quản lý và thẩm định hồ sơ đăng ký thương hiệu chính thức trên hệ
              thống.
            </p>
          </div>
        </div>

        {counts && (
          <div
            className={cn(
              "inline-flex items-center gap-2 self-start rounded-full border px-3.5 py-1.5 text-xs font-semibold sm:self-center",
              counts.pending > 0
                ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200"
                : "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200"
            )}
          >
            {counts.pending > 0 ? (
              <>
                <HourglassMedium size={14} weight="fill" aria-hidden="true" />
                <span>{counts.pending} hồ sơ đang chờ phê duyệt</span>
              </>
            ) : (
              <>
                <CheckCircle size={14} weight="fill" aria-hidden="true" />
                <span>Không có hồ sơ chờ phê duyệt</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <MagnifyingGlass
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="admin-whitelist-search" className="sr-only">
            Tìm hồ sơ đối tác
          </label>
          <input
            id="admin-whitelist-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm tên, MST, email, chỉ số..."
            className="h-10 w-full rounded-xl border border-input bg-background pr-9 pl-9 text-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          />
          {search && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Xóa tìm kiếm"
              onClick={() => setSearch("")}
              className="absolute top-1/2 right-1.5 size-7 -translate-y-1/2"
            >
              <X size={13} />
            </Button>
          )}
        </div>

        <div
          role="group"
          aria-label="Lọc theo trạng thái hồ sơ"
          className="flex flex-wrap items-center gap-1.5"
        >
          {filters.map((option) => {
            const count = getFilterCount(option.key)
            const active = filter === option.key
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                onClick={() => changeFilter(option.key)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <span>{option.label}</span>
                {count !== null && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.25 text-[11px] tabular-nums",
                      active
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Content */}
      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-destructive/30 bg-card p-6 text-sm"
        >
          <p className="font-medium text-foreground">{error}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            className="mt-3"
          >
            Thử lại
          </Button>
        </div>
      ) : loading ? (
        <div
          role="status"
          aria-busy="true"
          className="space-y-3"
          aria-label="Đang tải hồ sơ"
        >
          {[0, 1, 2].map((value) => (
            <div
              key={value}
              className="h-36 animate-pulse rounded-2xl border border-border bg-muted/40"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 py-14 text-center">
          <Buildings size={40} className="mx-auto text-muted-foreground/50" />
          <p className="mt-3 text-sm font-semibold text-foreground">
            Không tìm thấy hồ sơ nào
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Thử thay đổi từ khóa hoặc bộ lọc trạng thái.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const hasTaxCode = Boolean(item.taxCode?.trim())
            const hasEmail = Boolean(item.corporateEmail?.trim())
            const hasRep = Boolean(item.representativeNameAndTitle?.trim())

            return (
              <article
                key={item.id}
                className={cn(
                  "rounded-2xl border bg-card p-4 transition-shadow hover:shadow-xs sm:p-5",
                  item.verificationStatus === "PENDING"
                    ? "border-amber-300/80 dark:border-amber-700/70"
                    : "border-border"
                )}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                        Hồ sơ #{item.id}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarBlank size={13} aria-hidden="true" />
                        Gửi {formatDate(item.createdAt)}
                      </span>
                      {item.reviewedAt && (
                        <span className="inline-flex items-center gap-1">
                          · Duyệt {formatDate(item.reviewedAt)}
                        </span>
                      )}
                    </div>

                    <h2 className="font-heading text-base font-bold break-words text-foreground sm:text-lg">
                      {item.legalName}
                    </h2>

                    {(hasTaxCode || hasEmail || hasRep) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        {hasTaxCode && (
                          <span className="inline-flex items-center gap-1.5">
                            <Hash
                              size={13}
                              className="shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              MST:{" "}
                              <strong className="font-semibold text-foreground">
                                {item.taxCode}
                              </strong>
                            </span>
                          </span>
                        )}
                        {hasEmail && (
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <EnvelopeSimple
                              size={13}
                              className="shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {item.corporateEmail}
                            </span>
                          </span>
                        )}
                        {hasRep && (
                          <span className="inline-flex items-center gap-1.5">
                            <User
                              size={13}
                              className="shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              Người đăng ký: {item.representativeNameAndTitle}
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                    <WhitelistStatusBadge status={item.verificationStatus} />
                    <WhitelistReviewDialog item={item} onUpdated={refresh} />
                  </div>
                </div>

                <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                  <Identifier
                    icon={<Globe size={14} />}
                    label="Domain"
                    value={item.officialDomain}
                  />
                  <Identifier
                    icon={<Phone size={14} />}
                    label="Hotline"
                    value={item.officialHotline}
                  />
                  <Identifier
                    icon={<ChatCircleText size={14} />}
                    label="SMS Brandname"
                    value={item.smsBrandName}
                  />
                </div>
              </article>
            )
          })}
        </div>
      )}

      {!error && result && result.totalPages > 1 && (
        <nav
          aria-label="Phân trang hồ sơ"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs"
        >
          <span className="text-muted-foreground tabular-nums">
            Trang <strong className="text-foreground">{result.currentPage + 1}</strong> /{" "}
            {result.totalPages} · {result.totalItems} hồ sơ
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!result.hasPrevious || loading}
              onClick={() => {
                setPage((value) => value - 1)
                setLoading(true)
              }}
            >
              Trước
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!result.hasNext || loading}
              onClick={() => {
                setPage((value) => value + 1)
                setLoading(true)
              }}
            >
              Tiếp
            </Button>
          </div>
        </nav>
      )}
    </section>
  )
}
