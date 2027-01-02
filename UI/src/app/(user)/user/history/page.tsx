"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, MotionConfig } from "motion/react"
import { HistoryFilterBar } from "@/components/features/history/history-filter-bar"
import { HistoryRiskPills } from "@/components/features/history/history-risk-pills"
import { HistoryDataTable } from "@/components/features/history/history-data-table"
import { HistoryPagination } from "@/components/features/history/history-pagination"
import {
  DEFAULT_HISTORY_TARGET_TYPE,
  DEFAULT_HISTORY_TIME_RANGE,
  hasActiveHistoryFilters,
} from "@/components/features/history/history-helpers"
import { ScamErrorCallout } from "@/components/features/check/scam-error-callout"
import { UndoSnackbar } from "@/components/features/history/swipe-undo"
import { appToast } from "@/lib/app-toast"
import {
  getScamCheckHistory,
  deleteHistoryItems,
} from "@/features/history/services/history.service"
import type {
  HistoryItem,
  HistoryRiskStatus,
  ScamCheckRiskCounts,
} from "@/features/history/types/history.types"

const UNDO_SECONDS = 6

interface PendingDelete {
  ids: string[]
  count: number
  token: number
}

export default function UserHistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([])
  const [riskCounts, setRiskCounts] = useState<ScamCheckRiskCounts | null>(null)
  const [periodLabel, setPeriodLabel] = useState<string>("")
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [timeRange, setTimeRange] = useState(DEFAULT_HISTORY_TIME_RANGE)
  const [targetType, setTargetType] = useState(DEFAULT_HISTORY_TARGET_TYPE)
  const [riskStatus, setRiskStatus] = useState<"ALL" | HistoryRiskStatus>("ALL")
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [lastFailedDelete, setLastFailedDelete] =
    useState<PendingDelete | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const [hasLoaded, setHasLoaded] = useState(false)

  const requestKey = `${debouncedSearch}|${timeRange}|${targetType}|${riskStatus}|${currentPage}|${refreshKey}`
  const [settledRequestKey, setSettledRequestKey] = useState<string | null>(
    null
  )
  const isLoading = settledRequestKey !== requestKey

  const hasLoadedRef = useRef(false)
  const pendingDeleteRef = useRef<PendingDelete | null>(null)
  const commitInFlightRef = useRef(false)
  const deleteTokenRef = useRef(0)

  useEffect(() => {
    pendingDeleteRef.current = pendingDelete
  }, [pendingDelete])

  // Debounce search query
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [searchQuery])

  // Fetch history data with stale-request guard
  useEffect(() => {
    let ignore = false

    getScamCheckHistory({
      search: debouncedSearch,
      timeRange,
      targetType,
      riskStatus,
      page: currentPage - 1,
      size: 10,
    })
      .then((response) => {
        if (ignore) return
        const paginatedItems = response.items?.data || []
        setItems(paginatedItems)
        setTotalPages(response.items?.totalPages || 1)
        setTotalItems(response.items?.totalItems || 0)
        setRiskCounts(response.riskCounts)
        setPeriodLabel(response.periodLabel || "")
        setFetchError(null)
        hasLoadedRef.current = true
        setHasLoaded(true)
        setSettledRequestKey(requestKey)
      })
      .catch((error) => {
        if (ignore) return
        const message =
          error instanceof Error
            ? error.message
            : "Không thể tải lịch sử kiểm tra. Vui lòng thử lại."
        setFetchError(message)
        if (!hasLoadedRef.current) {
          setItems([])
          setTotalPages(1)
          setTotalItems(0)
          setRiskCounts(null)
        }
        setSettledRequestKey(requestKey)
      })

    return () => {
      ignore = true
    }
  }, [
    debouncedSearch,
    timeRange,
    targetType,
    riskStatus,
    currentPage,
    refreshKey,
    requestKey,
  ])

  const commitDelete = useCallback(async (target: PendingDelete) => {
    if (commitInFlightRef.current) return
    commitInFlightRef.current = true
    setPendingDelete(null)
    setDeleteError(null)
    setIsDeleting(true)

    try {
      await deleteHistoryItems(target.ids)
      appToast.success(`Đã xóa ${target.count} bản ghi lịch sử`)
      setLastFailedDelete(null)
      setSelectedIds([])
      setRefreshKey((prev) => prev + 1)
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Không thể xóa các bản ghi đã chọn. Dữ liệu vẫn được giữ nguyên."
      setLastFailedDelete(target)
      setDeleteError(message)
    } finally {
      setIsDeleting(false)
      commitInFlightRef.current = false
    }
  }, [])

  // Keyboard Ctrl+Z / Cmd+Z to undo pending delete
  useEffect(() => {
    if (!pendingDelete) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault()
        setPendingDelete(null)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [pendingDelete])

  const visibleItems = useMemo(() => {
    if (!pendingDelete) return items
    const hidden = new Set(pendingDelete.ids)
    return items.filter((item) => !hidden.has(item.id))
  }, [items, pendingDelete])

  const filtersActive = hasActiveHistoryFilters({
    searchQuery,
    timeRange,
    targetType,
    riskStatus,
  })

  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    setCurrentPage(1)
    setSelectedIds([])
  }

  const handleTimeRangeChange = (value: string) => {
    setTimeRange(value)
    setCurrentPage(1)
    setSelectedIds([])
  }

  const handleTargetTypeChange = (value: string) => {
    setTargetType(value)
    setCurrentPage(1)
    setSelectedIds([])
  }

  const handleRiskStatusChange = (status: "ALL" | HistoryRiskStatus) => {
    setRiskStatus(status)
    setCurrentPage(1)
    setSelectedIds([])
  }

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
    setSelectedIds([])
  }

  const handleResetFilters = () => {
    setSearchQuery("")
    setDebouncedSearch("")
    setTimeRange(DEFAULT_HISTORY_TIME_RANGE)
    setTargetType(DEFAULT_HISTORY_TARGET_TYPE)
    setRiskStatus("ALL")
    setCurrentPage(1)
    setSelectedIds([])
  }

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleToggleSelectAll = () => {
    const currentPageIds = visibleItems.map((item) => item.id)
    const isAllPageSelected =
      currentPageIds.length > 0 &&
      currentPageIds.every((id) => selectedIds.includes(id))

    if (isAllPageSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(currentPageIds)
    }
  }

  const handleRequestDeleteSelected = () => {
    const targetIds = selectedIds.filter((id) =>
      visibleItems.some((item) => item.id === id)
    )
    if (targetIds.length === 0) return

    if (pendingDeleteRef.current) {
      void commitDelete(pendingDeleteRef.current)
    }

    setDeleteError(null)
    setSelectedIds([])
    setPendingDelete({
      ids: targetIds,
      count: targetIds.length,
      token: ++deleteTokenRef.current,
    })
  }

  const handleRequestDeleteItem = (id: string) => {
    setDeleteError(null)
    setSelectedIds((prev) => prev.filter((itemId) => itemId !== id))
    setPendingDelete((prev) => {
      const merged = prev ? Array.from(new Set([...prev.ids, id])) : [id]
      return {
        ids: merged,
        count: merged.length,
        token: ++deleteTokenRef.current,
      }
    })
  }

  const handleUndoDelete = () => {
    setPendingDelete(null)
  }

  const handleRetryFetch = () => {
    setFetchError(null)
    setRefreshKey((prev) => prev + 1)
  }

  return (
    <MotionConfig reducedMotion="user">
      <section className="mx-auto max-w-6xl space-y-6 font-sans antialiased">
        <HistoryFilterBar
          searchQuery={searchQuery}
          onSearchChange={handleSearchChange}
          timeRange={timeRange}
          onTimeRangeChange={handleTimeRangeChange}
          targetType={targetType}
          onTargetTypeChange={handleTargetTypeChange}
          hasActiveFilters={filtersActive}
          onResetFilters={handleResetFilters}
          totalItems={hasLoaded ? totalItems : undefined}
        />

        <HistoryRiskPills
          currentStatus={riskStatus}
          onSelectStatus={handleRiskStatusChange}
          counts={riskCounts}
        />

        <AnimatePresence initial={false}>
          {fetchError && (
            <ScamErrorCallout
              key="history-fetch-error"
              title="Không thể tải lịch sử kiểm tra"
              message={fetchError}
              preserveDraftHint={false}
              onRetry={handleRetryFetch}
              isBusy={isLoading}
            />
          )}

          {deleteError && (
            <ScamErrorCallout
              key="history-delete-error"
              title="Chưa thể xóa bản ghi đã chọn"
              message={deleteError}
              preserveDraftHint={false}
              onRetry={() => {
                if (lastFailedDelete) {
                  void commitDelete(lastFailedDelete)
                } else {
                  setDeleteError(null)
                }
              }}
              isBusy={isDeleting}
            />
          )}
        </AnimatePresence>

        <HistoryDataTable
          items={visibleItems}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onToggleSelectAll={handleToggleSelectAll}
          onDeleteSelected={handleRequestDeleteSelected}
          onDeleteItem={handleRequestDeleteItem}
          isLoading={isLoading}
          isDeleting={isDeleting}
          hasActiveFilters={filtersActive}
          onResetFilters={handleResetFilters}
        />

        {pendingDelete && (
          <UndoSnackbar
            key={pendingDelete.token}
            count={pendingDelete.count}
            durationMs={UNDO_SECONDS * 1000}
            onUndo={handleUndoDelete}
            onCommit={() => void commitDelete(pendingDelete)}
          />
        )}

        <HistoryPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={10}
          periodLabel={periodLabel}
          onPageChange={handlePageChange}
        />
      </section>
    </MotionConfig>
  )
}
