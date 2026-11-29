"use client"

import { useId } from "react"
import {
  Buildings,
  CaretDown,
  Eye,
  Info,
  LinkBreak,
  MagnifyingGlass,
  Sparkle,
  WarningCircle,
} from "@phosphor-icons/react"
import { usePartnerSuggestions } from "@/features/partner/hooks/use-partner-suggestions"
import type {
  IncidentPublication,
  PartnerSuggestionContext,
} from "@/features/partner/types/partner-incident.types"
import {
  incidentInput,
  IncidentError,
} from "@/components/features/partner/incident-ui"
import { cn } from "@/lib/utils"

export function IncidentPublicationFields({
  value,
  suggestionContext,
  currentPartnerName,
  onChange,
  disabled = false,
}: {
  suggestionContext: PartnerSuggestionContext
  currentPartnerName?: string | null
  value: IncidentPublication
  onChange: (value: IncidentPublication) => void
  disabled?: boolean
}) {
  const id = useId()
  const { data, error, retry, notice } =
    usePartnerSuggestions(suggestionContext)
  const showPublicationFields = Boolean(value.impersonatedPartnerId)

  const hasSuggestions = Boolean(data && data.length > 0)
  const isUnlistedSelectedPartner = Boolean(
    value.impersonatedPartnerId &&
    !data?.some((partner) => partner.id === value.impersonatedPartnerId)
  )

  return (
    <fieldset
      disabled={disabled}
      className="min-w-0 space-y-4 rounded-xl border border-border/80 bg-muted/20 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/70 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Buildings size={16} weight="duotone" aria-hidden="true" />
          </div>
          <div>
            <legend className="text-sm font-bold tracking-[-0.01em] text-foreground">
              Thương hiệu bị mạo danh &amp; nội dung công khai
            </legend>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Liên kết đối tác nếu hồ sơ có dấu hiệu mạo danh thương hiệu đã xác
              minh.
            </p>
          </div>
        </div>
        {hasSuggestions && (
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-xs font-semibold text-sky-800 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-200">
            <Sparkle size={12} weight="fill" aria-hidden="true" />
            {data!.length} gợi ý khớp
          </span>
        )}
      </div>

      <fieldset className="space-y-2.5" aria-busy={!data && !error}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <legend className="text-xs font-bold tracking-wide text-foreground uppercase">
            Gợi ý đối tác liên quan
          </legend>
          <span className="text-xs text-muted-foreground">
            Cần đối chiếu bằng chứng trước khi xác nhận
          </span>
        </div>

        {!data && !error && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-background px-3.5 py-3 text-sm text-muted-foreground"
          >
            <MagnifyingGlass
              size={16}
              className="shrink-0 animate-pulse text-primary"
              aria-hidden="true"
            />
            <span>
              {notice || "Đang phân tích nội dung để tìm đối tác liên quan…"}
            </span>
          </div>
        )}

        {data && notice && (
          <p
            role="status"
            className="flex items-center gap-1.5 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground"
          >
            <Info size={14} className="shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </p>
        )}

        {error && <IncidentError message={error} retry={retry} />}

        {data?.length === 0 && (
          <p
            role="status"
            className="rounded-lg border border-dashed border-border bg-background/80 p-3 text-xs leading-relaxed text-muted-foreground"
          >
            Chưa tìm thấy đối tác đã xác minh phù hợp với nội dung hồ sơ. Có thể
            chọn <strong className="text-foreground">Không liên kết đối tác</strong>.
          </p>
        )}

        <div className="space-y-2.5">
          {data?.map((partner) => {
            const isSelected = value.impersonatedPartnerId === partner.id
            return (
              <div
                key={partner.id}
                className={cn(
                  "min-w-0 rounded-xl border transition-colors",
                  isSelected
                    ? "border-primary/60 bg-background ring-2 ring-primary/15"
                    : "border-border bg-background hover:border-foreground/25"
                )}
              >
                <label className="flex cursor-pointer items-start gap-3 p-3.5">
                  <input
                    className="mt-1 size-4 shrink-0 accent-primary"
                    type="radio"
                    name={`${id}-partner`}
                    value={partner.id}
                    checked={isSelected}
                    onChange={() =>
                      onChange({ ...value, impersonatedPartnerId: partner.id })
                    }
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold break-words text-foreground">
                        {partner.name}
                      </span>
                      {isSelected && (
                        <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/20 dark:text-emerald-200">
                          Đang chọn liên kết
                        </span>
                      )}
                    </div>
                    {partner.reasons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {partner.reasons.map((reason) => (
                          <span
                            key={reason}
                            className="inline-flex items-center rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200"
                          >
                            {reason}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </label>

                {Boolean(partner.matchSources?.length) && (
                  <details className="group border-t border-border/70">
                    <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                      <span className="flex items-center gap-1.5">
                        <MagnifyingGlass size={14} aria-hidden="true" />
                        <span>
                          Vì sao gợi ý đối tác này? (
                          {partner.matchSources!.length} nguồn khớp)
                        </span>
                      </span>
                      <CaretDown
                        size={14}
                        aria-hidden="true"
                        className="shrink-0 transition-transform duration-150 group-open:rotate-180"
                      />
                    </summary>

                    <div className="space-y-3 border-t border-border/60 bg-muted/25 p-3.5">
                      <p className="flex items-start gap-2 rounded-lg border border-border/70 bg-background/80 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                        <Info
                          size={14}
                          className="mt-0.5 shrink-0 text-sky-600 dark:text-sky-400"
                          aria-hidden="true"
                        />
                        <span>
                          Đối chiếu nội dung dưới đây với hồ sơ đối tác. Việc
                          nhắc đến thương hiệu không tự động xác nhận hành vi
                          mạo danh.
                        </span>
                      </p>

                      <ul className="space-y-2.5">
                        {partner.matchSources!.map((source, index) => (
                          <li
                            key={`${source.sourceType}:${source.evidenceId ?? index}`}
                            className="min-w-0 space-y-2 rounded-lg border border-border bg-background p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold break-words text-foreground">
                                {source.sourceLabel}
                              </span>
                            </div>

                            {source.reasons.length > 0 && (
                              <ul className="flex flex-wrap gap-1.5">
                                {source.reasons.map((reason) => (
                                  <li
                                    key={reason}
                                    className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground/85"
                                  >
                                    {reason}
                                  </li>
                                ))}
                              </ul>
                            )}

                            <blockquote
                              className="max-h-48 overflow-y-auto rounded-md border border-border/60 border-l-3 border-l-primary/60 bg-muted/35 px-3 py-2 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground"
                              tabIndex={0}
                              aria-label={`Nội dung đối chiếu: ${source.sourceLabel}`}
                            >
                              {source.sourceText}
                            </blockquote>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </details>
                )}
              </div>
            )
          })}

          {isUnlistedSelectedPartner && (
            <label className="flex items-start gap-3 rounded-xl border border-primary/60 bg-background p-3.5 text-sm ring-2 ring-primary/15">
              <input
                type="radio"
                name={`${id}-partner`}
                className="mt-1 size-4 shrink-0 accent-primary"
                checked
                readOnly
              />
              <span className="min-w-0 space-y-0.5">
                <span className="block font-bold text-foreground">
                  {currentPartnerName ||
                    `Đối tác đã chọn #${value.impersonatedPartnerId}`}
                </span>
                <span className="block text-xs text-muted-foreground">
                  Liên kết đang được giữ lại; chưa có gợi ý khớp nội dung cho
                  đối tác này.
                </span>
              </span>
            </label>
          )}

          <label
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm transition-colors",
              !value.impersonatedPartnerId
                ? "border-foreground/30 bg-background font-medium text-foreground"
                : "border-border bg-background/60 text-muted-foreground hover:border-foreground/20 hover:text-foreground"
            )}
          >
            <input
              type="radio"
              name={`${id}-partner`}
              className="size-4 shrink-0 accent-primary"
              checked={!value.impersonatedPartnerId}
              onChange={() =>
                onChange({ ...value, impersonatedPartnerId: undefined })
              }
            />
            <LinkBreak size={15} className="shrink-0" aria-hidden="true" />
            <span>Không liên kết đối tác</span>
          </label>
        </div>
      </fieldset>

      {showPublicationFields && (
        <div className="space-y-4 rounded-xl border border-sky-500/30 bg-background p-4">
          <div className="flex items-start gap-2.5 border-b border-border/70 pb-3">
            <Eye
              size={16}
              weight="duotone"
              className="mt-0.5 shrink-0 text-sky-700 dark:text-sky-300"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-xs font-bold tracking-wide text-foreground uppercase">
                Nội dung hiển thị công khai khi liên kết đối tác
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Thông tin bên dưới sẽ được công khai cùng cảnh báo mạo danh.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label
                className="font-semibold text-foreground"
                htmlFor={`${id}-reason`}
              >
                Lý do xét duyệt được công khai{" "}
                <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <span className="font-medium text-muted-foreground tabular-nums">
                {value.publicReason.length}/255
              </span>
            </div>
            <textarea
              id={`${id}-reason`}
              rows={2}
              className={`${incidentInput} w-full leading-relaxed`}
              required={Boolean(value.impersonatedPartnerId)}
              maxLength={255}
              placeholder="Ví dụ: Tên miền giả mạo thương hiệu đối tác, có dấu hiệu lừa đảo..."
              value={value.publicReason}
              onChange={(e) =>
                onChange({ ...value, publicReason: e.target.value })
              }
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label
                className="font-semibold text-foreground"
                htmlFor={`${id}-evidence`}
              >
                Tóm tắt bằng chứng đã loại bỏ thông tin nhạy cảm{" "}
                <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <span className="font-medium text-muted-foreground tabular-nums">
                {value.publicEvidenceSummary.length.toLocaleString("vi-VN")}/4.000
              </span>
            </div>
            <textarea
              id={`${id}-evidence`}
              className={`${incidentInput} min-h-28 w-full leading-relaxed`}
              required={Boolean(value.impersonatedPartnerId)}
              maxLength={4000}
              placeholder="Tóm tắt hành vi và dấu hiệu vi phạm đã được ẩn thông tin cá nhân..."
              value={value.publicEvidenceSummary}
              onChange={(e) =>
                onChange({ ...value, publicEvidenceSummary: e.target.value })
              }
            />
          </div>

          <p className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-100">
            <WarningCircle
              size={15}
              weight="fill"
              className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <span>
              Không đưa thông tin người báo cáo, ghi chú nội bộ, thông tin liên
              hệ cá nhân hoặc nội dung OCR thô vào phần công khai.
            </span>
          </p>
        </div>
      )}
    </fieldset>
  )
}
