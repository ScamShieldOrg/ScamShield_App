"use client"

import { motion } from "motion/react"
import { Cpu, FileText, ShieldCheck } from "@phosphor-icons/react"
import type { CheckScanResponse } from "@/features/check/types/check.types"

function FormattedCouncilSynthesis({ text }: { text: string }) {
  const sanitized = text
    .replace(
      /Kết luận (?:Hội đồng|Đánh Giá Đa Chiều Từ AI|Đánh Giá Đa Chiều|tổng hợp):\s*\*?\*?\s*/gi,
      ""
    )
    .replace(/Hội đồng/gi, "Hệ thống AI đa chiều")
    .replace(/hội đồng/gi, "hệ thống AI đa chiều")

  const bulletIndex = sanitized.search(/(?:^|\n|\s)-\s*\*\*/)

  if (bulletIndex === -1 && !sanitized.includes("- **")) {
    return (
      <p className="mt-2 max-w-[65ch] text-xs leading-relaxed whitespace-pre-line text-foreground/90">
        {sanitized.replace(/\*\*/g, "")}
      </p>
    )
  }

  const splitIdx = bulletIndex !== -1 ? bulletIndex : sanitized.indexOf("- **")
  const headerRaw = sanitized.substring(0, splitIdx).trim()
  const bodyRaw = sanitized.substring(splitIdx)

  const statusPart = headerRaw
    .split(/Điểm rủi ro tổng hợp|Tỷ lệ đồng thuận/i)[0]
    .trim()
  const verdictText = statusPart
    .replace(/\*\*/g, "")
    .replace(/\.\s*$/, "")
    .trim()

  const riskScoreMatch = headerRaw.match(
    /(?:Điểm rủi ro tổng hợp|Tỷ lệ đồng thuận)[^:.]*:\s*([\d.]+(?:\/100|%)\.?)/i
  )
  const riskScoreText = riskScoreMatch
    ? riskScoreMatch[1].replace(/\.$/, "").replace(/%$/, "/100")
    : ""

  const specRegex = /-\s*\*\*(.*?)\*\*:\s*([\s\S]*?)(?=(?:-\s*\*\*|$))/g
  const specialists: { title: string; model: string; content: string }[] = []
  let m: RegExpExecArray | null

  while ((m = specRegex.exec(bodyRaw)) !== null) {
    const rawRole = m[1].trim()
    const content = m[2].trim().replace(/\*\*/g, "")
    const modelMatch = rawRole.match(/^(.*?)\s*\(([^)]+)\)$/)
    let title = modelMatch ? modelMatch[1].trim() : rawRole
    const model = modelMatch ? modelMatch[2].trim() : ""

    if (/Cyber-Financial|Banking Security|Pháp Y|Tài Chính/i.test(title)) {
      title = "Pháp y Tài chính & Dòng tiền"
    } else if (
      /Psycholinguistic|Slang Profiler|Tâm Lý|Thao Túng/i.test(title)
    ) {
      title = "Tâm lý & Thao túng xã hội"
    } else if (
      /Public Defender|Anti-False-Positive|Biện Hộ|Bảo Vệ/i.test(title)
    ) {
      title = "Phản biện & Chống cảnh báo giả"
    }

    specialists.push({ title, model, content })
  }

  return (
    <div className="mt-3 space-y-3">
      {(verdictText || riskScoreText) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {verdictText && (
            <span className="rounded-md bg-muted px-2 py-0.5 font-semibold text-foreground">
              {verdictText}
            </span>
          )}
          {riskScoreText && (
            <span className="rounded-md bg-sky-500/10 px-2 py-0.5 font-medium text-sky-800 tabular-nums dark:text-sky-300">
              Điểm rủi ro AI: <strong>{riskScoreText}</strong>
            </span>
          )}
        </div>
      )}

      <div className="divide-y divide-border/70 border-t border-border/70">
        {specialists.map((spec, idx) => (
          <div key={idx} className="space-y-1 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-foreground">{spec.title}</span>
              {spec.model && (
                <span className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                  {spec.model}
                </span>
              )}
            </div>
            <p className="max-w-[65ch] leading-relaxed text-muted-foreground">
              {spec.content}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

interface ScamEvidenceTechnicalPanelProps {
  data: CheckScanResponse
}

export function ScamEvidenceTechnicalPanel({
  data,
}: ScamEvidenceTechnicalPanelProps) {
  const council = data.council_deliberation
  const features = data.deterministic_features

  return (
    <motion.div
      key="panel-technical"
      role="tabpanel"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-4 text-xs text-muted-foreground"
    >
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border/70 bg-muted/25 p-3 dark:border-white/10">
          <dt className="flex items-center gap-1.5 text-muted-foreground">
            <Cpu aria-hidden="true" size={14} className="text-primary" />
            <span>Mô hình thực thi</span>
          </dt>
          <dd className="mt-1 font-mono font-semibold text-foreground">
            {data.engine_details?.model_name || "ScamShield Core"}
          </dd>
        </div>

        <div className="rounded-lg border border-border/70 bg-muted/25 p-3 dark:border-white/10">
          <dt className="text-muted-foreground">Thời gian phản hồi</dt>
          <dd className="mt-1 font-mono font-semibold text-foreground tabular-nums">
            {Math.round(data.execution_time_ms)} ms
          </dd>
        </div>

        <div className="rounded-lg border border-border/70 bg-muted/25 p-3 dark:border-white/10">
          <dt className="flex items-center gap-1.5 text-muted-foreground">
            <ShieldCheck aria-hidden="true" size={14} />
            <span>Mã phiên quét</span>
          </dt>
          <dd className="mt-1 font-mono font-semibold text-foreground tabular-nums">
            {data.scan_id}
          </dd>
        </div>
      </dl>

      {council?.final_synthesis && (
        <div className="border-t border-border/70 pt-3">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <FileText aria-hidden="true" size={15} className="text-primary" />
            <span>Toàn văn tổng hợp AI</span>
          </div>
          <FormattedCouncilSynthesis text={council.final_synthesis} />
        </div>
      )}

      {features?.visobert_token_attribution &&
        features.visobert_token_attribution.length > 0 && (
          <div className="space-y-2 border-t border-border/70 pt-3">
            <p className="font-semibold text-foreground">
              Trọng số từ khóa (ViSoBERT Attention)
            </p>
            <div className="flex flex-wrap gap-2">
              {features.visobert_token_attribution.map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 font-mono text-xs"
                >
                  <span className="text-foreground">
                    &ldquo;{item.token}&rdquo;
                  </span>
                  <span className="rounded bg-rose-500/10 px-1 font-semibold text-rose-700 tabular-nums dark:text-rose-300">
                    +{(item.weight ?? 0).toFixed(2)}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
    </motion.div>
  )
}
