"use client"

import { ReportSummaryMetrics } from "@/features/report/types/report.types"
import { CompactStatsStrip } from "@/components/shared/compact-stats-strip"

interface ReportMetricsCardsProps {
  metrics?: ReportSummaryMetrics
  isLoading?: boolean
}

export function ReportMetricsCards({
  metrics,
  isLoading = false,
}: ReportMetricsCardsProps) {
  if (isLoading || !metrics) {
    return <CompactStatsStrip items={[]} isLoading skeletonCount={4} />
  }

  return (
    <CompactStatsStrip
      items={[
        {
          label: "Đã gửi",
          value: metrics.totalReports.toLocaleString("vi-VN"),
        },
        {
          label: "Vào Blacklist",
          value: metrics.blacklistedCount.toLocaleString("vi-VN"),
          valueClassName: "text-emerald-700 dark:text-emerald-400",
        },
        {
          label: "Chính xác",
          value: `${metrics.accuracyRate}%`,
        },
        {
          label: "Điểm uy tín",
          value: metrics.reputationPoints.toLocaleString("vi-VN"),
        },
      ]}
    />
  )
}
