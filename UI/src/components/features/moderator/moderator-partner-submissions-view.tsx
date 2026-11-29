"use client"

import { IncidentPublicationFields } from "@/components/features/moderator/incident-publication-fields"
import type { IncidentPublication } from "@/features/partner/types/partner-incident.types"
import { ModeratorDashboard } from "@/components/features/moderator/moderator-dashboard"

import { useState, useCallback } from "react"
import { useIncidentResource } from "@/features/partner/hooks/use-incident-resource"
import { incidentError } from "@/features/partner/services/partner-incident.service"
import { IncidentError } from "@/components/features/partner/incident-ui"
import { toast } from "react-toastify"
import {
  ShieldCheck,
  FileText,
  MagnifyingGlass,
  DownloadSimple,
  CheckCircle,
  XCircle,
  Building,
} from "@phosphor-icons/react"
import {
  getModeratorPartnerQueue,
  getModeratorPartnerCounts,
  getModeratorPartnerSubmissionDetail,
  submitModeratorPartnerDecision,
  downloadModeratorEvidence,
} from "@/features/moderator/services/moderator-partner-submission.service"
import { cn } from "@/lib/utils"

export function ModeratorPartnerSubmissionsView() {
  const [publication, setPublication] = useState<IncidentPublication>({
    publicReason: "",
    publicEvidenceSummary: "",
  })
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [currentTab, setCurrentTab] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [activeSearch, setActiveSearch] = useState("")
  const loadQueue = useCallback(async () => {
    const [list, counts] = await Promise.all([
      getModeratorPartnerQueue({
        status: currentTab,
        search: activeSearch || undefined,
      }),
      getModeratorPartnerCounts(),
    ])
    return { items: list.data || [], counts }
  }, [currentTab, activeSearch])
  const {
    data: queue,
    error: queueError,
    retry: reloadQueue,
  } = useIncidentResource(`${currentTab}:${activeSearch}`, loadQueue)
  const loadSelected = useCallback(
    () =>
      selectedId
        ? getModeratorPartnerSubmissionDetail(selectedId)
        : Promise.resolve(null),
    [selectedId]
  )
  const {
    data: selectedDetail,
    error: detailError,
    retry: reloadDetail,
  } = useIncidentResource(String(selectedId), loadSelected)
  const items = queue?.items || []
  const counts = queue?.counts || {
    all: 0,
    pending: 0,
    verified: 0,
    rejected: 0,
  }
  const isLoading = !queue && !queueError
  const [isSubmittingDecision, setIsSubmittingDecision] =
    useState<boolean>(false)
  const [isRejectModalOpen, setIsRejectModalOpen] = useState<boolean>(false)
  const [rejectReason, setRejectReason] = useState<string>("")

  async function loadData() {
    setActiveSearch(searchQuery.trim())
    reloadQueue()
    reloadDetail()
  }

  // Handle Verify Decision
  async function handleVerify() {
    if (!selectedId) return
    if (
      publication.impersonatedPartnerId &&
      (!publication.publicReason.trim() ||
        !publication.publicEvidenceSummary.trim())
    ) {
      toast.warning("Nhập lý do công khai và tóm tắt bằng chứng an toàn.")
      return
    }
    setIsSubmittingDecision(true)
    try {
      await submitModeratorPartnerDecision(selectedId, {
        ...publication,
        decision: "VERIFY",
        reason:
          "Xác nhận đúng là mối đe dọa / chiến dịch mạo danh thương hiệu.",
      })
      toast.success("Đã lưu kết quả thẩm định hồ sơ.")
      await loadData()
    } catch (err: unknown) {
      console.error("Verify error", err)
      toast.error(incidentError(err))
    } finally {
      setIsSubmittingDecision(false)
    }
  }

  // Handle Reject Decision
  async function handleReject() {
    if (!selectedId) return
    if (!rejectReason.trim()) {
      toast.warning("Vui lòng nhập lý do từ chối.")
      return
    }
    setIsSubmittingDecision(true)
    try {
      await submitModeratorPartnerDecision(selectedId, {
        decision: "REJECT",
        reason: rejectReason.trim(),
      })
      toast.info("Đã từ chối hồ sơ và gửi thông báo lý do đến đối tác.")
      setIsRejectModalOpen(false)
      setRejectReason("")
      await loadData()
    } catch (err: unknown) {
      console.error("Reject error", err)
      toast.error(incidentError(err))
    } finally {
      setIsSubmittingDecision(false)
    }
  }

  // Download Evidence
  async function handleDownloadEvidence() {
    if (!selectedId) return
    try {
      const blob = await downloadModeratorEvidence(selectedId)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download =
        selectedDetail?.evidenceFileName || `evidence-${selectedId}.bin`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
      toast.success("Đang tải tệp bằng chứng xuống...")
    } catch (e) {
      console.error("Download error", e)
      toast.error("Không thể tải tệp bằng chứng.")
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
      {queueError && <IncidentError message={queueError} retry={reloadQueue} />}
      {detailError && (
        <IncidentError message={detailError} retry={reloadDetail} />
      )}
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <ShieldCheck size={20} weight="bold" />
            </span>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Hàng Chờ Thẩm Định Tin Báo Đối Tác (Partner Submissions)
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Xem xét và phê chuẩn các cảnh báo lừa đảo khẩn cấp (Official Alert)
            và đóng góp tình báo (Threat Intel) từ mạng lưới đối tác C1.
          </p>
        </div>

        {/* Tab filters */}
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setCurrentTab("ALL")
              setSelectedId(null)
            }}
            className={cn(
              "rounded-md px-3 py-1 text-xs font-semibold transition-all",
              currentTab === "ALL"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            )}
          >
            Tất cả ({counts.all})
          </button>
          <button
            type="button"
            onClick={() => {
              setCurrentTab("PENDING")
              setSelectedId(null)
            }}
            className={cn(
              "rounded-md px-3 py-1 text-xs font-semibold transition-all",
              currentTab === "PENDING"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            )}
          >
            Chờ duyệt ({counts.pending})
          </button>
          <button
            type="button"
            onClick={() => {
              setCurrentTab("VERIFIED")
              setSelectedId(null)
            }}
            className={cn(
              "rounded-md px-3 py-1 text-xs font-semibold transition-all",
              currentTab === "VERIFIED"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            )}
          >
            Đã duyệt ({counts.verified})
          </button>
          <button
            type="button"
            onClick={() => {
              setCurrentTab("REJECTED")
              setSelectedId(null)
            }}
            className={cn(
              "rounded-md px-3 py-1 text-xs font-semibold transition-all",
              currentTab === "REJECTED"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            )}
          >
            Từ chối ({counts.rejected})
          </button>
        </div>
      </div>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left column: List (5 cols) */}
        <div className="space-y-3 lg:col-span-5">
          {/* Search box */}
          <div className="relative">
            <MagnifyingGlass
              size={16}
              className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              placeholder="Tìm theo tiêu đề, đối tác hoặc chỉ số..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadData()}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            />
          </div>

          {/* List items */}
          {isLoading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
              Đang tải danh sách hàng chờ...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
              Không có hồ sơ nào trong hàng chờ này.
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const isSelected = item.id === selectedId
                const isAlert = item.submissionType === "SCAM_ALERT"

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelectedId(item.id)
                      setPublication({
                        publicReason: "",
                        publicEvidenceSummary: "",
                      })
                    }}
                    className={cn(
                      "cursor-pointer rounded-xl border p-4 text-left transition-all",
                      isSelected
                        ? "border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600 dark:border-indigo-400 dark:bg-indigo-950/40 dark:ring-indigo-400"
                        : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {item.submissionCode || `PAL-${item.id}`}
                        </span>
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-[9px] font-bold",
                            isAlert
                              ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400"
                              : "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-400"
                          )}
                        >
                          {isAlert ? "CẢNH BÁO KHẨN" : "TÌNH BÁO THREAT"}
                        </span>
                      </div>

                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          item.status === "VERIFIED"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : item.status === "REJECTED"
                              ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                              : "animate-pulse bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        )}
                      >
                        {item.status === "VERIFIED"
                          ? "ĐÃ DUYỆT"
                          : item.status === "REJECTED"
                            ? "ĐÃ TỪ CHỐI"
                            : "CHỜ THẨM ĐỊNH"}
                      </span>
                    </div>

                    <h3 className="mt-2 line-clamp-2 text-xs font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>

                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <div className="flex items-center gap-1 truncate">
                        <Building size={14} className="shrink-0" />
                        <span className="truncate">
                          {item.partnerLegalName || "Đối tác C1"}
                        </span>
                      </div>
                      <span className="shrink-0">
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleDateString("vi-VN")
                          : ""}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right column: Detail & Verdict (7 cols) */}
        <div className="lg:col-span-7">
          {selectedId === null ? (
            <ModeratorDashboard />
          ) : selectedDetail ? (
            <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              {/* Header of detail */}
              <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {selectedDetail.submissionCode ||
                        `PAL-${selectedDetail.id}`}
                    </span>
                    <span
                      className={cn(
                        "rounded px-2 py-0.5 text-[10px] font-bold uppercase",
                        selectedDetail.submissionType === "SCAM_ALERT"
                          ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400"
                          : "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-400"
                      )}
                    >
                      {selectedDetail.submissionType === "SCAM_ALERT"
                        ? "Official Scam Alert"
                        : "Threat Intel"}
                    </span>
                  </div>
                  <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {selectedDetail.title}
                  </h2>
                  <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                    <span>
                      Đối tác:{" "}
                      <strong>
                        {selectedDetail.partnerLegalName ||
                          "VCB Security Sentinel"}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Gửi lúc:{" "}
                      {selectedDetail.createdAt
                        ? new Date(selectedDetail.createdAt).toLocaleString(
                            "vi-VN"
                          )
                        : ""}
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  <span
                    className={cn(
                      "inline-block rounded-full px-3 py-1 text-xs font-bold",
                      selectedDetail.status === "VERIFIED"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : selectedDetail.status === "REJECTED"
                          ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    )}
                  >
                    {selectedDetail.status === "VERIFIED"
                      ? "ĐÃ PHÊ CHUẨN"
                      : selectedDetail.status === "REJECTED"
                        ? "ĐÃ TỪ CHỐI"
                        : "CHỜ THẨM ĐỊNH"}
                  </span>
                </div>
              </div>

              {/* Indicator Metadata Card */}
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="text-xs font-bold tracking-wide text-slate-700 uppercase dark:text-slate-300">
                  Thông Tin Đối Tượng & Mục Tiêu Báo Cáo
                </div>
                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-slate-500">Hình thức vi phạm:</span>
                    <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                      {selectedDetail.indicatorType === "PHONE"
                        ? "Số điện thoại / SMS Brandname"
                        : selectedDetail.indicatorType === "BANK_ACCOUNT"
                          ? "Số tài khoản ngân hàng thụ hưởng"
                          : "Tên miền / Website lừa đảo"}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">
                      Đối tượng bị báo cáo (Mục tiêu):
                    </span>
                    <div className="mt-0.5 font-mono font-semibold break-all text-red-600 dark:text-red-400">
                      {selectedDetail.indicatorValue || "N/A"}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">
                      Hình thức tấn công / Phân loại:
                    </span>
                    <div className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                      {selectedDetail.categoryName ||
                        selectedDetail.categoryCode ||
                        "Mạo danh ngân hàng"}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">
                      Trạng thái danh sách đen:
                    </span>
                    <div className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                      {selectedDetail.isConfirmed
                        ? "Đã kích hoạt trong Blacklist"
                        : "Chưa kích hoạt"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div>
                <h3 className="mb-2 text-xs font-bold tracking-wide text-slate-700 uppercase dark:text-slate-300">
                  Nội Dung Mô Tả Kịch Bản & Hành Vi
                </h3>
                <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3.5 text-xs leading-relaxed whitespace-pre-wrap text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                  {selectedDetail.description}
                </div>
              </div>

              {/* Evidence Section */}
              <div className="pt-2">
                <h3 className="mb-2 text-xs font-bold tracking-wide text-slate-700 uppercase dark:text-slate-300">
                  Tài Liệu Chứng Cứ Đính Kèm (Evidence)
                </h3>
                {selectedDetail.evidenceFileName ? (
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800">
                    <div className="flex items-center gap-2.5 truncate">
                      <FileText
                        size={20}
                        className="shrink-0 text-indigo-500"
                      />
                      <div className="truncate">
                        <div className="truncate font-semibold text-slate-900 dark:text-white">
                          {selectedDetail.evidenceFileName}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {selectedDetail.evidenceFileSize
                            ? `${(selectedDetail.evidenceFileSize / 1024).toFixed(0)} KB`
                            : "Tài liệu chứng cứ hợp lệ"}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadEvidence}
                      className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-700 dark:text-slate-200"
                    >
                      <DownloadSimple size={14} />
                      <span>Tải về xem</span>
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 italic">
                    Hồ sơ gửi dạng dữ liệu kỹ thuật không kèm tệp tin rời.
                  </div>
                )}
              </div>

              {/* Verdict Actions */}
              {selectedDetail.status === "PENDING" && (
                <IncidentPublicationFields
                  suggestionContext={{ partnerSubmissionId: selectedDetail.id }}
                  value={publication}
                  onChange={setPublication}
                  disabled={isSubmittingDecision}
                />
              )}
              {selectedDetail.status === "PENDING" ? (
                <div className="flex flex-col items-center justify-end gap-3 border-t border-slate-100 pt-4 sm:flex-row dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsRejectModalOpen(true)}
                    disabled={isSubmittingDecision}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 sm:w-auto dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-400"
                  >
                    <XCircle size={16} weight="bold" />
                    <span>Từ chối (Reject)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleVerify}
                    disabled={isSubmittingDecision}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-6 py-2 text-xs font-bold text-white shadow-md transition-colors hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-50 sm:w-auto"
                  >
                    <CheckCircle size={16} weight="bold" />
                    <span>
                      {isSubmittingDecision
                        ? "Đang xử lý..."
                        : "Phê Chuẩn (Verify & Add to Blacklist)"}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border-t border-slate-100 bg-slate-50 p-3 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                  <div>
                    Người thẩm định:{" "}
                    <strong>
                      {selectedDetail.reviewedByName || "Kiểm duyệt viên"}
                    </strong>
                  </div>
                  <div>
                    Thời gian:{" "}
                    {selectedDetail.reviewedAt
                      ? new Date(selectedDetail.reviewedAt).toLocaleString(
                          "vi-VN"
                        )
                      : "N/A"}
                  </div>
                  {selectedDetail.reviewNotes && (
                    <div className="mt-1">
                      Ghi chú / Lý do:{" "}
                      <em>&quot;{selectedDetail.reviewNotes}&quot;</em>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
              Chọn một hồ sơ ở cột bên trái để xem chi tiết và thẩm định.
            </div>
          )}
        </div>
      </div>

      {/* Reject Reason Modal */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Nhập lý do từ chối hồ sơ
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Lý do này sẽ được ghi vào nhật ký kiểm toán và gửi thông báo trực
              tiếp đến đối tác.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ví dụ: Chứng cứ ảnh chụp bị mờ, không đủ cơ sở xác thực URL..."
              className="mt-3 w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleReject}
                disabled={isSubmittingDecision}
                className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                Xác nhận từ chối
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
