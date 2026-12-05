"use client"

import { MagnifyingGlass } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import type { AuditLogFilters as Filters } from "@/features/admin/services/admin-audit-logs"
import { ENTITY_LABELS } from "./audit-log-data"

export const EMPTY_FILTERS: Filters = {
  keyword: "",
  entityType: "",
  period: "all",
  actionGroup: "",
}
const fieldClass =
  "mt-1 h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"

export function AuditLogFilters({
  filters,
  onChange,
  onApply,
  onReset,
}: {
  filters: Filters
  onChange: (filters: Filters) => void
  onApply: () => void
  onReset: () => void
}) {
  return (
    <form
      className="overflow-x-auto border-b border-border"
      onSubmit={(event) => {
        event.preventDefault()
        onApply()
      }}
    >
      <div className="grid min-w-[45rem] grid-cols-[minmax(9rem,2fr)_repeat(3,minmax(8rem,1fr))_auto] items-end gap-2 px-3 py-3 sm:px-4">
        <label className="min-w-0 text-xs font-semibold">
          Tìm nhật ký
          <div className="relative">
            <MagnifyingGlass
              aria-hidden="true"
              size={17}
              className="pointer-events-none absolute bottom-2.5 left-2.5 text-muted-foreground"
            />
            <input
              type="search"
              value={filters.keyword}
              onChange={(event) =>
                onChange({ ...filters, keyword: event.target.value })
              }
              maxLength={255}
              placeholder="Từ khóa hoặc ID đối tượng"
              className={`${fieldClass} pl-8`}
            />
          </div>
        </label>
        <label className="min-w-0 text-xs font-semibold">
          Loại đối tượng
          <select
            value={filters.entityType}
            onChange={(event) =>
              onChange({ ...filters, entityType: event.target.value })
            }
            className={fieldClass}
          >
            <option value="">Tất cả đối tượng</option>
            {Object.entries(ENTITY_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold">
          Hành động
          <select
            value={filters.actionGroup}
            onChange={(event) =>
              onChange({
                ...filters,
                actionGroup: event.target.value as Filters["actionGroup"],
              })
            }
            title="Chấp nhận gồm duyệt báo cáo, chấp nhận khiếu nại và thu hồi chỉ báo"
            className={fieldClass}
          >
            <option value="">Tất cả hành động</option>
            <option value="APPROVED">Chấp nhận (Báo cáo / Khiếu nại)</option>
            <option value="REJECTED">Không chấp nhận (Báo cáo / Khiếu nại)</option>
            <option value="OTHER">Hành động khác</option>
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold">
          Thời gian
          <select
            value={filters.period}
            onChange={(event) =>
              onChange({
                ...filters,
                period: event.target.value as Filters["period"],
              })
            }
            className={fieldClass}
            title="Theo giờ Việt Nam"
          >
            <option value="all">Mọi thời điểm</option>
            <option value="3">3 ngày gần đây</option>
            <option value="7">1 tuần gần đây</option>
            <option value="30">30 ngày gần đây</option>
            <option value="90">90 ngày gần đây</option>
          </select>
        </label>
        <div className="flex items-end gap-2">
          <Button type="submit" size="sm" className="h-9">
            Áp dụng
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9"
            onClick={onReset}
          >
            Xóa bộ lọc
          </Button>
        </div>
      </div>
    </form>
  )
}
