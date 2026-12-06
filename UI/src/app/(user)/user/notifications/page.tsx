"use client"

import { useRouter } from "next/navigation"
import React, { useState, useEffect, useCallback, useRef } from "react"
import {
  Check,
  SlidersHorizontal,
  CaretRight,
  Bell,
  ArrowClockwise,
} from "@phosphor-icons/react"
import { toast } from "react-toastify"
import { cn } from "@/lib/utils"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { ScamTactileSurface } from "@/components/features/check/scam-tactile-surface"
import { PageInfoTooltip } from "@/components/shared/page-info-tooltip"
import {
  getNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  DEFAULT_TAB_COUNTS,
} from "@/features/notification/services/notification.service"
import {
  NotificationItem,
  NotificationTabCounts,
  NotificationType,
} from "@/features/notification/types/notification.types"
import { useNotificationStore } from "@/features/notification/store/notification.store"
import { formatReportPhoneInput } from "@/features/report/utils/report-phone"

export default function UserNotificationsPage() {
  const router = useRouter()
  const { theme } = useScamCheckTheme()
  const [activeTab, setActiveTab] = useState<NotificationType>("ALL")
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [tabCounts, setTabCounts] =
    useState<NotificationTabCounts>(DEFAULT_TAB_COUNTS)

  const notificationRevision = useNotificationStore((state) => state.revision)
  const latestRequest = useRef(0)
  const [loadError, setLoadError] = useState("")
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isMarkingAll, setIsMarkingAll] = useState(false)

  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)

  const setStoreUnreadCount = useNotificationStore(
    (state) => state.setUnreadCount
  )
  const decrementStoreUnreadCount = useNotificationStore(
    (state) => state.decrementUnreadCount
  )

  // Fetch notifications based on activeTab, unreadOnly, and currentPage
  const fetchNotifications = useCallback(
    async (pageToLoad: number) => {
      const requestId = ++latestRequest.current
      setIsLoading(true)
      setLoadError("")
      try {
        const res = await getNotifications({
          type: activeTab,
          unreadOnly: unreadOnly ? true : undefined,
          page: pageToLoad - 1,
          size: 10,
        })
        if (requestId !== latestRequest.current) return
        setNotifications(res.items)
        setTabCounts(res.tabCounts)
        setStoreUnreadCount(res.tabCounts.unread)
        setTotalPages(Math.max(1, res.totalPages))
        setTotalItems(res.totalItems)
      } catch (err) {
        if (requestId !== latestRequest.current) return
        setTotalPages(1)
        setTotalItems(0)
        setLoadError("Không thể tải thông báo. Vui lòng thử làm mới lại.")
        console.error("Lỗi khi tải thông báo:", err)
        setNotifications([])
      } finally {
        if (requestId === latestRequest.current) setIsLoading(false)
      }
    },
    [activeTab, unreadOnly, setStoreUnreadCount]
  )

  useEffect(() => {
    fetchNotifications(currentPage)
  }, [fetchNotifications, currentPage, notificationRevision])

  // Mark all as read
  const handleMarkAllAsRead = async () => {
    if (tabCounts.unread === 0 && !notifications.some((n) => n.unread)) {
      toast.info("Tất cả thông báo đều đã được đọc")
      return
    }

    setIsMarkingAll(true)
    try {
      const ok = await markAllNotificationsAsRead()
      if (ok) {
        setNotifications((prev) =>
          prev.map((n) => ({ ...n, unread: false, isRead: true }))
        )
        setTabCounts((prev) => ({ ...prev, unread: 0 }))
        setStoreUnreadCount(0)
        toast.success("Đã đánh dấu tất cả thông báo là đã đọc")
      }
    } catch (err) {
      console.error("Lỗi khi đánh dấu tất cả đã đọc:", err)
      toast.error("Không thể đánh dấu đã đọc. Vui lòng thử lại!")
    } finally {
      setIsMarkingAll(false)
    }
  }

  // Mark single as read on click
  const handleNotificationClick = async (notif: NotificationItem) => {
    if (!notif.unread) return

    // Optimistic UI update
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notif.id ? { ...n, unread: false, isRead: true } : n
      )
    )
    setTabCounts((prev) => ({
      ...prev,
      unread: Math.max(0, prev.unread - 1),
    }))
    decrementStoreUnreadCount()

    try {
      await markNotificationAsRead(notif.id)
    } catch (err) {
      console.warn("Lỗi khi đánh dấu thông báo đã đọc:", err)
    }
  }

  const tabs: { type: NotificationType; label: string; count: number }[] = [
    { type: "ALL", label: "Tất cả", count: tabCounts.all },
    { type: "REPORT", label: "Báo cáo", count: tabCounts.report },
    { type: "DISPUTE", label: "Khiếu nại", count: tabCounts.dispute },
    { type: "SYSTEM", label: "Hệ thống", count: tabCounts.system },
  ]

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 font-sans antialiased">
      {/* Title & Actions */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div className="space-y-1">
          <div className="text-xs font-semibold tracking-wide text-muted-foreground">
            Cổng Người Dùng / Giám Sát &amp; Phòng Vệ Số /{" "}
            <span className="text-foreground">Trung Tâm Thông Báo</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-bold tracking-[-0.025em] text-foreground sm:text-3xl">
              Thông báo hệ thống
            </h1>
            <PageInfoTooltip
              label="Thông tin trang thông báo"
              text="Cập nhật kết quả phê duyệt báo cáo, tiến trình khiếu nại và cảnh báo từ hệ thống."
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleMarkAllAsRead}
            disabled={isMarkingAll || isLoading}
            className={cn(
              "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-[border-color,color,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
              theme.secondaryButton
            )}
          >
            <Check aria-hidden="true" weight="bold" size={16} />
            <span>{isMarkingAll ? "Đang xử lý..." : "Đã đọc tất cả"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setUnreadOnly((prev) => !prev)
              setCurrentPage(1)
            }}
            title={unreadOnly ? "Hiển thị tất cả" : "Chỉ xem chưa đọc"}
            aria-label={unreadOnly ? "Hiển thị tất cả" : "Chỉ xem chưa đọc"}
            className={cn(
              "flex size-10 cursor-pointer items-center justify-center rounded-full border text-xs font-semibold transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              unreadOnly
                ? cn("border-transparent", theme.ctaButton)
                : theme.secondaryButton
            )}
          >
            <SlidersHorizontal aria-hidden="true" weight="bold" size={16} />
          </button>

          <button
            type="button"
            onClick={() => fetchNotifications(currentPage)}
            title="Làm mới"
            aria-label="Làm mới thông báo"
            className={cn(
              "flex size-10 cursor-pointer items-center justify-center rounded-full border transition-[border-color,color,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              theme.secondaryButton
            )}
          >
            <ArrowClockwise
              aria-hidden="true"
              weight="bold"
              size={16}
              className={cn(isLoading && "motion-safe:animate-spin")}
            />
          </button>
        </div>
      </div>

      {/* Filter Pill Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.type
          return (
            <button
              key={tab.type}
              type="button"
              onClick={() => {
                setActiveTab(tab.type)
                setCurrentPage(1)
              }}
              className={cn(
                "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                isActive
                  ? cn("border-transparent", theme.ctaButton)
                  : theme.secondaryButton
              )}
            >
              <span>{tab.label}</span>
              <span className="tabular-nums opacity-80">({tab.count})</span>
            </button>
          )
        })}
      </div>

      {/* Notifications Surface (Two-Layer Tactile Bezel) */}
      <ScamTactileSurface>
        {isLoading ? (
          <div className="divide-y divide-border/70">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="flex motion-safe:animate-pulse items-center justify-between gap-4 p-5"
              >
                <div className="space-y-2">
                  <div className="h-4 w-48 rounded-md bg-muted" />
                  <div className="h-3 w-80 max-w-full rounded-md bg-muted/70" />
                </div>
                <div className="h-3 w-16 rounded-md bg-muted/70" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <p role="alert" className="p-8 text-sm font-medium text-destructive">
            {loadError}
          </p>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 flex size-14 items-center justify-center rounded-2xl border border-black/10 bg-muted/50 text-muted-foreground dark:border-white/10">
              <Bell aria-hidden="true" size={26} weight="duotone" />
            </div>
            <h3 className="font-heading text-base font-bold text-foreground">
              Không có thông báo nào
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {unreadOnly
                ? "Bạn không có thông báo chưa đọc nào trong mục này."
                : "Chưa có thông báo mới nào được ghi nhận từ hệ thống."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/70">
            {notifications.map((notif) => {
              const isReport =
                notif.referenceType === "REPORT" || notif.type === "REPORT"
              const reportId =
                isReport &&
                Number.isSafeInteger(notif.referenceId) &&
                Number(notif.referenceId) > 0
                  ? notif.referenceId
                  : undefined
              const rejection = isReport
                ? notif.desc.match(
                    /^Báo cáo của bạn về (.+?) đã bị từ chối\. Lý do: ([\s\S]+)$/u
                  )
                : null
              const approval = isReport
                ? notif.desc.match(
                    /^Báo cáo của bạn về (.+?) đã được xác thực và đưa vào danh sách cảnh báo\.$/u
                  )
                : null
              const target = rejection?.[1] ?? approval?.[1]
              return (
                <button
                  type="button"
                  key={notif.id}
                  onClick={() => {
                    void handleNotificationClick(notif)
                    if (reportId) {
                      router.push(`/user/reports/${reportId}`)
                    }
                  }}
                  className={cn(
                    "group flex w-full cursor-pointer flex-col justify-between gap-4 bg-white p-5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:flex-row sm:items-center dark:bg-card",
                    theme.tableRowHover
                  )}
                >
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <h3
                        className={cn(
                          "text-[15px] leading-snug",
                          rejection
                            ? "font-bold text-rose-700 dark:text-rose-300"
                            : approval
                              ? "font-bold text-emerald-700 dark:text-emerald-300"
                              : notif.unread
                                ? "font-bold text-foreground"
                                : "font-semibold text-foreground/80"
                        )}
                      >
                        {notif.title}
                      </h3>
                      {reportId && (
                        <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-foreground">
                          Báo cáo {reportId}
                        </span>
                      )}
                      {notif.unread && (
                        <span
                          aria-label="Chưa đọc"
                          className={cn("size-2 shrink-0 rounded-full", theme.swatch)}
                        />
                      )}
                    </div>
                    <p className="text-[13px] leading-relaxed font-medium wrap-anywhere text-muted-foreground">
                      {target ? (
                        <>
                          Đối tượng bị báo cáo{" "}
                          <strong className="text-foreground">
                            {formatReportPhoneInput(target)}
                          </strong>
                        </>
                      ) : (
                        notif.desc
                      )}
                    </p>
                    {rejection && (
                      <p className="mt-1 text-[13px] leading-relaxed wrap-anywhere text-foreground">
                        <strong>Lý do từ chối</strong> · {rejection[2]}
                      </p>
                    )}
                    {approval && (
                      <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                        Đối tượng đã được xác thực và đưa vào danh sách cảnh báo.
                      </p>
                    )}
                  </div>

                  <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-end">
                    <span
                      className={cn(
                        "text-xs font-semibold whitespace-nowrap tabular-nums",
                        notif.unread
                          ? "text-foreground"
                          : "text-muted-foreground"
                      )}
                    >
                      {notif.time}
                    </span>
                    <CaretRight
                      aria-hidden="true"
                      weight="bold"
                      className="text-muted-foreground/50 transition-colors group-hover:text-foreground"
                      size={16}
                    />
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {/* Pagination inside the surface footer */}
        {totalPages > 1 && (
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5",
              theme.tableHeaderBg
            )}
          >
            <p className="text-xs text-muted-foreground tabular-nums">
              Hiển thị trang {currentPage} / {totalPages} ({totalItems} thông báo)
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1 || isLoading}
                className={cn(
                  "inline-flex min-h-9 cursor-pointer items-center justify-center rounded-full border px-3.5 text-xs font-semibold transition-[border-color,color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40",
                  theme.secondaryButton
                )}
              >
                Trang trước
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, idx) => {
                const p = idx + 1
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCurrentPage(p)}
                    disabled={isLoading}
                    aria-current={currentPage === p ? "page" : undefined}
                    className={cn(
                      "inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-[background-color,border-color,color] duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      currentPage === p
                        ? theme.ctaButton
                        : cn("border", theme.secondaryButton)
                    )}
                  >
                    {p}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || isLoading}
                className={cn(
                  "inline-flex min-h-9 cursor-pointer items-center justify-center rounded-full border px-3.5 text-xs font-semibold transition-[border-color,color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40",
                  theme.secondaryButton
                )}
              >
                Trang sau
              </button>
            </div>
          </div>
        )}
      </ScamTactileSurface>
    </div>
  )
}
