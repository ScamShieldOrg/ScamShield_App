"use client"

import { useEffect, useMemo, useState } from "react"
import { motion } from "motion/react"
import {
  LucianAgentSteps,
  LucianThinkingText,
} from "@/components/lucian/lucian-agent-steps"

/**
 * A stage the calling flow actually observes. Omit it when the caller cannot
 * see backend progress yet so the UI stays honest and never fabricates steps.
 */
export type LoadingStage = "CURATED_LOOKUP" | "AI_ANALYSIS"

/** Only these input types can escalate from the curated lists to the AI tier. */
const AI_ELIGIBLE_TYPES = new Set(["TEXT", "MESSAGE"])

interface Tier2LoadingIndicatorProps {
  inputType?: string
  stage?: LoadingStage
}

export function Tier2LoadingIndicator({
  inputType = "TEXT",
  stage,
}: Tier2LoadingIndicatorProps) {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSeconds((prev) => prev + 1)
    }, 1000)
    return () => {
      window.clearInterval(timer)
    }
  }, [])

  const resolvedType = (inputType || "").toUpperCase()
  const aiEligible = AI_ELIGIBLE_TYPES.has(resolvedType)

  const headline =
    resolvedType === "PHONE"
      ? "Đang tra cứu số điện thoại…"
      : resolvedType === "BANK_ACCOUNT"
        ? "Đang tra cứu số tài khoản…"
        : resolvedType === "URL" || resolvedType === "DOMAIN"
          ? "Đang kiểm tra đường dẫn…"
          : "Đang phân tích nội dung…"

  const subtitle = (() => {
    if (!aiEligible) {
      return "Đối chiếu trực tiếp với danh sách cảnh báo và danh bạ tổ chức xác minh."
    }
    if (seconds >= 5) {
      return "Các chuyên gia AI đang đối soát chuyên sâu đa chiều (thường mất 5–15 giây)."
    }
    return "Đang rà soát danh sách cảnh báo, đường dẫn và các dấu hiệu thao túng."
  })()

  const steps = useMemo(
    () =>
      aiEligible
        ? [
            {
              label: "Đối chiếu danh sách cảnh báo & danh bạ xác minh",
              meta: "Tầng 1",
            },
            {
              label: "Phân tích chuyên sâu từ chuyên gia AI",
              meta: "Tầng 2",
            },
          ]
        : [
            {
              label: "Đối chiếu danh sách cảnh báo & danh bạ xác minh",
              meta: "Tầng 1",
            },
          ],
    [aiEligible]
  )

  const activeIndex =
    stage === "AI_ANALYSIS" && aiEligible
      ? 1
      : stage === "CURATED_LOOKUP"
        ? 0
        : aiEligible
          ? seconds >= 2
            ? 1
            : 0
          : 0

  const thoughts = useMemo(() => {
    if (!aiEligible) {
      return [
        "Chuẩn hóa định danh và đối chiếu cơ sở dữ liệu cảnh báo cộng đồng",
        "Kiểm tra khớp với danh bạ tổ chức và ngân hàng đã xác minh",
      ]
    }
    return [
      "Tách trích đường dẫn, số điện thoại và số tài khoản trong nội dung",
      "Đối chiếu danh sách cảnh báo cộng đồng và danh bạ chính thống",
      "Đánh giá dấu hiệu giả mạo, tạo áp lực khẩn cấp hoặc yêu cầu chuyển tiền",
    ]
  }, [aiEligible])

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="relative w-full space-y-3 overflow-hidden rounded-2xl border border-border bg-card/95 p-4 text-card-foreground shadow-sm sm:p-5 dark:border-white/12"
    >
      <div className="space-y-1">
        <LucianThinkingText
          thinkingLabel={headline}
          thoughts={thoughts}
          defaultExpanded={false}
        />
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {subtitle}
        </p>
      </div>

      <LucianAgentSteps
        steps={steps}
        activeIndex={activeIndex}
        elapsedSeconds={seconds}
        workingLabel={
          activeIndex === 1 && aiEligible
            ? "AI đang phân tích"
            : "Đang tra cứu dữ liệu"
        }
        ariaLabel="Tiến trình kiểm tra an toàn"
      />
    </motion.div>
  )
}
