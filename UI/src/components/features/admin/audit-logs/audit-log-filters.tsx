"use client"

import { MagnifyingGlass } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import type { AuditLogFilters as Filters } from "@/features/admin/services/admin-audit-logs"
import { ACTION_LABELS, ENTITY_LABELS } from "./audit-log-data"

export const EMPTY_FILTERS: Filters = {
  keyword: "",
  entityType: "",
  entityId: "",
  action: "",
  reasonCode: "",
  startDate: "",
  endDate: "",
}
const fieldClass =
  "mt-1.5 h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"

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
  const invalid =
    !!filters.startDate &&
    !!filters.endDate &&
    filters.endDate < filters.startDate
  function update(key: keyof Filters, value: string) {
    onChange({ ...filters, [key]: value })
  }
  return (
    <form
      className="border-b border-border p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (!invalid) onApply()
      }}
    >
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <label className="min-w-0 text-xs font-semibold sm:col-span-2 xl:col-span-1">
          Tìm nhật ký
          <div className="relative">
            <MagnifyingGlass
              aria-hidden="true"
              size={17}
              className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={filters.keyword}
              onChange={(event) => update("keyword", event.target.value)}
              maxLength={255}
              placeholder="Người thực hiện, lý do, hành động…"
              className={`${fieldClass} pl-10`}
            />
          </div>
        </label>
        <label className="min-w-0 text-xs font-semibold">
          Loại đối tượng
          <input
            list="audit-entity-types"
            value={filters.entityType}
            onChange={(event) => update("entityType", event.target.value)}
            maxLength={255}
            placeholder="Tất cả đối tượng"
            className={fieldClass}
          />
          <datalist id="audit-entity-types">
            {Object.entries(ENTITY_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </datalist>
        </label>
        <label className="min-w-0 text-xs font-semibold">
          ID đối tượng
          <input
            inputMode="numeric"
            pattern="[1-9][0-9]*"
            maxLength={19}
            value={filters.entityId}
            onChange={(event) => update("entityId", event.target.value)}
            placeholder="Ví dụ 41"
            className={fieldClass}
          />
        </label>
        <label className="min-w-0 text-xs font-semibold">
          Hành động
          <input
            list="audit-actions"
            value={filters.action}
            onChange={(event) => update("action", event.target.value)}
            maxLength={255}
            placeholder="Tất cả hành động"
            className={fieldClass}
          />
          <datalist id="audit-actions">
            {Object.entries(ACTION_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </datalist>
        </label>
        <label className="min-w-0 text-xs font-semibold">
          Mã lý do
          <input
            value={filters.reasonCode}
            onChange={(event) => update("reasonCode", event.target.value)}
            maxLength={64}
            placeholder="Tất cả mã lý do"
            className={fieldClass}
          />
        </label>
        <label className="min-w-0 text-xs font-semibold">
          Từ ngày
          <input
            type="date"
            value={filters.startDate}
            onChange={(event) => update("startDate", event.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="min-w-0 text-xs font-semibold">
          Đến ngày
          <input
            type="date"
            value={filters.endDate}
            onChange={(event) => update("endDate", event.target.value)}
            aria-invalid={invalid}
            aria-describedby={invalid ? "audit-date-error" : undefined}
            className={fieldClass}
          />
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <Button type="submit" className="h-10" disabled={invalid}>
            Áp dụng
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-10"
            onClick={onReset}
          >
            Xóa bộ lọc
          </Button>
        </div>
      </div>
      {invalid ? (
        <p
          id="audit-date-error"
          role="alert"
          className="mt-3 text-xs text-destructive"
        >
          Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.
        </p>
      ) : (
        <p className="mt-3 text-[11px] text-muted-foreground">
          Thời gian theo giờ Việt Nam (UTC+7). Bao gồm cả ngày bắt đầu và ngày
          kết thúc.
        </p>
      )}
    </form>
  )
}
