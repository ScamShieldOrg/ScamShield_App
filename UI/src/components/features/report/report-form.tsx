"use client"

import {
  detectReportThreatType,
  getReportTargetTypeWarning,
  reportTargetLabels,
} from "@/features/report/utils/report-target"
import {
  formatReportPhoneInput,
  isCompleteReportPhone,
} from "@/features/report/utils/report-phone"

import { Combobox } from "@base-ui/react/combobox"
import { Select } from "@base-ui/react/select"
import { dashboardService } from "@/features/dashboard/services/dashboard.service"
import type { DashboardRegionOption } from "@/features/dashboard/types/dashboard.types"
import { Suspense, useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { ReportAttachmentPrivacyNotice } from "./report-privacy-notice"
import { toast } from "react-toastify"
import {
  Phone,
  Globe,
  Bank,
  CaretDown,
  Check,
  Scan,
  Shield,
  MapPin,
} from "@phosphor-icons/react"
import { ReportThreatTypeSelector } from "./report-threat-type-selector"
import { ReportFileUpload } from "./report-file-upload"
import { useReportAttachments } from "@/features/report/hooks/use-report-attachments"
import {
  ScamCategoryItem,
  CreateReportPayload,
} from "@/features/report/types/report.types"
import { getScamCheckResult } from "@/features/check/services/check.service"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { cn } from "@/lib/utils"
import { getReportCategories } from "@/features/report/services/report.service"
import { locateReportProvince } from "@/features/report/services/report-location.service"
import {
  clearReportPrefill,
  extractTrailingDigits,
  parseCheckId,
  peekReportPrefill,
  reportControlClass,
  reportInputClass,
  reportSectionClass,
  threatTypeFromInputType,
  truncateText,
} from "./report-form-helpers"
import {
  ReportConfirmationSection,
  ReportSectionHeading,
} from "./report-confirmation-section"

interface ReportFormProps {
  onSubmit: (payload: CreateReportPayload) => Promise<void>
  isLoading?: boolean
  uploadProgress?: number
}

const optionPositionerClass =
  "z-50 w-[var(--anchor-width)] max-w-[var(--available-width)]"
const optionPopupClass =
  "w-full overflow-hidden rounded-xl border border-black/10 bg-popover py-1 font-sans text-sm text-popover-foreground shadow-[0_12px_36px_rgb(15,23,42,0.14)] dark:border-white/12"
const optionListClass =
  "max-h-[min(16rem,var(--available-height))] overflow-y-auto overscroll-contain"
const optionItemClass =
  "cursor-pointer px-3 py-2.5 text-sm transition-colors outline-none data-[highlighted]:bg-muted data-[selected]:font-semibold"

export function ReportForm(props: ReportFormProps) {
  return (
    <Suspense
      fallback={
        <div className={reportSectionClass}>
          <p role="status" className="text-sm text-muted-foreground">
            Đang chuẩn bị biểu mẫu báo cáo...
          </p>
        </div>
      }
    >
      <ReportFormContent {...props} />
    </Suspense>
  )
}

function ReportFormContent({
  onSubmit,
  isLoading,
  uploadProgress = 0,
}: ReportFormProps) {
  const { theme } = useScamCheckTheme()
  const themedSectionClass = cn(reportSectionClass, theme.surfaceCard)
  const searchParams = useSearchParams()
  const scanIdParam = searchParams.get("scanId")?.trim() ?? ""
  const checkIdParam = searchParams.get("checkId")?.trim() ?? ""

  const [prefillDraft] = useState(() => peekReportPrefill())
  const [selectedThreatType, setSelectedThreatType] = useState(
    () => threatTypeFromInputType(prefillDraft?.inputType)
  )
  const [targetIdentifier, setTargetIdentifier] = useState(
    () => prefillDraft?.targetIdentifier?.trim() ?? ""
  )
  const [targetTouched, setTargetTouched] = useState(false)
  const targetEditedRef = useRef(false)
  const detectedThreatType = selectedThreatType ? null : detectReportThreatType(targetIdentifier)
  const threatType = selectedThreatType ?? detectedThreatType

  const [regions, setRegions] = useState<DashboardRegionOption[]>([])
  const [regionName, setRegionName] = useState("")
  const [regionError, setRegionError] = useState("")
  const [regionRevision, setRegionRevision] = useState(0)
  const regionRef = useRef<HTMLInputElement>(null)
  const regionEditRevision = useRef(0)
  const didAutoLocateRegion = useRef(false)
  const [locatingRegion, setLocatingRegion] = useState(false)
  const [locationError, setLocationError] = useState("")
  const regionCode = regions.find((r) => r.name === regionName)?.code ?? ""

  useEffect(() => {
    let active = true
    void dashboardService
      .getFilters()
      .then((data) => {
        if (!active) return
        setRegions(data.regions)
        setRegionError("")
      })
      .catch(() => {
        if (active) {
          setRegionError("Không thể tải tỉnh/thành. Vui lòng thử lại.")
        }
      })
    return () => {
      active = false
    }
  }, [regionRevision])

  const [categories, setCategories] = useState<ScamCategoryItem[]>([])
  const [categoriesRevision, setCategoriesRevision] = useState(0)
  const [settledCategoriesRevision, setSettledCategoriesRevision] =
    useState(-1)
  const categoriesLoading = settledCategoriesRevision !== categoriesRevision

  useEffect(() => {
    let active = true
    void getReportCategories()
      .then((data) => {
        if (active) setCategories(data)
      })
      .catch(() => {
        if (active) setCategories([])
      })
      .finally(() => {
        if (active) setSettledCategoriesRevision(categoriesRevision)
      })
    return () => {
      active = false
    }
  }, [categoriesRevision])

  const [category, setCategory] = useState("")
  const [description, setDescription] = useState("")
  const attachmentUpload = useReportAttachments()
  const { attachments, error: fileError } = attachmentUpload
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isConfirmed, setIsConfirmed] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false)

  const formRef = useRef<HTMLFormElement>(null)
  const threatGroupRef = useRef<HTMLDivElement>(null)
  const targetRef = useRef<HTMLInputElement>(null)
  const categoryRef = useRef<HTMLButtonElement>(null)
  const descriptionRef = useRef<HTMLTextAreaElement>(null)
  const fileSectionRef = useRef<HTMLDivElement>(null)
  const confirmationRef = useRef<HTMLInputElement>(null)
  const submittingRef = useRef(false)
  const activeRef = useRef(true)
  const prefillConsumedRef = useRef(false)

  const isBusy = Boolean(isLoading || isSubmitting)

  function changeRegion(name: string) {
    regionEditRevision.current += 1
    setLocationError("")
    setRegionName(name)
  }

  const fillProvinceFromLocation = useCallback(async () => {
    setLocatingRegion(true)
    setLocationError("")
    const revision = regionEditRevision.current

    try {
      const region = await locateReportProvince(regions)
      if (!activeRef.current || revision !== regionEditRevision.current) return
      if (region) setRegionName(region.name)
      else setLocationError("Không xác định được tỉnh/thành. Bạn có thể chọn từ danh sách.")
    } catch (error) {
      if (activeRef.current && revision === regionEditRevision.current) {
        const message = error instanceof Error ? error.message : "Không lấy được vị trí."
        setLocationError(`${message} Bạn có thể chọn tỉnh/thành từ danh sách.`)
      }
    } finally {
      if (activeRef.current) setLocatingRegion(false)
    }
  }, [regions])

  useEffect(() => {
    if (
      !regions.length ||
      isBusy ||
      didAutoLocateRegion.current ||
      regionEditRevision.current !== 0
    ) {
      return
    }

    didAutoLocateRegion.current = true
    void fillProvinceFromLocation()
  }, [fillProvinceFromLocation, isBusy, regions.length])
  const typeWarning =
    threatType === "PHONE" && targetIdentifier.trim() && !isCompleteReportPhone(targetIdentifier)
      ? "Nhập 10 chữ số bắt đầu bằng 0, +84 theo sau bởi 9 chữ số (bỏ số 0 đầu), hoặc tổng đài 1800/1900 theo sau bởi 4–6 chữ số."
      : getReportTargetTypeWarning(threatType, targetIdentifier)
  const showTypeWarning = (targetTouched || hasAttemptedSubmit) && typeWarning
  const isComplete = Boolean(
    threatType &&
    targetIdentifier.trim() &&
    !typeWarning &&
    category.trim() &&
    regionCode &&
    description.trim() &&
    attachments.length > 0 &&
    isConfirmed
  )
  const threatTypeMissing = hasAttemptedSubmit && !threatType
  const targetMissing = hasAttemptedSubmit && !targetIdentifier.trim()
  const categoryMissing = hasAttemptedSubmit && !category.trim()
  const descriptionMissing = hasAttemptedSubmit && !description.trim()
  const confirmationMissing = hasAttemptedSubmit && !isConfirmed

  useEffect(() => {
    if (prefillDraft) {
      prefillConsumedRef.current = true
      clearReportPrefill()
    }
    if (prefillConsumedRef.current) return
    if (!scanIdParam) return

    const scanId = scanIdParam
    let cancelled = false

    const loadPrefill = async () => {
      const checkId = parseCheckId(
        checkIdParam || extractTrailingDigits(scanId)
      )
      if (!checkId) return

      try {
        const result = await getScamCheckResult(checkId)
        if (cancelled) return
        const matchedValue = result.matchedIndicator?.value?.trim()
        if (!targetEditedRef.current) {
          setSelectedThreatType(threatTypeFromInputType(result.inputType))
          if (matchedValue) setTargetIdentifier(matchedValue)
        }
        const summary =
          result.aiDetails?.verdict.summary?.trim() ||
          result.explanation?.trim()
        if (summary) setDescription(truncateText(summary, 300))
      } catch {
        // Expired session or deleted check: leave form empty intentionally.
      }
    }

    void loadPrefill()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkIdParam, scanIdParam])

  useEffect(() => {
    activeRef.current = true
    return () => {
      activeRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!isSuccess) return
    const timer = setTimeout(() => setIsSuccess(false), 4000)
    return () => clearTimeout(timer)
  }, [isSuccess])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || isLoading) return
    setIsSuccess(false)
    setSubmitError(null)
    if (typeWarning) {
      setHasAttemptedSubmit(true)
      setTargetTouched(true)
      targetRef.current?.focus()
      return
    }
    if (attachmentUpload.editingId) {
      toast.info("Hãy xác nhận hoặc hủy phần chỉnh sửa ảnh đang mở.", { toastId: "report-evidence-editor-open" })
      return
    }
    if (!isComplete || !threatType) {
      setHasAttemptedSubmit(true)
      toast.warn(
        !threatType ||
          !targetIdentifier.trim() ||
          !category.trim() ||
          !regionCode ||
          !description.trim()
          ? "Vui lòng nhập đầy đủ các trường thông tin bắt buộc."
          : attachments.length === 0
            ? "Vui lòng đính kèm ít nhất một tệp minh chứng."
            : "Vui lòng xác nhận thông tin cung cấp là trung thực.",
        { toastId: "report-required-fields" }
      )
      const firstMissing = !targetIdentifier.trim()
        ? targetRef.current
        : !threatType
          ? threatGroupRef.current?.querySelector<HTMLButtonElement>("button")
          : !regionCode
            ? regionRef.current
            : !category.trim()
              ? categoryRef.current
              : !description.trim()
                ? descriptionRef.current
                : attachments.length === 0
                  ? fileSectionRef.current?.querySelector<HTMLButtonElement>(
                    "button"
                  )
                  : confirmationRef.current

      firstMissing?.focus({ preventScroll: true })
      firstMissing?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "center",
      })
      return
    }

    submittingRef.current = true
    setIsSubmitting(true)
    setSubmitError(null)
    setIsSuccess(false)

    try {
      await onSubmit({
        threatType,
        targetIdentifier:
          threatType === "PHONE"
            ? targetIdentifier.replace(/[\s.()-]/g, "")
            : targetIdentifier.trim(),
        category,
        description: description.trim(),
        regionCode,
        attachments: attachments.map((item) => item.file),
        originalImages: attachments.flatMap((item, index) =>
          item.file === item.originalFile ? [] : [{ index, file: item.originalFile }]
        ),
        isConfirmed,
      })

      if (!activeRef.current) return
      setSelectedThreatType(null)
      setTargetIdentifier("")
      setTargetTouched(false)
      setCategory("")
      changeRegion("")
      setDescription("")
      attachmentUpload.clear()
      setIsConfirmed(false)
      setHasAttemptedSubmit(false)
      setIsSuccess(true)
    } catch (error) {
      if (activeRef.current) {
        setSubmitError(
          error instanceof Error
            ? error.message
            : "Không thể gửi báo cáo. Vui lòng thử lại."
        )
      }
    } finally {
      submittingRef.current = false
      if (activeRef.current) setIsSubmitting(false)
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      aria-busy={isBusy}
      className="min-w-0"
    >
      <fieldset disabled={isBusy} className="min-w-0 space-y-4">
        <section id="report-target" tabIndex={-1} aria-labelledby="report-target-heading" ref={threatGroupRef} className={themedSectionClass}>
          <ReportSectionHeading number={1} id="report-target-heading">Đối tượng báo cáo</ReportSectionHeading>
          <div className="space-y-1.5 font-sans">
            <div className="flex items-center justify-between">
              <label
                htmlFor="report-target-identifier"
                className="block text-sm font-semibold text-foreground"
              >
                Đối tượng bị báo cáo <span className="text-[#BA1A1A]">*</span>
              </label>
            </div>
            <div className="relative">
              <div className="absolute top-1/2 left-3.5 -translate-y-1/2 text-[#45464D] dark:text-muted-foreground">
                {!threatType && <Shield size={16} weight="bold" />}
                {threatType === "PHONE" && <Phone size={16} weight="bold" />}
                {threatType === "WEBSITE" && (
                  <Globe size={16} weight="bold" />
                )}
                {threatType === "BANK_ACCOUNT" && (
                  <Bank size={16} weight="bold" />
                )}
              </div>
              <input
                ref={targetRef}
                id="report-target-identifier"
                type="text"
                inputMode={selectedThreatType === "PHONE" ? "tel" : undefined}
                required
                aria-invalid={targetMissing || Boolean(showTypeWarning)}
                aria-describedby={
                  targetMissing
                    ? "report-target-error"
                    : showTypeWarning
                      ? "report-target-type-warning"
                      : undefined
                }
                value={targetIdentifier}
                onChange={(e) => {
                  targetEditedRef.current = true
                  setTargetIdentifier(e.target.value)
                }}
                onBlur={() => {
                  setTargetTouched(true)
                  if (threatType === "PHONE") {
                    setTargetIdentifier(formatReportPhoneInput(targetIdentifier))
                  }
                }}
                placeholder={
                  !threatType
                    ? "Nhập số điện thoại, website hoặc tài khoản ngân hàng"
                    : threatType === "PHONE"
                      ? "VD: 0912 345 678 hoặc +84 912 345 678"
                      : threatType === "WEBSITE"
                        ? "Nhập URL website giả mạo..."
                        : "Nhập số tài khoản ngân hàng thụ hưởng..."
                }
                className={`${reportInputClass} pr-36 disabled:cursor-not-allowed disabled:opacity-70`}
              />
              <div className="absolute inset-y-0 right-2 flex items-center">
                {selectedThreatType ? (
                  <button
                    type="button"
                    onClick={() => {
                      targetEditedRef.current = true
                      setSelectedThreatType(null)
                      targetRef.current?.focus()
                    }}
                    className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-2 text-xs font-semibold whitespace-nowrap text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Scan aria-hidden="true" size={14} />
                    Tự nhận diện
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-sky-100 px-2 py-1.5 text-xs font-semibold whitespace-nowrap text-sky-900 dark:bg-sky-950 dark:text-sky-200">
                    <Scan aria-hidden="true" size={14} />
                    Tự nhận diện
                  </span>
                )}
              </div>
              <span role="status" className="sr-only">
                {detectedThreatType && `Đã nhận diện ${reportTargetLabels[detectedThreatType]}.`}
              </span>
            </div>
            {showTypeWarning && (
              <p
                id="report-target-type-warning"
                role="alert"
                className="text-xs text-destructive"
              >
                {showTypeWarning}
              </p>
            )}
            {targetMissing && (
              <p
                id="report-target-error"
                className="text-xs text-destructive"
              >
                Vui lòng nhập số điện thoại, URL hoặc tài khoản cần báo cáo.
              </p>
            )}
          </div>
          <ReportThreatTypeSelector
            selectedType={threatType}
            onSelect={(type) => {
              targetEditedRef.current = true
              setSelectedThreatType(type)
            }}
            invalid={threatTypeMissing}
          />
          {threatTypeMissing && (
            <p
              id="report-threat-type-error"
              className="text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              Vui lòng chọn loại đối tượng báo cáo.
            </p>
          )}
        </section>

        <section id="report-evidence" tabIndex={-1} aria-labelledby="report-evidence-heading" className={themedSectionClass}>
          <ReportSectionHeading number={2} id="report-evidence-heading">Thông tin và minh chứng</ReportSectionHeading>

          <div className="grid grid-cols-1 items-start gap-4 font-sans md:grid-cols-2">

            {/* Province selector */}
            <div className="space-y-1.5">
              <label
                htmlFor="report-region"
                className="block text-sm font-semibold text-foreground"
              >
                Tỉnh/thành của bạn{" "}
                <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <Combobox.Root
                items={regions.map((r) => r.name)}
                value={regionCode ? regionName : null}
                inputValue={regionName}
                onInputValueChange={changeRegion}
                onValueChange={(value) => changeRegion(value ?? "")}
                disabled={isBusy || regions.length === 0}
              >
                <div className="relative">
                  <MapPin
                    size={16}
                    weight="bold"
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
                  />
                  <Combobox.Input
                    ref={regionRef}
                    id="report-region"
                    required
                    autoComplete="off"
                    placeholder="Nhập tên tỉnh/thành..."
                    aria-invalid={hasAttemptedSubmit && !regionCode}
                    aria-describedby={hasAttemptedSubmit && !regionCode ? "report-region-error" : undefined}
                    className={reportInputClass}
                  />
                </div>
                <Combobox.Portal>
                  <Combobox.Positioner
                    anchor={regionRef}
                    align="start"
                    sideOffset={6}
                    className={optionPositionerClass}
                  >
                    <Combobox.Popup className={optionPopupClass}>
                      <Combobox.Empty className="px-3 py-3 text-xs text-muted-foreground">
                        Không tìm thấy tỉnh/thành phù hợp.
                      </Combobox.Empty>
                      <Combobox.List className={optionListClass}>
                        {(name: string) => (
                          <Combobox.Item
                            key={name}
                            value={name}
                            className={optionItemClass}
                          >
                            {name}
                          </Combobox.Item>
                        )}
                      </Combobox.List>
                    </Combobox.Popup>
                  </Combobox.Positioner>
                </Combobox.Portal>
              </Combobox.Root>
              {locatingRegion && (
                <p role="status" className="text-sm text-muted-foreground">
                  Đang chờ vị trí từ trình duyệt…
                </p>
              )}
              {locationError && (
                <p role="status" className="text-sm text-muted-foreground">
                  {locationError}
                </p>
              )}
              {hasAttemptedSubmit && !regionCode && (
                <p id="report-region-error" role="alert" className="text-sm text-destructive">
                  Vui lòng chọn một tỉnh/thành trong danh sách.
                </p>
              )}
              {regionError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {regionError}{" "}
                  <button
                    type="button"
                    onClick={() => setRegionRevision((v) => v + 1)}
                    className="cursor-pointer font-semibold underline underline-offset-2"
                  >
                    Tải lại danh sách
                  </button>
                </p>
              )}
            </div>

            {/* Category select */}
            <div className="space-y-1.5">
              <label
                htmlFor="report-category"
                className="block text-sm font-semibold text-foreground"
              >
                Danh mục thủ đoạn{" "}
                <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <Select.Root
                items={categories.map(({ code, name }) => ({
                  value: code,
                  label: name,
                }))}
                value={category || null}
                onValueChange={(value) => setCategory(value ?? "")}
                disabled={
                  isBusy || categoriesLoading || categories.length === 0
                }
                required
                modal={false}
              >
                <Select.Trigger
                  ref={categoryRef}
                  id="report-category"
                  type="button"
                  aria-invalid={categoryMissing}
                  aria-describedby={
                    categoryMissing ? "report-category-error" : undefined
                  }
                  className={cn(
                    reportControlClass,
                    "flex min-h-11 items-center justify-between gap-3 px-3 py-2.5 text-left data-[popup-open]:border-ring"
                  )}
                >
                  <Select.Value
                    placeholder={
                      categoriesLoading ? "Đang tải danh mục..." : "Chọn thủ đoạn"
                    }
                    className="min-w-0 data-[placeholder]:text-muted-foreground"
                  />
                  <Select.Icon className="shrink-0 text-muted-foreground">
                    <CaretDown size={16} weight="bold" aria-hidden="true" />
                  </Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                  <Select.Positioner
                    align="start"
                    alignItemWithTrigger={false}
                    sideOffset={6}
                    className={optionPositionerClass}
                  >
                    <Select.Popup className={optionPopupClass}>
                      <Select.List className={optionListClass}>
                        {categories.map((item) => (
                          <Select.Item
                            key={item.id}
                            value={item.code}
                            className={cn(
                              optionItemClass,
                              "flex items-center justify-between gap-3"
                            )}
                          >
                            <Select.ItemText>{item.name}</Select.ItemText>
                            <Select.ItemIndicator className="shrink-0 text-primary">
                              <Check size={16} weight="bold" aria-hidden="true" />
                            </Select.ItemIndicator>
                          </Select.Item>
                        ))}
                      </Select.List>
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
              {!categoriesLoading && categories.length === 0 && (
                <p
                  className="text-xs font-medium text-rose-700 dark:text-rose-300"
                  role="alert"
                >
                  Không tải được danh mục hoạt động.{" "}
                  <button
                    type="button"
                    onClick={() => setCategoriesRevision((v) => v + 1)}
                    className="cursor-pointer font-semibold underline underline-offset-2"
                  >
                    Thử lại
                  </button>
                </p>
              )}
              {categoryMissing && (
                <p
                  id="report-category-error"
                  className="text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  Vui lòng chọn danh mục thủ đoạn.
                </p>
              )}
            </div>
          </div>

          {/* Description Textarea */}
          <div className="space-y-1.5 font-sans">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <label
                htmlFor="report-description"
                className="text-sm font-semibold text-foreground"
              >
                Mô tả ngắn gọn hành vi{" "}
                <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {description.length}/2000 ký tự
              </span>
            </div>
            <textarea
              ref={descriptionRef}
              id="report-description"
              maxLength={2000}
              rows={4}
              required
              aria-invalid={descriptionMissing}
              aria-describedby={
                descriptionMissing ? "report-description-error" : undefined
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Đối tượng đã tiếp cận bạn bằng cách nào và yêu cầu bạn làm gì?"
              className={`${reportControlClass} min-h-28 resize-y p-3 leading-relaxed`}
            />
            {descriptionMissing && (
              <p
                id="report-description-error"
                className="text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                Vui lòng mô tả ngắn gọn hành vi cần báo cáo.
              </p>
            )}
          </div>

          {/* Evidence Attachments Upload Zone */}
          <div ref={fileSectionRef} className="space-y-3 border-t border-border pt-4">
            <ReportFileUpload
              attachments={attachments}
              disabled={isBusy}
              error={
                fileError ||
                (hasAttemptedSubmit && attachments.length === 0
                  ? "Vui lòng đính kèm ít nhất một tệp minh chứng."
                  : null)
              }
              onAdd={fileList => {
                if (!submittingRef.current) attachmentUpload.add(fileList)
              }}
              onRemove={attachmentUpload.remove}
              onReview={attachmentUpload.markReviewed}
              editingId={attachmentUpload.editingId}
              onEdit={attachmentUpload.setEditingId}
            />
            <ReportAttachmentPrivacyNotice />
          </div>
        </section>

        <ReportConfirmationSection
          sectionClassName={themedSectionClass}
          confirmationRef={confirmationRef}
          confirmationMissing={confirmationMissing}
          isConfirmed={isConfirmed}
          onConfirmChange={setIsConfirmed}
          submitError={submitError}
          isBusy={isBusy}
          isSuccess={isSuccess}
          hasAttachments={attachments.length > 0}
          uploadProgress={uploadProgress}
        />
      </fieldset>
    </form>
  )
}
