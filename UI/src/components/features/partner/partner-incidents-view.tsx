"use client"
import { PartnerIncidentResults } from "./partner-incident-results"
import { useCallback, useEffect, useRef } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { ShieldWarning } from "@phosphor-icons/react"
import {
  getPartnerIncidents,
  getPartnerIncidentSummary,
} from "@/features/partner/services/partner-incident.service"
import { useIncidentResource } from "@/features/partner/hooks/use-incident-resource"
import {
  IncidentError,
  IncidentLoading,
  incidentInput,
  incidentButton,
} from "./incident-ui"
export function PartnerIncidentsView() {
  const params = useSearchParams()
  const router = useRouter()
  const query = params.toString()
  const formRef = useRef<HTMLFormElement>(null)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const appliedQuery = useRef<string | null>(null)
  function cancelSearch() {
    if (searchTimer.current !== null) clearTimeout(searchTimer.current)
    searchTimer.current = null
  }
  useEffect(() => () => cancelSearch(), [])
  useEffect(() => {
    // Preserve typing/focus when our own filter update finishes; sync on back/forward navigation.
    if (query === appliedQuery.current) return
    cancelSearch()
    const values = new URLSearchParams(query)
    const search = formRef.current?.elements.namedItem(
      "search"
    ) as HTMLInputElement | null
    const status = formRef.current?.elements.namedItem(
      "status"
    ) as HTMLSelectElement | null
    if (search) search.value = values.get("search") || ""
    if (status) status.value = values.get("status") || "ALL"
  }, [query])
  const load = useCallback(async () => {
    const source = new URLSearchParams(query)
    const filters: Record<string, string> = {
      status: source.get("status") || "ALL",
    }
    for (const name of ["search", "page", "size"]) {
      const value = source.get(name)
      if (value) filters[name] = value
    }
    const [page, summary] = await Promise.all([
      getPartnerIncidents(filters),
      getPartnerIncidentSummary(filters),
    ])
    return { page, summary }
  }, [query])
  const { data, error, retry } = useIncidentResource(query, load)
  function filter() {
    cancelSearch()
    if (!formRef.current) return
    const form = new FormData(formRef.current)
    const p = new URLSearchParams()
    for (const name of ["search", "status"]) {
      const value = String(form.get(name) || "").trim()
      if (value) p.set(name, value)
    }
    appliedQuery.current = p.toString()
    router.replace(`/business-partner/incidents?${p}`, { scroll: false })
  }
  function scheduleSearch() {
    cancelSearch()
    searchTimer.current = setTimeout(filter, 300)
  }
  function resetFilters() {
    cancelSearch()
    formRef.current?.reset()
    const search = formRef.current?.elements.namedItem(
      "search"
    ) as HTMLInputElement | null
    const status = formRef.current?.elements.namedItem(
      "status"
    ) as HTMLSelectElement | null
    if (search) search.value = ""
    if (status) status.value = "ALL"
    appliedQuery.current = ""
    router.replace("/business-partner/incidents", { scroll: false })
  }
  function move(page: number) {
    const p = new URLSearchParams(query)
    p.set("page", String(page))
    router.push(`?${p}`)
  }
  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 font-heading text-2xl font-bold">
          <ShieldWarning aria-hidden size={28} />
          Vụ việc mạo danh thương hiệu
        </h1>
        <p className="text-sm text-muted-foreground">
          Theo dõi các chỉ báo đã được xác nhận liên quan đến tổ chức của bạn.
        </p>
      </header>
      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          ["Còn hiệu lực", data?.summary.active],
          ["Đã rút lại xác nhận", data?.summary.retracted],
          ["Tổng vụ việc", data?.summary.total],
        ].map(([label, value]) => (
          <div
            className="rounded-lg border border-border bg-card p-4"
            key={label}
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-2 text-2xl font-bold tabular-nums">
              {value ?? "—"}
            </dd>
          </div>
        ))}
      </dl>
      <form
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault()
          filter()
        }}
        className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4"
      >
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          Tìm chỉ báo
          <input
            className={incidentInput}
            name="search"
            onChange={scheduleSearch}
            maxLength={255}
            defaultValue={params.get("search") || ""}
            placeholder="Số điện thoại, tên miền…"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Trạng thái
          <select
            name="status"
            onChange={filter}
            className={incidentInput}
            defaultValue={params.get("status") || "ALL"}
          >
            <option value="ACTIVE">Còn hiệu lực</option>
            <option value="RETRACTED">Đã rút lại</option>
            <option value="ALL">Tất cả</option>
          </select>
        </label>
        <button type="button" className={incidentButton} onClick={resetFilters}>
          Xóa bộ lọc
        </button>
      </form>
      {error ? (
        <IncidentError message={error} retry={retry} />
      ) : !data ? (
        <IncidentLoading />
      ) : data.page.data.length === 0 ? (
        <p
          role="status"
          className="rounded-lg border border-border p-8 text-center text-muted-foreground"
        >
          Không có vụ việc phù hợp. Thử thay đổi bộ lọc nếu cần.
        </p>
      ) : (
        <PartnerIncidentResults incidents={data.page.data} />
      )}
      {data && (
        <nav
          className="flex flex-wrap items-center justify-between gap-3 text-sm"
          aria-label="Phân trang vụ việc"
        >
          <span>
            {data.page.totalItems} vụ việc · Trang {data.page.currentPage + 1}/
            {Math.max(1, data.page.totalPages)}
          </span>
          <div className="flex gap-2">
            <button
              className={incidentButton}
              disabled={!data.page.hasPrevious}
              onClick={() => move(data.page.currentPage - 1)}
            >
              Trước
            </button>
            <button
              className={incidentButton}
              disabled={!data.page.hasNext}
              onClick={() => move(data.page.currentPage + 1)}
            >
              Sau
            </button>
          </div>
        </nav>
      )}
    </section>
  )
}
