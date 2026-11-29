"use client"
import { useCallback, useId } from "react"
import { getIncidentPartnerSuggestions } from "@/features/partner/services/partner-incident.service"
import { useIncidentResource } from "@/features/partner/hooks/use-incident-resource"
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
  const contextKey = JSON.stringify(suggestionContext)
  const load = useCallback(
    () =>
      getIncidentPartnerSuggestions(
        JSON.parse(contextKey) as PartnerSuggestionContext
      ),
    [contextKey]
  )
  const { data, error, retry } = useIncidentResource(contextKey, load)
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
            Đang phân tích nội dung để tìm đối tác liên quan…
          </p>
        )}
        {error && <IncidentError message={error} retry={retry} />}
        {data?.length === 0 && (
          <p role="status" className="rounded-lg bg-muted p-3 text-sm">
            Chưa tìm thấy đối tác đã xác minh phù hợp với nội dung hồ sơ. Có thể
            để không liên kết đối tác.
          </p>
        )}
        {data?.map((partner) => (
          <label
            key={partner.id}
            className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${value.impersonatedPartnerId === partner.id ? "border-primary bg-primary/5" : "border-border bg-background"}`}
          >
            <input
              className="mt-1 size-4 shrink-0 accent-primary"
              type="radio"
              name={`${id}-partner`}
              value={partner.id}
              checked={value.impersonatedPartnerId === partner.id}
              onChange={() =>
                onChange({ ...value, impersonatedPartnerId: partner.id })
              }
            />
            <span className="min-w-0">
              <span className="block font-semibold break-words">
                {partner.name}
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">
                {partner.reasons.join(" · ")}
              </span>
            </span>
          </label>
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
