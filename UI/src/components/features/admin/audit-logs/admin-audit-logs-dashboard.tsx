"use client"

import { useEffect, useState } from "react"
import { ClockCounterClockwise } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import {
  getAdminAuditLogs,
  type AuditLogEntry,
  type AuditLogFilters as Filters,
  type AuditLogPage,
} from "@/features/admin/services/admin-audit-logs"
import { AuditLogFilters, EMPTY_FILTERS } from "./audit-log-filters"
import { AuditLogList } from "./audit-log-list"
import { AuditLogDetailDialog } from "./audit-log-detail-dialog"

const PAGE_SIZE = 10

interface AuditQuery {
  filters: Filters
  page: number
}

type QueryResult =
  | { query: AuditQuery; data: AuditLogPage }
  | { query: AuditQuery; error: string }

export function AdminAuditLogsDashboard() {
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [query, setQuery] = useState<AuditQuery>({
    filters: EMPTY_FILTERS,
    page: 0,
  })
  const [result, setResult] = useState<QueryResult | null>(null)
  const [selected, setSelected] = useState<{
    entry: AuditLogEntry
    trigger: HTMLElement
  } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    getAdminAuditLogs(query.filters, query.page, PAGE_SIZE, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ query, data })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({
            query,
            error:
              error instanceof Error
                ? error.message
                : "Không thể tải nhật ký hoạt động",
          })
        }
      })
    return () => controller.abort()
  }, [query])

  const current = result?.query === query ? result : null
  const data = current && "data" in current ? current.data : null
  const error = current && "error" in current ? current.error : null
  const entries = data?.data ?? []

  function resetFilters() {
    setFilters(EMPTY_FILTERS)
    setQuery({ filters: EMPTY_FILTERS, page: 0 })
  }

  return (
    <section aria-labelledby="audit-heading" className="mx-auto max-w-[1800px]">
      <header className="mb-6">
        <h1
          id="audit-heading"
          className="font-heading text-xl font-bold tracking-tight sm:text-2xl"
        >
          Nhật ký hoạt động
        </h1>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Tra cứu hoạt động quản trị, kiểm duyệt và các thay đổi đã ghi nhận.
        </p>
      </header>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-5 sm:px-5">
          <h2 className="flex items-center gap-2 font-heading text-base font-semibold">
            <ClockCounterClockwise size={19} aria-hidden="true" /> Lịch sử thay
            đổi
          </h2>
          <span className="text-[11px] text-muted-foreground">
            Mới nhất trước · Chỉ xem
          </span>
        </div>
        <AuditLogFilters
          filters={filters}
          onChange={setFilters}
          onApply={() => setQuery({ filters, page: 0 })}
          onReset={resetFilters}
        />
        <p
          role="status"
          className="border-b border-border px-4 py-3 text-xs text-muted-foreground sm:px-5"
        >
          {data
            ? `${data.totalItems} bản ghi phù hợp`
            : error
              ? "Tải nhật ký thất bại"
              : "Đang tải nhật ký…"}
        </p>
        {error ? (
          <div className="px-4 py-14 text-center">
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => setQuery({ ...query })}
            >
              Thử lại
            </Button>
          </div>
        ) : !data ? null : entries.length ? (
          <AuditLogList
            entries={entries}
            onSelect={(entry, trigger) => setSelected({ entry, trigger })}
          />
        ) : (
          <div className="px-4 py-14 text-center">
            <h3 className="font-heading text-sm font-semibold">
              Không tìm thấy nhật ký phù hợp
            </h3>
            <p className="mt-2 text-xs text-muted-foreground">
              Thử thay đổi từ khóa, hành động hoặc khoảng ngày.
            </p>
            <Button variant="outline" className="mt-4" onClick={resetFilters}>
              Xóa bộ lọc
            </Button>
          </div>
        )}
        {data && (
          <nav
            aria-label="Phân trang nhật ký"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-4"
          >
            <span className="text-xs text-muted-foreground">
              Trang {data.currentPage + 1} / {Math.max(1, data.totalPages)} ·{" "}
              {data.pageSize} bản ghi / trang
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!data.hasPrevious}
                onClick={() =>
                  setQuery({ ...query, page: data.currentPage - 1 })
                }
              >
                Trước
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!data.hasNext}
                onClick={() =>
                  setQuery({ ...query, page: data.currentPage + 1 })
                }
              >
                Sau
              </Button>
            </div>
          </nav>
        )}
      </div>
      {selected && (
        <AuditLogDetailDialog
          entry={selected.entry}
          returnFocus={selected.trigger}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  )
}
