"use client"
import { useId } from "react"
import { usePartnerSuggestions } from "@/features/partner/hooks/use-partner-suggestions"
import type {
  IncidentPublication,
  PartnerSuggestionContext,
} from "@/features/partner/types/partner-incident.types"
import {
  incidentInput,
  IncidentError,
} from "@/components/features/partner/incident-ui"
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
  const { data, error, retry, notice } = usePartnerSuggestions(suggestionContext)
  const showPublicationFields = Boolean(value.impersonatedPartnerId)
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3 rounded-lg border border-border p-4"
    >
      <legend className="px-2 text-sm font-bold">
        Thương hiệu bị mạo danh và nội dung công khai
      </legend>
      <fieldset className="space-y-3" aria-busy={!data && !error}>
        <legend className="mb-2 text-sm font-semibold">
          Gợi ý đối tác liên quan
        </legend>
        <p className="text-xs text-muted-foreground">
          Gợi ý dựa trên nội dung hồ sơ. Hãy đối chiếu bằng chứng trước khi xác
          nhận thương hiệu bị mạo danh.
        </p>
        {!data && !error && (
          <p role="status" className="text-sm text-muted-foreground">
            {notice || "Đang phân tích nội dung để tìm đối tác liên quan…"}
          </p>
        )}
        {data && notice && <p role="status" className="text-xs text-muted-foreground">{notice}</p>}
        {error && <IncidentError message={error} retry={retry} />}
        {data?.length === 0 && (
          <p role="status" className="rounded-lg bg-muted p-3 text-sm">
            Chưa tìm thấy đối tác đã xác minh phù hợp với nội dung hồ sơ. Có thể
            để không liên kết đối tác.
          </p>
        )}
        {data?.map((partner) => (
          <div
            key={partner.id}
            className={`min-w-0 rounded-lg border p-3 text-sm ${value.impersonatedPartnerId === partner.id ? "border-primary bg-primary/5" : "border-border bg-background"}`}
          >
            <label className="flex cursor-pointer items-start gap-3">
              <input
                className="mt-1 size-4 shrink-0 accent-primary"
                type="radio"
                name={`${id}-partner`}
                value={partner.id}
                checked={value.impersonatedPartnerId === partner.id}
                onChange={() => onChange({ ...value, impersonatedPartnerId: partner.id })}
              />
              <span className="min-w-0">
                <span className="block font-semibold break-words">{partner.name}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {partner.reasons.join(" · ")}
                </span>
              </span>
            </label>
            {Boolean(partner.matchSources?.length) && (
              <details className="mt-3 border-t border-border pt-3">
                <summary className="min-h-9 cursor-pointer rounded text-xs font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  Vì sao gợi ý đối tác này? ({partner.matchSources!.length} nguồn khớp)
                </summary>
                <p className="mt-1 text-xs text-muted-foreground">
                  Đối chiếu nội dung dưới đây với hồ sơ đối tác. Việc nhắc đến thương hiệu không xác nhận hành vi mạo danh.
                </p>
                <ul className="mt-3 space-y-3">
                  {partner.matchSources!.map((source, index) => (
                    <li key={`${source.sourceType}:${source.evidenceId ?? index}`} className="min-w-0 space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                      <p className="text-xs font-semibold break-words">{source.sourceLabel}</p>
                      <ul className="list-inside list-disc text-xs text-muted-foreground">
                        {source.reasons.map(reason => <li key={reason}>{reason}</li>)}
                      </ul>
                      <blockquote className="max-h-48 overflow-y-auto border-l-2 border-primary/40 pl-3 text-xs leading-relaxed break-words whitespace-pre-wrap" tabIndex={0} aria-label={`Nội dung đối chiếu: ${source.sourceLabel}`}>
                        {source.sourceText}
                      </blockquote>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ))}
        {value.impersonatedPartnerId &&
          !data?.some(
            (partner) => partner.id === value.impersonatedPartnerId
          ) && (
            <label className="flex items-start gap-3 rounded-lg border border-primary p-3 text-sm">
              <input
                type="radio"
                name={`${id}-partner`}
                className="mt-1 size-4 accent-primary"
                checked
                readOnly
              />
              <span>
                <span className="block font-semibold">
                  {currentPartnerName ||
                    `Đối tác đã chọn #${value.impersonatedPartnerId}`}
                </span>
                <span className="text-xs text-muted-foreground">
                  Liên kết đang được giữ lại; chưa có gợi ý khớp nội dung cho
                  đối tác này.
                </span>
              </span>
            </label>
          )}
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 text-sm">
          <input
            type="radio"
            name={`${id}-partner`}
            className="size-4 accent-primary"
            checked={!value.impersonatedPartnerId}
            onChange={() =>
              onChange({ ...value, impersonatedPartnerId: undefined })
            }
          />
          Không liên kết đối tác
        </label>
      </fieldset>
      {showPublicationFields && (
        <>
          <label className="block text-sm" htmlFor={`${id}-reason`}>
            Lý do xét duyệt được công khai
          </label>
          <textarea
            id={`${id}-reason`}
            className={`${incidentInput} w-full`}
            required={Boolean(value.impersonatedPartnerId)}
            maxLength={255}
            value={value.publicReason}
            onChange={(e) =>
              onChange({ ...value, publicReason: e.target.value })
            }
          />
          <label className="block text-sm" htmlFor={`${id}-evidence`}>
            Tóm tắt bằng chứng đã loại bỏ thông tin nhạy cảm
          </label>
          <textarea
            id={`${id}-evidence`}
            className={`${incidentInput} min-h-28 w-full`}
            required={Boolean(value.impersonatedPartnerId)}
            maxLength={4000}
            value={value.publicEvidenceSummary}
            onChange={(e) =>
              onChange({ ...value, publicEvidenceSummary: e.target.value })
            }
          />
          <p className="text-xs text-muted-foreground">
            Không đưa thông tin người báo cáo, ghi chú nội bộ, thông tin liên hệ
            cá nhân hoặc nội dung OCR vào phần công khai.
          </p>
        </>
      )}
    </fieldset>
  )
}
