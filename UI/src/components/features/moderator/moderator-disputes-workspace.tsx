"use client"

import { ModeratorDashboard } from "@/components/features/moderator/moderator-dashboard"

import { Suspense, useState, useEffect } from "react"
import { useSearchParams } from "next/navigation"
import { toast } from "react-toastify"
import { CaretLeft, CaretRight } from "@phosphor-icons/react"
import {
  ModeratorDisputeItem,
  DisputeVerdictPayload,
} from "@/features/moderator/types/moderator-dispute.types"
import {
  getModeratorDisputes,
  getModeratorDisputeById,
  submitDisputeVerdict,
} from "@/features/moderator/services/moderator-dispute.service"
import { DisputeQueueItemCard } from "@/components/features/moderator/dispute-queue-item-card"
import { DisputeDetailView } from "@/components/features/moderator/dispute-detail-view"

function findMatchingDisputeId(
  items: ModeratorDisputeItem[],
  requestedId: string
): string | null {
  if (!requestedId) return null
  const normalized = requestedId.trim()
  const match = items.find(
    (item) =>
      item.id === normalized ||
      (item.rawId != null && String(item.rawId) === normalized)
  )
  return match ? match.id : null
}

function ModeratorDisputesWorkspace({
  requestedId,
  showDashboard,
}: {
  requestedId: string
  showDashboard: boolean
}) {
  const [items, setItems] = useState<ModeratorDisputeItem[]>([])
  const [selectedId, setSelectedId] = useState<string>(requestedId)
  const [selectedDetail, setSelectedDetail] = useState<ModeratorDisputeItem | null>(null)
  const [pendingCount, setPendingCount] = useState<number>(0)
  const [page, setPage] = useState<number>(0)
  const [totalPages, setTotalPages] = useState<number>(1)
  const [totalItems, setTotalItems] = useState<number>(0)
  const [hasNext, setHasNext] = useState<boolean>(false)
  const [hasPrevious, setHasPrevious] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [settledDetailKey, setSettledDetailKey] = useState<string>("")
  const [detailErrorState, setDetailErrorState] = useState<{
    key: string
    message: string
  } | null>(null)
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0)
  const detailKey = selectedId ? `${selectedId}:${refreshTrigger}` : ""
  const isDetailLoading = Boolean(detailKey) && settledDetailKey !== detailKey
  const detailError =
    detailErrorState?.key === detailKey ? detailErrorState.message : ""

  // Fetch disputes queue & server pending count with pagination
  useEffect(() => {
    let isCancelled = false
    async function loadDisputes() {
      setIsLoading(true)
      try {
        const data = await getModeratorDisputes({ page, size: 10 })
        if (!isCancelled) {
          const disputeList = data.items || []
          setItems(disputeList)
          setPendingCount(data.pendingCount ?? disputeList.filter((d) => d.status === "Đang xét").length)
          setTotalPages(Math.max(1, data.totalPages ?? 1))
          setTotalItems(data.totalItems ?? disputeList.length)
          setHasNext(Boolean(data.hasNext))
          setHasPrevious(Boolean(data.hasPrevious))

          setSelectedId((previous) => {
            if (previous) {
              const matched = findMatchingDisputeId(disputeList, previous)
              if (matched) return matched
              if (requestedId && previous === requestedId) return previous
            }
            if (requestedId) {
              return findMatchingDisputeId(disputeList, requestedId) ?? requestedId
            }
            return ""
          })
        }
      } catch (err: unknown) {
        if (!isCancelled) {
          const msg = err instanceof Error ? err.message : "Không thể tải danh sách hàng chờ khiếu nại"
          toast.error(msg)
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false)
        }
      }
    }

    loadDisputes()
    return () => {
      isCancelled = true
    }
  }, [page, refreshTrigger, requestedId])

  // Fetch detailed dispute information whenever selectedId or refreshTrigger changes
  useEffect(() => {
    if (!selectedId) return

    let isCancelled = false
    const currentKey = `${selectedId}:${refreshTrigger}`
    getModeratorDisputeById(selectedId)
      .then((detail) => {
        if (!isCancelled && detail) {
          setSelectedDetail(detail)
          setDetailErrorState(null)
          if (detail.id && detail.id !== selectedId) {
            setSelectedId(detail.id)
          }
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : "Không thể tải chi tiết hồ sơ kháng nghị."
          setDetailErrorState({ key: currentKey, message: msg })
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setSettledDetailKey(currentKey)
        }
      })

    return () => {
      isCancelled = true
    }
  }, [selectedId, refreshTrigger])

  const displayedDetail = !selectedId
    ? null
    : selectedDetail &&
        (selectedDetail.id === selectedId ||
          (selectedDetail.rawId != null && String(selectedDetail.rawId) === selectedId))
      ? selectedDetail
      : (items.find(
          (i) =>
            i.id === selectedId ||
            (i.rawId != null && String(i.rawId) === selectedId)
        ) ?? null)

  // Handle verdict submit
  const handleVerdictSubmitted = async (payload: DisputeVerdictPayload) => {
    try {
      const res = await submitDisputeVerdict(payload)
      if (res.success) {
        toast.success(res.message)
        // Refresh queue & counts from backend
        setRefreshTrigger((prev) => prev + 1)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Có lỗi xảy ra khi lưu phán quyết kháng nghị!"
      toast.error(msg)
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 lg:flex-row">
      {/* Left Column: Dispute Queue List */}
      <aside className="flex w-full flex-col border-r border-slate-200 bg-white lg:w-96 lg:min-w-[380px] lg:max-w-[420px] dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            DANH SÁCH KHÁNG NGHỊ
          </h2>
          <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
            {pendingCount} đang chờ xem xét
          </p>
        </div>

        {/* Scrollable Cards Container */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {isLoading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-28 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              Không có yêu cầu kháng nghị nào trong hàng đợi
            </div>
          ) : (
            items.map((item) => (
              <DisputeQueueItemCard
                key={item.id}
                item={item}
                isSelected={item.id === selectedId}
                onSelect={(selected) => setSelectedId(selected.id)}
              />
            ))
          )}
        </div>

        {/* Pagination Navigation Footer */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-white px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
            <span className="font-medium text-slate-500 dark:text-slate-400">
              Trang <strong className="text-slate-800 dark:text-slate-200">{page + 1}</strong> / {totalPages} ({totalItems} hồ sơ)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!hasPrevious && page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="flex size-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                aria-label="Trang trước"
              >
                <CaretLeft size={13} weight="bold" />
              </button>
              <button
                type="button"
                disabled={!hasNext && page >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="flex size-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                aria-label="Trang sau"
              >
                <CaretRight size={13} weight="bold" />
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Right Column: Dispute Workspace Detail */}
      <section className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950">
        {!selectedId ? (
          showDashboard ? (
            <ModeratorDashboard />
          ) : (
            <p className="p-6 text-sm text-muted-foreground">
              Chọn một hồ sơ khiếu nại để xem chi tiết.
            </p>
          )
        ) : !displayedDetail && isDetailLoading ? (
          <div className="flex min-h-64 items-center justify-center p-6 text-sm text-slate-500 dark:text-slate-400">
            Đang tải chi tiết kháng nghị...
          </div>
        ) : !displayedDetail && detailError ? (
          <div className="m-6 rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            <p className="font-semibold">Không thể tải chi tiết kháng nghị</p>
            <p className="mt-1 text-xs opacity-90">{detailError}</p>
            <button
              type="button"
              onClick={() => setRefreshTrigger((prev) => prev + 1)}
              className="mt-3 inline-flex items-center rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <DisputeDetailView
            item={displayedDetail}
            onVerdictSubmitted={handleVerdictSubmitted}
          />
        )}
      </section>
    </div>
  )
}

function ModeratorDisputesWithParams({ showDashboard }: { showDashboard: boolean }) {
  const searchParams = useSearchParams()
  const requestedId = searchParams.get("id")?.trim() ?? ""
  return (
    <ModeratorDisputesWorkspace
      key={requestedId}
      requestedId={requestedId}
      showDashboard={showDashboard}
    />
  )
}

export function ModeratorDisputesScreen({ showDashboard = false }: { showDashboard?: boolean }) {
  return (
    <Suspense fallback={<div className="flex-1 bg-slate-50 dark:bg-slate-950" />}>
      <ModeratorDisputesWithParams showDashboard={showDashboard} />
    </Suspense>
  )
}
