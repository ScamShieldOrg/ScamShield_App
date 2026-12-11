"use client"

import React, { useRef } from "react"
import {
  UploadSimple,
  Trash,
  FilePdf,
  FileImage,
  ShieldCheck,
} from "@phosphor-icons/react"
import type { DisputeIndicatorType } from "@/features/dispute/types/dispute.types"
import {
  disputeEvidenceFile,
  type DisputeAttachment,
} from "@/features/dispute/utils/dispute-evidence"
import { EvidenceImageEditor } from "@/components/features/report/evidence-image-editor"

interface DisputeEvidenceSectionProps {
  indicatorType: DisputeIndicatorType
  indicatorLabel: string
  attachments: DisputeAttachment[]
  protectedPhone: string
  editingFile: File | null
  onEditFile: (file: File | null) => void
  onRedactFile: (original: File, redacted: File) => void
  busy: boolean
  onEvidenceDescriptionChange?: (index: number, description: string) => void
  maxFiles: number
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  onRemoveFile: (index: number) => void
  formatFileSize: (bytes: number) => string
}

export function DisputeEvidenceSection({
  indicatorType,
  indicatorLabel,
  attachments,
  protectedPhone,
  editingFile,
  onEditFile,
  onRedactFile,
  busy,
  onEvidenceDescriptionChange,
  maxFiles,
  onFileChange,
  onRemoveFile,
  formatFileSize,
}: DisputeEvidenceSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const editingAttachment = attachments.find(({ file }) => file === editingFile)
  const savedRedaction =
    editingAttachment?.redaction &&
    disputeEvidenceFile(editingAttachment, protectedPhone)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
            4
          </span>
          <h3 className="text-sm font-bold tracking-wider text-slate-900 uppercase dark:text-white">
            Tài Liệu Chứng Minh Chính Chủ
          </h3>
        </div>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Đã chọn:{" "}
          <strong className="text-slate-900 dark:text-white">
            {attachments.length}
          </strong>
          /{maxFiles} tệp
        </span>
      </div>

      {/* Data Masking & Privacy Policy Banner according to ND 147/2024 & ND 163/2024 */}
      <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/80 p-4 text-xs dark:border-violet-800/40 dark:bg-violet-950/30">
        <div className="flex items-center gap-1.5 text-xs font-bold text-violet-900 dark:text-violet-200">
          <ShieldCheck
            weight="fill"
            className="shrink-0 text-base text-violet-600 dark:text-violet-400"
          />
          <span>
            Quy định bảo vệ dữ liệu cá nhân & Che mờ thông tin (Nghị định
            147/2024/NĐ-CP & 163/2024/NĐ-CP):
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-violet-800 dark:text-violet-300">
          Nhằm tuân thủ nguyên tắc{" "}
          <strong>Tối thiểu hóa dữ liệu (Data Minimization)</strong>, Quý khách
          vui lòng <strong>chủ động che mờ (mask/redact)</strong> các trường dữ
          liệu định danh cá nhân nhạy cảm trước khi tải lên (gồm:{" "}
          <em>
            Số CCCD/CMND – chỉ để lộ 3–4 số cuối, ngày tháng năm sinh cụ thể,
            ảnh chân dung, địa chỉ nhà chi tiết
          </em>
          ).
        </p>
        <div className="rounded-lg border border-violet-100 bg-white/70 p-2.5 text-[11px] text-violet-700 dark:border-violet-800/30 dark:bg-violet-900/30 dark:text-violet-300/90">
          <strong>Lưu ý đối soát:</strong> Hội đồng thẩm định chỉ đối chiếu{" "}
          <strong>Họ tên chủ thể</strong>,{" "}
          <strong>Số điện thoại/Tên miền</strong> và{" "}
          <strong>Trạng thái xác thực hợp pháp</strong> từ nhà mạng/VNNIC/cơ
          quan quản lý.
        </div>
      </div>

      {/* Dynamic legal evidence recommendation based on indicatorType */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700/60 dark:bg-slate-800/60">
        <div className="mb-1.5 flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
          <span>Hồ sơ pháp lý khuyến nghị đối với {indicatorLabel}:</span>
        </div>
        {indicatorType === "PHONE" && (
          <div className="space-y-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            <p>
              • <strong>Xác thực chính chủ an toàn (Không lộ CCCD)</strong>: Ảnh
              chụp màn hình tin nhắn phản hồi từ tổng đài{" "}
              <strong>TTTB gửi 1414</strong> (đã che mờ số CCCD và ngày sinh;
              chỉ để lộ số thuê bao, họ tên chủ thuê bao và tình trạng xác thực
              thành công từ nhà mạng).
            </p>
            <p>
              • <strong>Ứng dụng nhà mạng chính thức</strong>: Ảnh chụp màn hình
              thông tin thuê bao trên ứng dụng My Viettel, My VNPT, hoặc My
              MobiFone (chế độ bảo mật tự động ẩn một phần thông tin định danh).
            </p>
            <p>
              •{" "}
              <strong>
                Chứng minh không tham gia lừa đảo (Caller ID Spoofing)
              </strong>
              : Hợp đồng thuê bao viễn thông, hoặc bản kê chi tiết cước cuộc gọi
              đi (CDR) từ app nhà mạng để chứng minh số thuê bao không phát sinh
              các cuộc gọi rác / lừa đảo bị tố cáo (bị kẻ xấu làm giả số hiển
              thị).
            </p>
          </div>
        )}
        {indicatorType === "URL" && (
          <div className="space-y-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            <p>
              • <strong>Xác thực kỹ thuật (Ưu tiên – Không cần giấy tờ)</strong>
              : Ảnh chụp cấu hình bản ghi <strong>DNS TXT</strong> của tên miền
              (chứa mã xác thực khiếu nại do chủ sở hữu tự cấu hình), hoặc văn
              bản xác nhận quyền quản trị tên miền từ Registrar.
            </p>
            <p>
              • <strong>Sở hữu tên miền hợp pháp</strong>: Giấy chứng nhận quyền
              sử dụng tên miền từ VNNIC (đối với tên miền <code>.vn</code>) hoặc
              Registrar quốc tế (kèm hóa đơn gia hạn, đã che mờ thông tin cá
              nhân của người đại diện).
            </p>
            <p>
              •{" "}
              <strong>
                Tuân thủ nghĩa vụ thông báo (Nghị định 147/2024/NĐ-CP)
              </strong>
              : Ảnh chụp xác nhận thông báo hoạt động tên miền quốc tế trên Cổng
              thông tin của Bộ Thông tin & Truyền thông (
              <code>thongbaotenmien.vn</code>).
            </p>
            <p>
              • <strong>Tư cách pháp lý tổ chức/doanh nghiệp</strong>: Giấy
              chứng nhận đăng ký kinh doanh (GPKD) hoặc Mã số thuế doanh nghiệp
              (thông tin pháp nhân công khai theo quy định).
            </p>
          </div>
        )}
        {indicatorType === "BANK_ACCOUNT" && (
          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            • Hợp đồng mở tài khoản ngân hàng chính chủ, xác nhận số dư hoặc ảnh
            chụp thẻ/app ngân hàng chính chủ trùng khớp họ tên người nộp (đã che
            mờ số CCCD chi tiết).
          </p>
        )}
        {indicatorType === "BRANDNAME" && (
          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            • Hợp đồng dịch vụ tin nhắn SMS Brandname ký với nhà mạng viễn thông
            hoặc Giấy chứng nhận đăng ký tên định danh do Cục An toàn thông tin
            (Bộ TT&TT) cấp.
          </p>
        )}
      </div>

      {/* Upload Dropzone */}
      <input
        ref={fileInputRef}
        type="file"
        disabled={busy || Boolean(editingFile)}
        multiple
        accept=".pdf,.jpg,.jpeg,.png"
        onChange={(e) => {
          onFileChange(e)
          e.target.value = ""
        }}
        className="hidden"
      />
      <button
        type="button"
        disabled={busy || Boolean(editingFile)}
        onClick={() => fileInputRef.current?.click()}
        className="w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring enabled:cursor-pointer enabled:hover:border-blue-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/40 dark:enabled:hover:border-blue-400"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
          <UploadSimple weight="bold" className="text-2xl" />
        </div>
        <div className="mb-1 text-xs font-bold text-slate-900 dark:text-white">
          Nhấn để chọn tệp hoặc kéo thả tài liệu vào đây
        </div>
        <p className="mx-auto max-w-sm text-[11px] text-slate-500 dark:text-slate-400">
          Hỗ trợ định dạng <strong>PDF, JPG, PNG</strong>. Dung lượng tối đa{" "}
          <strong>5MB</strong> mỗi tệp (tối đa {maxFiles} tệp).
        </p>
      </button>

      {/* Selected files list */}
      {attachments.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            Danh sách tài liệu đã đính kèm:
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {attachments.map((attachment, idx) => {
              const { file } = attachment
              const isPdf = file.type === "application/pdf"
              const uploadFile = disputeEvidenceFile(attachment, protectedPhone)
              return (
                <div
                  key={`${file.name}-${idx}`}
                  className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-white text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                        {isPdf ? (
                          <FilePdf
                            weight="fill"
                            className="text-lg text-red-500"
                          />
                        ) : (
                          <FileImage
                            weight="fill"
                            className="text-lg text-blue-500"
                          />
                        )}
                      </div>
                      <div className="overflow-hidden">
                        <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                          {file.name}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {formatFileSize((uploadFile ?? file).size)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy || Boolean(editingFile)}
                      onClick={() => onRemoveFile(idx)}
                      className="rounded-md p-1.5 text-slate-400 transition-colors enabled:hover:text-red-500 disabled:opacity-50"
                      title="Xóa tệp này"
                    >
                      <Trash weight="bold" />
                    </button>
                  </div>
                  {!isPdf && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        disabled={busy || Boolean(editingFile)}
                        onClick={() => onEditFile(file)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-input bg-background px-2.5 font-semibold enabled:cursor-pointer enabled:hover:bg-muted disabled:opacity-50"
                      >
                        <ShieldCheck size={16} aria-hidden="true" />
                        {uploadFile
                          ? "Chỉnh lại vùng che"
                          : "Che thông tin nhạy cảm"}
                      </button>
                      <span className="text-muted-foreground" role="status">
                        {uploadFile
                          ? "Đã lưu ảnh che"
                          : "Cần lưu bản đã che trước khi gửi"}
                      </span>
                    </div>
                  )}
                  {onEvidenceDescriptionChange && (
                    <label className="block space-y-1 text-xs text-muted-foreground">
                      <span>Mô tả bằng chứng (không bắt buộc)</span>
                      <input
                        type="text"
                        maxLength={255}
                        value={attachment.description ?? ""}
                        onChange={(event) =>
                          onEvidenceDescriptionChange(idx, event.target.value)
                        }
                        placeholder="Ví dụ: Hợp đồng xác nhận số điện thoại chính chủ"
                        className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-foreground"
                      />
                    </label>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
      {editingFile && (
        <EvidenceImageEditor
          key={protectedPhone}
          sourceFile={savedRedaction ?? editingFile}
          originalFile={savedRedaction ? editingFile : undefined}
          fileName={editingFile.name}
          disputeEvidence={{ protectedPhone }}
          saveLabel="Lưu ảnh đã che"
          onSave={(file, { hasMasks }) => {
            if (hasMasks) onRedactFile(editingFile, file)
          }}
          onCancel={() => onEditFile(null)}
        />
      )}
    </div>
  )
}
