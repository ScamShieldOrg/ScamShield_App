"use client"

import { useEffect, useState } from "react"
import {
  domainVerificationService,
  DomainVerificationError,
  type DomainVerification,
} from "../services/domain-verification.service"

export function useDomainVerification() {
  const [data, setData] = useState<DomainVerification | null>(null)
  const [mode, setMode] = useState<
    "loading" | "ready" | "recovery" | "processed" | "error"
  >("loading")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  function failed(reason: unknown) {
    setError(
      reason instanceof Error ? reason.message : "Không thể xác minh tên miền."
    )
    if (reason instanceof DomainVerificationError && reason.status === 401) {
      setData(null)
      setMode("recovery")
    } else if (
      reason instanceof DomainVerificationError &&
      reason.status === 409
    ) {
      setData(null)
      setMode("processed")
    }
  }

  useEffect(() => {
    let active = true
    domainVerificationService
      .current()
      .then((result) => {
        if (active) {
          setData(result)
          setMode("ready")
        }
      })
      .catch((reason) => {
        if (!active) return
        setMode("error")
        failed(reason)
      })
    return () => {
      active = false
    }
  }, [])

  async function load() {
    setBusy(true)
    setError("")
    try {
      setData(await domainVerificationService.current())
      setMode("ready")
    } catch (reason) {
      failed(reason)
    } finally {
      setBusy(false)
    }
  }

  async function perform(action: "check" | "renew") {
    if (!data || busy) return
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const result = await domainVerificationService[action](data.csrfToken)
      setData(result)
      if (action === "renew")
        setMessage("Đã cấp mã mới. Vui lòng cập nhật giá trị TXT trong DNS.")
      else if (result.status !== "VERIFIED") {
        setError(
          result.lastCheckResult === "UNAVAILABLE"
            ? "Dịch vụ kiểm tra DNS chưa trả về kết quả hợp lệ. Vui lòng thử lại sau; hệ thống chưa thể kết luận quyền kiểm soát tên miền."
            : result.lastCheckResult === "MISMATCH"
              ? "Bản ghi TXT chưa khớp. Kiểm tra Host và Giá trị; DNS có thể cần thêm thời gian cập nhật."
              : "Chưa tìm thấy bản ghi TXT. Vui lòng thêm bản ghi và thử lại sau khi DNS cập nhật."
        )
      }
    } catch (reason) {
      if (reason instanceof DomainVerificationError && reason.status === 400) {
        try {
          setData(await domainVerificationService.current())
        } catch {
          /* Keep the original actionable error. */
        }
      }
      failed(reason)
    } finally {
      setBusy(false)
    }
  }

  function recovered(result: DomainVerification) {
    setData(result)
    setMode("ready")
    setError("")
    setMessage("Đã khôi phục quyền truy cập hồ sơ.")
  }

  return { data, mode, busy, error, message, load, perform, recovered }
}
