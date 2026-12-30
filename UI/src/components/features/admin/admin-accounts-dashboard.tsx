"use client"

import { useEffect, useState } from "react"
import { Flag, MagnifyingGlass, Users, X } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import {
  adminUsers,
  formatAccountDate,
  type AdminUserPage,
} from "@/features/admin/services/admin-users"
import { cn } from "@/lib/utils"
import { AccountRoleBadge, AccountStatusBadge } from "./account-badges"
import { AccountDetailDialog } from "./account-detail-dialog"
import {
  BulkSelectionDock,
  type BulkSelectionAction,
} from "@/components/shared/bulk-selection-dock"
import {
  DetailSidePanel,
  type DetailSidePanelItem,
} from "@/components/shared/detail-side-panel"
import { appToast } from "@/lib/app-toast"

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? "")
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  return `"${neutralized.replace(/"/g, '""')}"`
}

export function AdminAccountsDashboard() {
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<AdminUserPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [isBulkUpdating, setIsBulkUpdating] = useState(false)
  const [detailIndex, setDetailIndex] = useState<number | null>(null)
  const [detailDir, setDetailDir] = useState<-1 | 0 | 1>(0)
  const accounts = loading ? [] : (result?.items ?? [])

  const allSelected =
    accounts.length > 0 && accounts.every((a) => selectedIds.includes(a.id))

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(accounts.map((a) => a.id))
    }
  }

  const toggleRow = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleBulkExport = () => {
    const picked = accounts.filter((a) => selectedIds.includes(a.id))
    if (picked.length === 0) return
    const header = "ID,HoTen,Email,VaiTro,TrangThai,BaoCao"
    const lines = picked.map((a) =>
      [
        escapeCsvCell(a.userCode || `#${a.id}`),
        escapeCsvCell(a.fullName),
        escapeCsvCell(a.email),
        escapeCsvCell(a.roleLabel),
        escapeCsvCell(a.statusLabel),
        escapeCsvCell(a.reportCount),
      ].join(",")
    )
    const blob = new Blob([`${header}\n${lines.join("\n")}`], {
      type: "text/csv;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `scamshield-accounts-${picked.length}.csv`
    link.click()
    URL.revokeObjectURL(url)
    appToast.success(`Đã xuất danh sách ${picked.length} tài khoản (CSV)`)
  }

  const handleBulkStatusUpdate = async (
    targetStatus: "SUSPENDED" | "ACTIVE"
  ) => {
    if (isBulkUpdating || selectedIds.length === 0) return
    const ids = [...selectedIds]
    const actionLabel =
      targetStatus === "SUSPENDED" ? "khóa tạm thời" : "mở khóa"
    const reason =
      targetStatus === "SUSPENDED"
        ? "Khóa tạm thời hàng loạt bởi quản trị viên"
        : "Mở khóa hàng loạt bởi quản trị viên"

    setIsBulkUpdating(true)
    try {
      const results = await Promise.allSettled(
        ids.map((id) => adminUsers.updateStatus(id, targetStatus, reason))
      )
      const failedIds: number[] = []
      let succeededCount = 0
      results.forEach((res, idx) => {
        if (res.status === "fulfilled") {
          succeededCount += 1
        } else {
          failedIds.push(ids[idx])
        }
      })

      setSelectedIds(failedIds)
      if (succeededCount > 0) {
        setLoading(true)
        setRevision((value) => value + 1)
      }

      if (failedIds.length === 0) {
        appToast.success(
          `Đã ${actionLabel} thành công ${succeededCount} tài khoản`
        )
      } else if (succeededCount > 0) {
        appToast.info(
          `Đã ${actionLabel} ${succeededCount}/${ids.length} tài khoản`,
          `${failedIds.length} tài khoản thất bại vẫn đang được chọn để thử lại.`
        )
      } else {
        appToast.error(
          `Không thể ${actionLabel} ${failedIds.length} tài khoản đã chọn`
        )
      }
    } finally {
      setIsBulkUpdating(false)
    }
  }

  const handleBulkSuspend = () => {
    void handleBulkStatusUpdate("SUSPENDED")
  }

  const handleBulkActivate = () => {
    void handleBulkStatusUpdate("ACTIVE")
  }

  const bulkActions: BulkSelectionAction[] = [
    {
      id: "lock",
      label: isBulkUpdating ? "Đang xử lý..." : "Khóa tạm thời",
      variant: "danger",
      onClick: handleBulkSuspend,
    },
    {
      id: "unlock",
      label: isBulkUpdating ? "Đang xử lý..." : "Mở khóa",
      variant: "primary",
      onClick: handleBulkActivate,
    },
    {
      id: "export",
      label: "Xuất danh sách",
      onClick: handleBulkExport,
    },
  ]

  const AVATAR_COLORS = ["#059669", "#0EA5E9", "#D97706", "#8B5CF6", "#E11D48"]
  const panelItems: DetailSidePanelItem[] = accounts.map((account, idx) => ({
    id: account.id,
    avatarText: (account.fullName || account.email || "U")
      .trim()
      .charAt(0)
      .toUpperCase(),
    avatarColor: account.isFlagged
      ? "#DC2626"
      : AVATAR_COLORS[idx % AVATAR_COLORS.length],
    title: account.fullName || "Chưa có tên",
    subtitle: `${account.email} · ${account.userCode || `#${account.id}`}`,
    metrics: [
      { label: "Vai trò", value: account.roleLabel },
      { label: "Trạng thái", value: account.statusLabel },
      { label: "Báo cáo", value: account.reportCount.toLocaleString("vi-VN") },
      { label: "Tham gia", value: formatAccountDate(account.joinedAt) },
    ],
    highlightsTitle: account.isFlagged
      ? "Lý do gắn cờ kiểm tra"
      : "Tình trạng tài khoản",
    highlights:
      account.flagReasons.length > 0
        ? account.flagReasons
        : [
            account.isRateLimited
              ? "Đang bị giới hạn tốc độ truy vấn (Rate Limit)"
              : "Không ghi nhận vi phạm bất thường",
          ],
    fullPageHref: `/admin/users/${account.id}`,
    fullPageLabel: "Xem hồ sơ tài khoản đầy đủ",
  }))

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextQuery = search.trim()
      if (nextQuery !== query) {
        setLoading(true)
        setPage(1)
        setQuery(nextQuery)
      }
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, query])

  useEffect(() => {
    let active = true
    adminUsers
      .list(query, page)
      .then((data) => {
        if (!active) return
        setResult(data)
        setError(null)
      })
      .catch((cause: unknown) => {
        if (!active) return
        setResult(null)
        setError(
          cause instanceof Error ? cause.message : "Không thể tải tài khoản."
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [query, page, revision])

  return (
    <section
      aria-labelledby="accounts-heading"
      className="mx-auto max-w-screen-2xl"
    >
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1
            id="accounts-heading"
            className="font-heading text-2xl font-bold tracking-tight"
          >
            Quản lý Tài khoản
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-red-800 dark:text-red-300">
            <Flag size={13} weight="fill" aria-hidden="true" />
            {result?.flaggedAccountsCount ?? "—"} tài khoản cần kiểm tra
          </p>
        </div>
        <div className="relative w-full sm:w-64">
            <MagnifyingGlass
              size={16}
              className="pointer-events-none absolute top-3 left-3 text-muted-foreground"
              aria-hidden="true"
            />
            <label htmlFor="admin-account-search" className="sr-only">
              Tìm tài khoản theo tên, email hoặc mã
            </label>
            <input
              id="admin-account-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm tên, email..."
              className="h-10 w-full rounded-lg border border-input bg-card pr-10 pl-9 text-xs placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-search-cancel-button]:appearance-none"
            />
            {search && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Xóa tìm kiếm"
                onClick={() => setSearch("")}
                className="absolute top-1 right-1"
              >
                <X size={14} />
              </Button>
            )}
          </div>
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div
          role="region"
          aria-label="Danh sách tài khoản, cuộn ngang để xem đầy đủ"
          tabIndex={0}
          className="overflow-x-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <table className="w-full min-w-4xl border-collapse text-left text-xs">
            <caption className="sr-only">
              Danh sách tài khoản quản trị, có thể tìm kiếm theo tên, email hoặc
              mã.
            </caption>
            <thead className="border-b border-border bg-muted/30 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả tài khoản trên trang"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    className="size-4 cursor-pointer rounded border-border accent-emerald-600"
                  />
                </th>
                {[
                  "ID",
                  "Tên / Email",
                  "Vai trò",
                  "Tham gia",
                  "Báo cáo",
                  "Trạng thái",
                  "Thao tác",
                ].map((title) => (
                  <th key={title} scope="col" className="px-4 py-3 font-medium">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {accounts.map((account, idx) => {
                const isSelected = selectedIds.includes(account.id)
                const isActiveRow = detailIndex === idx
                return (
                  <tr
                    key={account.id}
                    onClick={(e) => {
                      if (
                        (e.target as HTMLElement).closest(
                          "button, a, input, label, [role='dialog']"
                        )
                      ) {
                        return
                      }
                      setDetailDir(0)
                      setDetailIndex(idx)
                    }}
                    className={cn(
                      "cursor-pointer transition-colors hover:bg-muted/40",
                      account.isFlagged &&
                        "bg-orange-50/80 hover:bg-orange-100/60 dark:bg-amber-950/20 dark:hover:bg-amber-950/40",
                      isSelected && "bg-emerald-500/8 dark:bg-emerald-500/12",
                      isActiveRow &&
                        "bg-emerald-500/10 shadow-[inset_3px_0_0_#059669]"
                    )}
                  >
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        aria-label={`Chọn tài khoản ${account.fullName || account.email}`}
                        checked={isSelected}
                        onChange={() => toggleRow(account.id)}
                        className="size-4 cursor-pointer rounded border-border accent-emerald-600"
                      />
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-muted-foreground">
                      {account.userCode || `#${account.id}`}
                    </td>
                    <th scope="row" className="px-4 py-3.5 font-normal">
                      <span className="block font-semibold">
                        {account.fullName || "Chưa có tên"}
                      </span>
                      <span className="mt-1 block text-[11px] text-muted-foreground">
                        {account.email}
                      </span>
                    </th>
                    <td className="px-4 py-3.5">
                      <AccountRoleBadge
                        role={account.role}
                        label={account.roleLabel}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-muted-foreground tabular-nums">
                      {formatAccountDate(account.joinedAt)}
                    </td>
                    <td
                      className={cn(
                        "px-4 py-3.5 tabular-nums",
                        account.isFlagged &&
                          "font-semibold text-red-800 dark:text-red-300"
                      )}
                    >
                      {account.reportCount.toLocaleString("vi-VN")}
                    </td>
                    <td className="px-4 py-3.5">
                      <AccountStatusBadge
                        status={account.status}
                        label={account.statusLabel}
                        isFlagged={account.isFlagged}
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <AccountDetailDialog account={account} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {loading && (
          <p
            role="status"
            className="px-4 py-10 text-center text-sm text-muted-foreground"
          >
            Đang tải tài khoản...
          </p>
        )}
        {error && !loading && (
          <div role="alert" className="px-4 py-10 text-center text-sm">
            <p>{error}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                setLoading(true)
                setRevision((value) => value + 1)
              }}
            >
              Thử lại
            </Button>
          </div>
        )}
        {!loading && !error && accounts.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
            <Users
              size={28}
              className="text-muted-foreground"
              aria-hidden="true"
            />
            <h2 className="font-heading text-base font-semibold">
              Không tìm thấy tài khoản
            </h2>
            <p className="text-xs text-muted-foreground">
              {query
                ? "Thử tên, email hoặc mã tài khoản khác."
                : "Chưa có tài khoản nào."}
            </p>
            {query && (
              <Button
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => setSearch("")}
              >
                Xóa tìm kiếm
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
        <p role="status" aria-live="polite">
          Hiển thị {accounts.length} / {result?.totalItems ?? 0} tài khoản
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={loading || !result?.hasPrevious}
            onClick={() => {
              setLoading(true)
              setPage((value) => value - 1)
            }}
          >
            Trước
          </Button>
          <span>
            Trang {result?.currentPage ?? page} /{" "}
            {Math.max(result?.totalPages ?? 0, 1)}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={loading || !result?.hasNext}
            onClick={() => {
              setLoading(true)
              setPage((value) => value + 1)
            }}
          >
            Sau
          </Button>
        </div>
      </div>

      <BulkSelectionDock
        selectedCount={selectedIds.length}
        itemUnit="tài khoản"
        actions={bulkActions}
        onClear={() => setSelectedIds([])}
      />

      <DetailSidePanel
        items={panelItems}
        activeIndex={detailIndex}
        direction={detailDir}
        onSelectIndex={(nextIdx, dir) => {
          setDetailDir(dir)
          setDetailIndex(nextIdx)
        }}
        onClose={() => setDetailIndex(null)}
      />
    </section>
  )
}
