"use client"

import {
  getPartnerIncident,
  incidentError,
} from "@/features/partner/services/partner-incident.service"
import { isAxiosError } from "axios"
import { useState, useEffect } from "react"
import {
  ShieldWarning,
  Broadcast,
  UploadSimple,
  Trash,
  FileText,
  Clock,
  Radio,
  Globe,
  DeviceMobile,
  Bug,
} from "@phosphor-icons/react"
import { toast } from "react-toastify"
import {
  submitPartnerAlertOrIntel,
  getMySubmissions,
} from "@/features/partner/services/partner-submission.service"
import { useAuthStore } from "@/store/auth.store"
import { cn } from "@/lib/utils"

interface AttachedFile {
  id: string
  name: string
  description: string
  sizeText: string
  file?: File
}

function isValidUrlOrDomain(val: string): boolean {
  const trimmed = val.trim()
  if (!trimmed) return true
  const pattern =
    /^(?:https?:\/\/)?(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}(?:\/[^\s]*)?$/
  return pattern.test(trimmed)
}

function isValidPhone(val: string): boolean {
  const trimmed = val.trim()
  if (!trimmed) return true
  // Allow text brandname: 3 to 30 chars, alphanumeric with symbols _ . -
  if (/^[a-zA-Z0-9_.-]{3,30}$/.test(trimmed) && /[a-zA-Z]/.test(trimmed)) {
    return true
  }
  const digitsOnly = trimmed.replace(/[\s().-]/g, "")
  const pattern = /^(?:(?:\+84|84|0)[0-9]{9}|(?:1800|1900)[0-9]{4,7})$/
  return pattern.test(digitsOnly)
}

function isValidBankAccount(val: string): boolean {
  const trimmed = val.replace(/[\s.-]/g, "")
  if (!trimmed) return true
  return /^[0-9]{6,30}$/.test(trimmed)
}

export function OfficialAlertForm() {
  const user = useAuthStore((state) => state.user)

  // Attack vector
  const [attackVector, setAttackVector] = useState<string>("bts-fake")
  // Severity
  const [severity, setSeverity] = useState<"urgent" | "high" | "medium">(
    "urgent"
  )

  // Indicators - clean empty initial states
  const [brandnamePhone, setBrandnamePhone] = useState<string>("")
  const [domains, setDomains] = useState<string>("")
  const [muleAccounts, setMuleAccounts] = useState<string>("")
  const [firstObserved, setFirstObserved] = useState<string>("")
  const [lastObserved, setLastObserved] = useState<string>("")
  const [affectedScope, setAffectedScope] = useState<string>("")

  // Scenario description
  const [scenarioDescription, setScenarioDescription] = useState<string>("")
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("incidentId")
    if (!id) return
    let live = true
    getPartnerIncident(Number(id))
      .then((incident) => {
        if (!live) return
        setScenarioDescription(
          `${incident.publicReason}\n${incident.publicEvidenceSummary}`
        )
        if (incident.indicatorType === "PHONE")
          setBrandnamePhone(incident.indicatorValue)
        if (incident.indicatorType === "URL")
          setDomains(incident.indicatorValue)
        if (incident.indicatorType === "BANK_ACCOUNT")
          setMuleAccounts(incident.indicatorValue)
      })
      .catch((error) => toast.error(incidentError(error)))
    return () => {
      live = false
    }
  }, [])

  // Files - empty initial state (no mock files)
  const [files, setFiles] = useState<AttachedFile[]>([])
  const [uploadedRealFile, setUploadedRealFile] = useState<File | null>(null)

  // Agreement
  const [agreementChecked, setAgreementChecked] = useState<boolean>(false)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)

  // Dynamic stats
  const [stats, setStats] = useState({ total: 0, approved: 0, pending: 0 })

  useEffect(() => {
    async function loadStats() {
      try {
        const res = await getMySubmissions("ALL", 0, 100)
        if (res?.data) {
          const total = res.totalItems || res.data.length
          const approved = res.data.filter(
            (i) => i.status === "VERIFIED"
          ).length
          const pending = res.data.filter((i) => i.status === "PENDING").length
          setStats({ total, approved, pending })
        }
      } catch {
        // Keep initial stats
      }
    }
    loadStats()
  }, [])

  // Handle file drop/upload
  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setUploadedRealFile(file)
    const sizeInMB = file.size / (1024 * 1024)
    const sizeText =
      sizeInMB >= 1
        ? `${sizeInMB.toFixed(1)} MB`
        : `${Math.round(file.size / 1024)} KB`

    const newFile: AttachedFile = {
      id: String(Date.now()),
      name: file.name,
      description: "Tệp chứng cứ kỹ thuật tải lên",
      sizeText,
      file,
    }
    setFiles([newFile])
    toast.info(`Đã đính kèm tệp: ${file.name}`)
  }

  function handleRemoveFile(id: string) {
    setFiles((prev) => {
      const remaining = prev.filter((f) => f.id !== id)
      const nextReal = remaining.find((f) => f.file)?.file || null
      setUploadedRealFile(nextReal)
      return remaining
    })
  }

  function handlePreviewFile(file: AttachedFile) {
    if (file.file) {
      const url = URL.createObjectURL(file.file)
      window.open(url, "_blank")
    } else {
      toast.info(`Tệp: ${file.name}`)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    if (!agreementChecked) {
      toast.warning(
        "Vui lòng tích xác nhận cam kết tính xác thực trước khi gửi."
      )
      return
    }

    if (attackVector === "bts-fake") {
      if (!brandnamePhone.trim() && !domains.trim()) {
        toast.error(
          "Vui lòng cung cấp Tên SMS Brandname hoặc Đầu số phát tán BTS giả mạo."
        )
        return
      }
    } else if (attackVector === "phone-spoof") {
      if (!brandnamePhone.trim()) {
        toast.error("Vui lòng cung cấp Số điện thoại hoặc Tổng đài mạo danh.")
        return
      }
    } else if (attackVector === "phishing-web") {
      if (!domains.trim()) {
        toast.error("Vui lòng cung cấp Tên miền hoặc URL website lừa đảo.")
        return
      }
    } else if (attackVector === "malware-apk") {
      if (!domains.trim()) {
        toast.error("Vui lòng cung cấp Đường dẫn tải tệp mã độc APK.")
        return
      }
    } else if (!domains && !brandnamePhone && !muleAccounts) {
      toast.error(
        "Vui lòng cung cấp thông tin mục tiêu hoặc đối tượng bị mạo danh."
      )
      return
    }

    // Client-side format validations
    if (domains.trim()) {
      const domainList = domains.split(/[,;\s]+/).filter(Boolean)
      for (const d of domainList) {
        if (!isValidUrlOrDomain(d)) {
          toast.error(
            `Tên miền hoặc URL không hợp lệ: "${d}". Vui lòng nhập định dạng hợp lệ (ví dụ: domain.com hoặc https://domain.com/path).`
          )
          return
        }
      }
    }

    if (brandnamePhone.trim()) {
      const phoneList = brandnamePhone.split(/[,;\s]+/).filter(Boolean)
      for (const p of phoneList) {
        if (!isValidPhone(p)) {
          toast.error(
            `Số điện thoại không hợp lệ: "${p}". Vui lòng nhập số điện thoại di động 10 chữ số (03x, 05x, 07x, 08x, 09x) hoặc hotline 1800/1900.`
          )
          return
        }
      }
    }

    if (muleAccounts.trim()) {
      const muleList = muleAccounts.split(/[,;\s]+/).filter(Boolean)
      for (const m of muleList) {
        if (!isValidBankAccount(m)) {
          toast.error(
            `Số tài khoản ngân hàng không hợp lệ: "${m}". Số tài khoản phải từ 6 đến 30 chữ số.`
          )
          return
        }
      }
    }

    if (scenarioDescription.trim().length > 160) {
      toast.error(
        `Mô tả kịch bản không được vượt quá 160 ký tự (hiện tại: ${scenarioDescription.trim().length} ký tự).`
      )
      return
    }

    setIsSubmitting(true)

    // Snapshot draft values at submission time to preserve edits made while pending
    const submittedBrandname = brandnamePhone
    const submittedDomains = domains
    const submittedMuleAccounts = muleAccounts
    const submittedScenarioDescription = scenarioDescription
    const submittedFiles = files
    const submittedRealFile = uploadedRealFile
    const submittedAgreement = agreementChecked

    try {
      // Pick representative indicator & type strictly based on attackVector selected by partner
      // Trim tokens before choosing the first non-empty value to avoid leading whitespace/separators
      const primaryUrl =
        domains
          .split(/[,;\s]+/)
          .map((t) => t.trim())
          .find(Boolean) || ""
      const primaryPhone =
        brandnamePhone
          .split(/[,;\s]+/)
          .map((t) => t.trim())
          .find(Boolean) || ""
      const primaryMule =
        muleAccounts
          .split(/[,;\s]+/)
          .map((t) => t.trim())
          .find(Boolean) || ""

      const isBrandname = Boolean(
        primaryPhone &&
        /^[a-zA-Z0-9_.-]{3,30}$/.test(primaryPhone) &&
        /[a-zA-Z]/.test(primaryPhone)
      )

      let indicatorType: "URL" | "PHONE" | "BANK_ACCOUNT" = "URL"
      let primaryIndicator = ""

      if (attackVector === "bts-fake") {
        // Đối với SMS Brandname (Trạm BTS giả):
        // Nếu có link phishing đính kèm -> URL là chỉ báo độc hại cần đưa vào Blacklist bảo vệ người dùng
        // Tên Brandname là đối tượng bị mạo danh được lưu vào tiêu đề và hồ sơ
        if (primaryUrl) {
          indicatorType = "URL"
          primaryIndicator = primaryUrl
        } else if (primaryMule) {
          indicatorType = "BANK_ACCOUNT"
          primaryIndicator = primaryMule
        } else if (primaryPhone && !isBrandname) {
          indicatorType = "PHONE"
          primaryIndicator = primaryPhone
        } else if (primaryPhone && isBrandname) {
          toast.error(
            "Tên SMS Brandname là nhãn thương hiệu bị mạo danh, không phải chỉ báo độc hại (IOC). Vui lòng cung cấp thêm Đường dẫn liên kết (URL), Số tài khoản ngân hàng hoặc Đầu số viễn thông thực tế do kẻ gian phát tán để làm chỉ báo ngăn chặn."
          )
          return
        }
      } else if (attackVector === "phone-spoof") {
        // Cuộc gọi mạo danh: Ưu tiên Số điện thoại kẻ gian dùng để gọi
        if (primaryPhone && !isBrandname) {
          indicatorType = "PHONE"
          primaryIndicator = primaryPhone
        } else if (primaryUrl) {
          indicatorType = "URL"
          primaryIndicator = primaryUrl
        } else if (primaryMule) {
          indicatorType = "BANK_ACCOUNT"
          primaryIndicator = primaryMule
        } else if (primaryPhone && isBrandname) {
          toast.error(
            "Vui lòng cung cấp Số điện thoại hoặc Tổng đài mạo danh (dãy chữ số) để làm chỉ báo ngăn chặn."
          )
          return
        }
      } else {
        // Website Phishing hoặc Mã độc APK: Ưu tiên Tên miền / URL độc hại
        if (primaryUrl) {
          indicatorType = "URL"
          primaryIndicator = primaryUrl
        } else if (primaryMule) {
          indicatorType = "BANK_ACCOUNT"
          primaryIndicator = primaryMule
        } else if (primaryPhone && !isBrandname) {
          indicatorType = "PHONE"
          primaryIndicator = primaryPhone
        }
      }

      if (!primaryIndicator) {
        toast.error(
          "Vui lòng cung cấp ít nhất một chỉ báo độc hại hợp lệ (Tên miền/URL, Số điện thoại hoặc Số tài khoản ngân hàng)."
        )
        return
      }

      let vectorTitle = "Tổng đài mạo danh"
      if (attackVector === "bts-fake") {
        vectorTitle = primaryPhone
          ? `SMS Brandname ${primaryPhone} (BTS Giả)`
          : "SMS Brandname Fake BTS"
      } else if (attackVector === "phishing-web") {
        vectorTitle = "Website Phishing OTP"
      } else if (attackVector === "malware-apk") {
        vectorTitle = "Mã độc APK Ngân Hàng Giả"
      } else if (attackVector === "phone-spoof") {
        vectorTitle = primaryPhone
          ? `Cuộc gọi mạo danh (${primaryPhone})`
          : "Tổng đài mạo danh"
      }

      const title = `[CẢNH BÁO KHẨN] Chiến dịch mạo danh qua ${vectorTitle}`

      // Include associated channels into description for complete investigation context
      let extraContext = ""
      if (attackVector === "bts-fake" && primaryPhone) {
        extraContext += ` | Brandname: ${primaryPhone}`
      } else if (
        (attackVector === "phishing-web" || attackVector === "malware-apk") &&
        primaryPhone
      ) {
        extraContext += ` | Đầu số/Brandname: ${primaryPhone}`
      }
      if (attackVector === "bts-fake" && domains.trim()) {
        extraContext += ` | Link SMS: ${domains.trim()}`
      }
      if (attackVector === "phone-spoof" && domains.trim()) {
        extraContext += ` | Link gửi kèm: ${domains.trim()}`
      }
      if (muleAccounts.trim()) {
        extraContext += ` | STK thụ hưởng: ${muleAccounts.trim()}`
      }

      const categoryCode =
        attackVector === "bts-fake"
          ? "SMS_BTS"
          : attackVector === "phone-spoof"
            ? "VIEN_THONG"
            : "PHISHING_PORTAL"
      const fullDesc = (scenarioDescription.trim() + extraContext).trim()
      const targetHeader =
        indicatorType && primaryIndicator
          ? `[Target: ${indicatorType}:${primaryIndicator} | Category: ${categoryCode}]\n`
          : ""
      const totalDescriptionLength = targetHeader.length + fullDesc.length

      if (totalDescriptionLength > 255) {
        toast.error(
          `Mô tả chi tiết và các thông tin chỉ báo liên quan vượt quá giới hạn 255 ký tự (hiện tại: ${totalDescriptionLength} ký tự bao gồm tiền tố hệ thống). Vui lòng rút ngắn nội dung mô tả kịch bản.`
        )
        return
      }

      const payload = {
        submissionType: "SCAM_ALERT" as const,
        title: title.slice(0, 250),
        description: fullDesc,
        indicatorType,
        indicatorValue: primaryIndicator,
        categoryCode,
      }

      await submitPartnerAlertOrIntel(payload, uploadedRealFile)

      toast.success(
        "Đã gửi phát lệnh cảnh báo khẩn cấp thành công! Hồ sơ đã được đưa vào luồng C1 Fast-Track."
      )

      // Clear only fields that were actually submitted and whose current values still match the submitted draft.
      // firstObserved, lastObserved, and affectedScope are retained until the submission contract includes them.
      setBrandnamePhone((curr) => (curr === submittedBrandname ? "" : curr))
      setDomains((curr) => (curr === submittedDomains ? "" : curr))
      setMuleAccounts((curr) => (curr === submittedMuleAccounts ? "" : curr))
      setScenarioDescription((curr) =>
        curr === submittedScenarioDescription ? "" : curr
      )
      setFiles((curr) => (curr === submittedFiles ? [] : curr))
      setUploadedRealFile((curr) => (curr === submittedRealFile ? null : curr))
      setAgreementChecked((curr) =>
        curr === submittedAgreement ? false : curr
      )

      // Refresh dynamic stats
      try {
        const res = await getMySubmissions("ALL", 0, 100)
        if (res?.data) {
          setStats({
            total: res.totalItems || res.data.length,
            approved: res.data.filter((i) => i.status === "VERIFIED").length,
            pending: res.data.filter((i) => i.status === "PENDING").length,
          })
        }
      } catch {}
    } catch (err: unknown) {
      console.error("Submit error", err)
      const status = isAxiosError(err) ? err.response?.status : undefined
      const errorMsg = incidentError(err)
      if (status === 409) {
        toast.warning(errorMsg, { autoClose: 10000 })
      } else {
        toast.error(errorMsg)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-red-600 text-white shadow-xs">
                <Broadcast size={18} weight="bold" />
              </span>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                Tạo & Phát Lệnh Cảnh Báo Khẩn Cấp (Official Alert Submission)
              </h1>
            </div>
            <p className="mt-1.5 max-w-4xl text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-400">
              Gửi thông tin chiến dịch mạo danh thương hiệu quy mô lớn đến Cục
              An ninh mạng (A05), NCSC và mạng lưới cảnh báo cộng đồng. Dữ liệu
              sẽ được thẩm định nghiệp vụ trước khi phát lệnh chính thức.
            </p>
          </div>

          {/* Stat pills */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <span className="text-slate-500">Đã gửi: </span>
              <span className="font-bold text-slate-900 dark:text-white">
                {stats.total}
              </span>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 shadow-2xs dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
              <span>Đã phê chuẩn: </span>
              <span className="font-bold">{stats.approved}</span>
            </div>
            <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs text-indigo-800 shadow-2xs dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-300">
              <span>Đang thẩm định: </span>
              <span className="font-bold">{stats.pending}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Form Left, Fast-Track Right */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {/* Left Form: 2 cols */}
        <div className="min-w-0 space-y-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Section 1 */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                    1
                  </span>
                  <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase dark:text-white">
                    Phân Loại Chiến Dịch & Thương Hiệu Bị Mạo Danh
                  </h2>
                </div>
                <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-red-700 dark:bg-red-950 dark:text-red-400">
                  YÊU CẦU BẮT BUỘC
                </span>
              </div>

              {/* Attack Vector 4 cards */}
              <div className="mt-4">
                <label className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Hình thức mạo danh kỹ thuật (Attack Vector)
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Card 1 */}
                  <div
                    onClick={() => setAttackVector("bts-fake")}
                    className={cn(
                      "cursor-pointer rounded-lg border p-3.5 text-left transition-all",
                      attackVector === "bts-fake"
                        ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900 dark:border-white dark:bg-slate-800/80 dark:ring-white"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                        <Radio
                          size={16}
                          weight="fill"
                          className="text-red-500"
                        />
                        <span>SMS Brandname Giả Mạo</span>
                      </div>
                      <span className="rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-bold text-white uppercase">
                        BTS GIẢ
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      Trạm thu phát sóng di động giả lập chèn Brandname mạo danh
                    </p>
                  </div>

                  {/* Card 2 */}
                  <div
                    onClick={() => setAttackVector("phishing-web")}
                    className={cn(
                      "cursor-pointer rounded-lg border p-3.5 text-left transition-all",
                      attackVector === "phishing-web"
                        ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900 dark:border-white dark:bg-slate-800/80 dark:ring-white"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    )}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <Globe
                        size={16}
                        weight="bold"
                        className="text-blue-500"
                      />
                      <span>Tên Miền / Phishing Portal Thu Thập OTP</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      Trang web mạo danh giao diện ngân hàng/tổ chức đánh cắp
                      thông tin & OTP
                    </p>
                  </div>

                  {/* Card 3 */}
                  <div
                    onClick={() => setAttackVector("phone-spoof")}
                    className={cn(
                      "cursor-pointer rounded-lg border p-3.5 text-left transition-all",
                      attackVector === "phone-spoof"
                        ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900 dark:border-white dark:bg-slate-800/80 dark:ring-white"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    )}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <DeviceMobile
                        size={16}
                        weight="bold"
                        className="text-amber-500"
                      />
                      <span>Số Điện Thoại Mạo Danh</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      Tổng đài giả mạo liên hệ điều tra hoặc phòng chăm sóc
                      khách hàng
                    </p>
                  </div>

                  {/* Card 4 */}
                  <div
                    onClick={() => setAttackVector("malware-apk")}
                    className={cn(
                      "cursor-pointer rounded-lg border p-3.5 text-left transition-all",
                      attackVector === "malware-apk"
                        ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900 dark:border-white dark:bg-slate-800/80 dark:ring-white"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    )}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <Bug
                        size={16}
                        weight="bold"
                        className="text-purple-500"
                      />
                      <span>Mã Độc / Ứng Dụng Ngân Hàng Giả (APK)</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      Tệp cài đặt chứa Trojan Accessibility Service chiếm quyền
                      kiểm soát điện thoại
                    </p>
                  </div>
                </div>
              </div>

              {/* Severity Level */}
              <div className="mt-5">
                <label className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mức độ đe dọa & Khẩn cấp (Severity Level)
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div
                    onClick={() => setSeverity("urgent")}
                    className={cn(
                      "cursor-pointer rounded-lg border p-3 transition-all",
                      severity === "urgent"
                        ? "border-red-500 bg-red-50/70 text-red-900 ring-1 ring-red-500 dark:bg-red-950/40 dark:text-red-200"
                        : "border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-300"
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400">
                      <ShieldWarning size={16} weight="fill" />
                      <span>Khẩn cấp</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                      Nguy cơ thất thoát tài sản diện rộng tức thời.
                    </p>
                  </div>

                  <div
                    onClick={() => setSeverity("high")}
                    className={cn(
                      "cursor-pointer rounded-lg border p-3 transition-all",
                      severity === "high"
                        ? "border-amber-500 bg-amber-50/70 ring-1 ring-amber-500 dark:bg-amber-950/40"
                        : "border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-300"
                    )}
                  >
                    <div className="text-xs font-bold text-amber-700 dark:text-amber-400">
                      Nghiêm trọng
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                      Chiến dịch diện rộng nhưng chưa ghi nhận thiệt hại lớn.
                    </p>
                  </div>

                  <div
                    onClick={() => setSeverity("medium")}
                    className={cn(
                      "cursor-pointer rounded-lg border p-3 transition-all",
                      severity === "medium"
                        ? "border-blue-500 bg-blue-50/70 ring-1 ring-blue-500 dark:bg-blue-950/40"
                        : "border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-300"
                    )}
                  >
                    <div className="text-xs font-bold text-blue-700 dark:text-blue-400">
                      Trung bình
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                      Đang thăm dò hoặc số lượng nạn nhân ít.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2 */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                    2
                  </span>
                  <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase dark:text-white">
                    Thông Tin Đối Tượng Bị Mạo Danh & Phạm Vi Tác Động
                  </h2>
                </div>
                <span className="text-[10px] font-medium text-slate-500">
                  {attackVector === "bts-fake" && "Mẫu: SMS Brandname Giả Mạo"}
                  {attackVector === "phishing-web" &&
                    "Mẫu: Website / Phishing Portal"}
                  {attackVector === "phone-spoof" &&
                    "Mẫu: Cuộc Gọi / Tổng Đài Mạo Danh"}
                  {attackVector === "malware-apk" &&
                    "Mẫu: Tệp Cài Đặt Mã Độc APK"}
                </span>
              </div>

              <div className="mt-4 space-y-4 text-xs">
                {/* Dynamic fields based on Attack Vector */}
                {attackVector === "bts-fake" && (
                  <>
                    {/* Primary: Brandname / BTS */}
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="font-semibold text-slate-700 dark:text-slate-300">
                          Tên SMS Brandname / Đầu số phát tán BTS giả
                        </label>
                        <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:bg-red-950/50 dark:text-red-400">
                          BẮT BUỘC
                        </span>
                      </div>
                      <input
                        type="text"
                        value={brandnamePhone}
                        onChange={(e) => setBrandnamePhone(e.target.value)}
                        placeholder="Ví dụ: VIETCOMBANK, VCB-Digi, 0287300xxxx..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Tên Brandname hiển thị trên tin nhắn nạn nhân nhận được
                        hoặc đầu số phát tán qua trạm BTS giả.
                      </p>
                    </div>

                    {/* Secondary: URL in SMS */}
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="font-semibold text-slate-700 dark:text-slate-300">
                          Đường dẫn lừa đảo đính kèm trong tin nhắn SMS (nếu có)
                        </label>
                        <span className="text-[10px] text-slate-400">
                          Phân tách bằng dấu phẩy
                        </span>
                      </div>
                      <input
                        type="text"
                        value={domains}
                        onChange={(e) => setDomains(e.target.value)}
                        placeholder="Ví dụ: https://vcb-digibank-xacthuc.top, https://vietcombank-secotp.com..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Đường dẫn đính kèm trong tin nhắn dẫn dụ người dùng bấm
                        vào đăng nhập.
                      </p>
                    </div>

                    {/* Tertiary: Mule accounts */}
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                        Số tài khoản ngân hàng thụ hưởng dòng tiền lừa đảo (nếu
                        có)
                      </label>
                      <input
                        type="text"
                        value={muleAccounts}
                        onChange={(e) => setMuleAccounts(e.target.value)}
                        placeholder="Ví dụ: 0704 2292 8192 11 - NGUYEN VAN B - Ngân hàng TMCP X..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  </>
                )}

                {attackVector === "phishing-web" && (
                  <>
                    {/* Primary: Domains / URLs */}
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="font-semibold text-slate-700 dark:text-slate-300">
                          Danh sách Tên miền / Website lừa đảo
                        </label>
                        <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:bg-red-950/50 dark:text-red-400">
                          BẮT BUỘC
                        </span>
                      </div>
                      <input
                        type="text"
                        value={domains}
                        onChange={(e) => setDomains(e.target.value)}
                        placeholder="Ví dụ: vcb-digibank-xacthuc.top, https://vietcombank-secotp.com/portal..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Tên miền hoặc URL website mạo danh giao diện tổ chức
                        đánh cắp tài khoản & mã OTP. Phân tách bằng dấu phẩy nếu
                        có nhiều link.
                      </p>
                    </div>

                    {/* Secondary: Mule accounts */}
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                        Số tài khoản ngân hàng thụ hưởng dòng tiền lừa đảo (nếu
                        có)
                      </label>
                      <input
                        type="text"
                        value={muleAccounts}
                        onChange={(e) => setMuleAccounts(e.target.value)}
                        placeholder="Ví dụ: 0704 2292 8192 11 - NGUYEN VAN B - Ngân hàng TMCP X..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>

                    {/* Tertiary: Brandname / Phone */}
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                        Đầu số / Brandname phát tán liên kết (nếu có)
                      </label>
                      <input
                        type="text"
                        value={brandnamePhone}
                        onChange={(e) => setBrandnamePhone(e.target.value)}
                        placeholder="Ví dụ: 1900xxxx, +84 28 7300 xxxx, VIETCOMBANK..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  </>
                )}

                {attackVector === "phone-spoof" && (
                  <>
                    {/* Primary: Phone / Hotline */}
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="font-semibold text-slate-700 dark:text-slate-300">
                          Số điện thoại / Tổng đài mạo danh
                        </label>
                        <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:bg-red-950/50 dark:text-red-400">
                          BẮT BUỘC
                        </span>
                      </div>
                      <input
                        type="text"
                        value={brandnamePhone}
                        onChange={(e) => setBrandnamePhone(e.target.value)}
                        placeholder="Ví dụ: 0287300xxxx, 0901234567, 1900xxxx..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Số điện thoại hoặc đầu số hotline kẻ gian dùng để gọi
                        điện đe dọa hoặc mạo danh phòng nghiệp vụ, tổng đài ngân
                        hàng.
                      </p>
                    </div>

                    {/* Secondary: URL sent via SMS/Zalo */}
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="font-semibold text-slate-700 dark:text-slate-300">
                          Đường dẫn lừa đảo gửi kèm qua Zalo/SMS (nếu có)
                        </label>
                        <span className="text-[10px] text-slate-400">
                          Phân tách bằng dấu phẩy
                        </span>
                      </div>
                      <input
                        type="text"
                        value={domains}
                        onChange={(e) => setDomains(e.target.value)}
                        placeholder="Ví dụ: https://cskh-xacthuc.top..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>

                    {/* Tertiary: Mule accounts */}
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                        Số tài khoản ngân hàng thụ hưởng (nếu có)
                      </label>
                      <input
                        type="text"
                        value={muleAccounts}
                        onChange={(e) => setMuleAccounts(e.target.value)}
                        placeholder="Ví dụ: 0704 2292 8192 11 - NGUYEN VAN B..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  </>
                )}

                {attackVector === "malware-apk" && (
                  <>
                    {/* Primary: APK download URL */}
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="font-semibold text-slate-700 dark:text-slate-300">
                          Đường dẫn tải tệp mã độc APK / Landing page giả
                        </label>
                        <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:bg-red-950/50 dark:text-red-400">
                          BẮT BUỘC
                        </span>
                      </div>
                      <input
                        type="text"
                        value={domains}
                        onChange={(e) => setDomains(e.target.value)}
                        placeholder="Ví dụ: https://dichvucong-chinhphu.top/vcb_safe.apk..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Đường dẫn phát tán file cài đặt mã độc Trojan chiếm
                        quyền Accessibility Service trên hệ điều hành Android.
                      </p>
                    </div>

                    {/* Secondary: Phone / Zalo */}
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                        Số điện thoại đối tượng phát tán / hỗ trợ cài đặt (nếu
                        có)
                      </label>
                      <input
                        type="text"
                        value={brandnamePhone}
                        onChange={(e) => setBrandnamePhone(e.target.value)}
                        placeholder="Ví dụ: 0987654321, 0247300xxxx..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>

                    {/* Tertiary: Mule accounts */}
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                        Số tài khoản ngân hàng thụ hưởng (nếu có)
                      </label>
                      <input
                        type="text"
                        value={muleAccounts}
                        onChange={(e) => setMuleAccounts(e.target.value)}
                        placeholder="Ví dụ: 0704 2292 8192 11 - NGUYEN VAN B..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  </>
                )}

                {/* 3 cols: First Observed, Last Observed, Scope */}
                <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Ghi nhận lần đầu (First Observed)
                    </label>
                    <input
                      type="datetime-local"
                      value={firstObserved}
                      onChange={(e) => setFirstObserved(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Ghi nhận gần nhất (Last Observed)
                    </label>
                    <input
                      type="datetime-local"
                      value={lastObserved}
                      onChange={(e) => setLastObserved(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Ước tính phạm vi ảnh hưởng
                    </label>
                    <input
                      type="text"
                      value={affectedScope}
                      onChange={(e) => setAffectedScope(e.target.value)}
                      placeholder="Ví dụ: Toàn quốc, Hà Nội & TP.HCM..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3 */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                <span className="flex size-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                  3
                </span>
                <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase dark:text-white">
                  Mô Tả Kịch Bản Lừa Đảo & Cơ Chế Tấn Công
                </h2>
              </div>

              <div className="mt-4">
                <textarea
                  rows={5}
                  value={scenarioDescription}
                  onChange={(e) => setScenarioDescription(e.target.value)}
                  placeholder="Mô tả tóm tắt kịch bản lừa đảo, phương thức phát tán và cơ chế tấn công..."
                  className={`w-full rounded-lg border p-3 text-xs leading-relaxed focus:bg-white focus:outline-none dark:bg-slate-800 dark:text-white ${
                    scenarioDescription.length > 160
                      ? "border-red-500 bg-red-50/30 focus:border-red-600 dark:border-red-500"
                      : "border-slate-200 bg-slate-50 text-slate-900 focus:border-slate-900 dark:border-slate-700"
                  }`}
                />
                <div className="mt-1 flex items-center justify-between text-xs">
                  {scenarioDescription.length > 160 ? (
                    <span className="font-medium text-red-500">
                      Mô tả kịch bản vượt quá giới hạn 160 ký tự
                    </span>
                  ) : (
                    <span className="text-slate-500">
                      Giới hạn tối đa 160 ký tự
                    </span>
                  )}
                  <span
                    className={
                      scenarioDescription.length > 160
                        ? "font-bold text-red-500"
                        : "text-slate-400"
                    }
                  >
                    {scenarioDescription.length}/160
                  </span>
                </div>
              </div>
            </div>

            {/* Section 4 */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                    4
                  </span>
                  <h2 className="text-sm font-bold tracking-wide text-slate-900 uppercase dark:text-white">
                    Hồ Sơ Chứng Cứ Kỹ Thuật (Evidence Attachments)
                  </h2>
                </div>
                <span className="text-[10px] text-slate-500">
                  Hỗ trợ: JPG, PNG, PDF, EML, PCAP (Tối đa 25MB)
                </span>
              </div>

              {/* Upload Dropzone */}
              <div className="mt-4">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 p-6 text-center transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40">
                  <UploadSimple size={28} className="text-slate-400" />
                  <span className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Kéo thả tệp chứng cứ hoặc nhấp chuột để tải lên
                  </span>
                  <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Gói dữ liệu PCAP, bản chụp màn hình tin nhắn nạn nhân, mã
                    nguồn phishing portal
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>

              {/* Attached file list */}
              {files.length > 0 && (
                <div className="mt-4 space-y-2">
                  <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    Tệp đính kèm đã sẵn sàng ({files.length} tệp)
                  </div>
                  {files.map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <FileText
                          size={18}
                          className="shrink-0 text-indigo-500"
                        />
                        <div className="truncate">
                          <div className="truncate font-semibold text-slate-800 dark:text-slate-200">
                            {file.name}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {file.description} • {file.sizeText}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handlePreviewFile(file)}
                          className="rounded px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                        >
                          XEM TRƯỚC
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(file.id)}
                          className="rounded p-1 text-slate-400 hover:text-red-500"
                        >
                          <Trash size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Legal Checkbox */}
              <div className="mt-5 rounded-lg border border-amber-200/80 bg-amber-50/80 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={agreementChecked}
                    onChange={(e) => setAgreementChecked(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                  />
                  <span className="text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                    Tôi xác nhận thông tin cảnh báo trên đã qua kiểm tra sơ bộ
                    từ{" "}
                    <strong>
                      Đội Ứng Cứu Sự Cố SOC{" "}
                      {user?.email ? `(${user.email})` : "Đối Tác"}
                    </strong>{" "}
                    và cam kết tính xác thực theo quy chuẩn pháp lý nghiệp vụ an
                    ninh mạng số. Mọi hành vi cố ý báo cáo sai lệch sẽ chịu
                    trách nhiệm theo điều lệ thành viên ScamShield B2B.
                  </span>
                </label>
              </div>

              {/* Action Buttons */}
              <div className="mt-6 flex flex-col items-center justify-end gap-3 border-t border-slate-100 pt-4 sm:flex-row dark:border-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    toast.info("Đã lưu bản nháp vào hệ thống bộ nhớ đệm.")
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  Lưu Bản Nháp (Draft)
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-6 py-2.5 text-xs font-bold text-white shadow-md transition-all hover:bg-red-700 active:bg-red-800 disabled:opacity-50 sm:w-auto"
                >
                  <Broadcast size={16} weight="bold" />
                  <span>
                    {isSubmitting
                      ? "Đang gửi hồ sơ..."
                      : "GỬI PHÊ DUYỆT CẢNH BÁO (SUBMIT OFFICIAL ALERT)"}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Right Sidebar: Fast-Track Process */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-xs font-bold tracking-wider text-slate-900 uppercase dark:text-white">
              Quy Trình Xử Lý Cảnh Báo Khẩn
            </h3>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Chu trình kiểm định đa tầng phối hợp liên ngành nhằm đảm bảo không
              chặn nhầm tài nguyên hợp pháp.
            </p>

            <div className="mt-4 space-y-4 text-xs">
              {/* Step 1 */}
              <div className="relative pl-6 before:absolute before:top-2 before:bottom-0 before:left-2 before:w-px before:bg-slate-200 dark:before:bg-slate-800">
                <span className="absolute top-1 left-0 flex size-4 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                  1
                </span>
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-900 dark:text-white">
                    Submitted (Đã tiếp nhận)
                  </div>
                  <span className="py-0.2 rounded border border-indigo-200 bg-indigo-50 px-1.5 text-[9px] font-bold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-300">
                    C1 FAST-TRACK
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  Hệ thống cấp mã tham chiếu <strong>ALT-2025-XXXX</strong> mở
                  luồng phân phối vào hàng đợi nghiệp vụ.
                </p>
              </div>

              {/* Step 2 */}
              <div className="relative pl-6 before:absolute before:top-2 before:bottom-0 before:left-2 before:w-px before:bg-slate-200 dark:before:bg-slate-800">
                <span className="absolute top-1 left-0 flex size-4 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                  2
                </span>
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-900 dark:text-white">
                    Under Review (Đang thẩm định)
                  </div>
                  <span className="py-0.2 rounded border border-indigo-200 bg-indigo-50 px-1.5 text-[9px] font-bold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-300">
                    C1 FAST-TRACK
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  Điều tra viên A05 & Kỹ sư NCSC rà soát IOC, đối chiếu
                  DNS/Sandbox và lịch sử lừa đảo quốc gia.
                </p>
              </div>

              {/* Step 3 */}
              <div className="relative pl-6">
                <span className="absolute top-1 left-0 flex size-4 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                  3
                </span>
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-900 dark:text-white">
                    Broadcast Alert (Phát lệnh)
                  </div>
                  <span className="py-0.2 rounded border border-indigo-200 bg-indigo-50 px-1.5 text-[9px] font-bold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-300">
                    C1 FAST-TRACK
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  Kích hoạt lệnh đẩy thông báo khẩn qua App ScamShield, API DNS
                  Viễn thông và mạng lưới 40+ ngân hàng.
                </p>
              </div>
            </div>

            {/* SLA Note */}
            <div className="mt-6 flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Clock size={16} className="shrink-0 text-slate-400" />
              <span>
                Thời gian xử lý trung bình: <strong>10 phút</strong> đối với đối
                tác C1.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
