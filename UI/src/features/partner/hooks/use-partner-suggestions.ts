"use client"
import { useEffect, useRef, useState } from "react"
import { getModeratorReportById, requestEvidenceAnalysis } from "@/features/moderator/services/moderator-report.service"
import { getIncidentPartnerSuggestions, incidentError } from "../services/partner-incident.service"
import type { PartnerSuggestion, PartnerSuggestionContext } from "../types/partner-incident.types"

export function usePartnerSuggestions(context: PartnerSuggestionContext) {
  const key = JSON.stringify(context)
  const attempted = useRef(new Set<string>())
  const [revision, setRevision] = useState(0)
  const [snapshot, setSnapshot] = useState<{
    key: string; revision: number; data?: PartnerSuggestion[]; error?: string; notice?: string
  }>()
  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const source = JSON.parse(key) as PartnerSuggestionContext
    let polls = 0
    let notice: string | undefined
    async function run() {
      try {
        if ("reportId" in source) {
          try {
            const report = await getModeratorReportById(source.reportId)
            if (!live) return
            let pending = false
            for (const evidence of report.evidences ?? []) {
              if (evidence.analysisStatus === "PENDING") pending = true
              const token = `${source.reportId}:${evidence.rawId}`
              if (evidence.rawId &&
                  (evidence.analysisStatus === "FAILED" || evidence.analysisStatus === "NOT_ANALYZED") &&
                  !attempted.current.has(token)) {
                attempted.current.add(token)
                try {
                  await requestEvidenceAnalysis(source.reportId, evidence.rawId)
                  pending = true
                } catch {
                  notice = "Không thể phân tích lại một số bằng chứng. Gợi ý sử dụng nội dung hiện có."
                }
                if (!live) return
              }
            }
            if (pending && polls++ < 60) {
              setSnapshot({ key, revision, notice: "Đang đọc bằng chứng để cập nhật gợi ý đối tác…" })
              timer = setTimeout(run, 3000)
              return
            }
            if (pending) notice = "Phân tích bằng chứng chưa hoàn tất. Gợi ý sử dụng nội dung hiện có."
          } catch {
            notice = "Chưa cập nhật được trạng thái bằng chứng. Gợi ý sử dụng nội dung hiện có."
          }
        }
        if (!live) return
        const data = await getIncidentPartnerSuggestions(source)
        if (live) setSnapshot({ key, revision, data, notice })
      } catch (error) {
        if (live) setSnapshot({ key, revision, error: incidentError(error) })
      }
    }
    void run()
    return () => { live = false; clearTimeout(timer) }
  }, [key, revision])
  const current = snapshot?.key === key && snapshot.revision === revision ? snapshot : undefined
  return { data: current?.data, error: current?.error, notice: current?.notice,
    retry: () => setRevision(value => value + 1) }
}
