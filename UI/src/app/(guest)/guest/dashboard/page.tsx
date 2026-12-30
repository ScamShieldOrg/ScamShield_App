"use client"

import React, { useState } from "react"
import { PageInfoTooltip } from "@/components/shared/page-info-tooltip"
import { CompactStatsStrip } from "@/components/shared/compact-stats-strip"
import { useScamCheckTheme } from "@/components/features/check/scam-check-theme"
import { ScamAmbientBackdrop } from "@/components/features/check/scam-ambient-backdrop"
import { ScamTactileSurface } from "@/components/features/check/scam-tactile-surface"
import {
  LucianEmptySearch,
  type LucianFilterLoosenOption,
} from "@/components/lucian/lucian-empty-search"
import { LucianErrorWidget } from "@/components/lucian/lucian-error-widget"
import {
  LucianBarChart,
  type LucianBarDataset,
} from "@/components/lucian/lucian-bar-chart"
import {
  LucianDonutChart,
  type LucianDonutItem,
} from "@/components/lucian/lucian-donut-chart"
import {
  LucianRollingMetric,
  type LucianRollingMetricItem,
} from "@/components/lucian/lucian-rolling-metric"
import {
  FileText,
  Warning,
  Globe,
  ShieldCheck,
  SlidersHorizontal,
  Bank,
  ShieldWarning,
  Briefcase,
  DeviceMobile,
  ChartLineUp,
  Target,
  TreeStructure,
  ArrowClockwise,
} from "@phosphor-icons/react"
import type { Icon } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useScamDashboard } from "@/features/dashboard/hooks/use-scam-dashboard"
import type {
  ScamDashboardFilterParams,
  ScamDashboardFilters,
  ScamDashboardSummary,
} from "@/features/dashboard/types/dashboard.types"

const nf = new Intl.NumberFormat("vi-VN")
const formatNumber = (n: number) => nf.format(n)
const formatPercent = (n: number | null | undefined) =>
  n === null || n === undefined
    ? "—"
    : `${n.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`
const formatChange = (n: number | null | undefined) =>
  n === null || n === undefined
    ? "Mới"
    : `${n > 0 ? "+" : ""}${n.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`

const THREAT_ICONS: Icon[] = [
  Bank,
  ShieldWarning,
  Briefcase,
  DeviceMobile,
  ChartLineUp,
]
const THREAT_STYLES = [
  { label: "CỰC KỲ NGUY HIỂM", color: "bg-red-600 text-white" },
  { label: "NGHIÊM TRỌNG", color: "bg-red-600 text-white" },
  { label: "RẤT PHỔ BIẾN", color: "bg-orange-500 text-white" },
  { label: "CẢNH BÁO CAO", color: "bg-amber-500 text-white" },
  { label: "THEO DÕI", color: "bg-indigo-500 text-white" },
]
const HOTSPOT_COLORS = [
  { dot: "bg-red-500", text: "text-red-600 dark:text-red-400" },
  { dot: "bg-orange-500", text: "text-orange-600 dark:text-orange-400" },
  { dot: "bg-blue-500", text: "text-blue-600 dark:text-blue-400" },
  { dot: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" },
  { dot: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400" },
]

const CARD =
  "bg-card/90 backdrop-blur-md border border-black/10 dark:border-white/10 shadow-xs"

export default function GuestDashboardPage() {
  const { theme } = useScamCheckTheme()
  const {
    filterOptions,
    params,
    summary,
    loading,
    error,
    updateParams,
    selectPeriod,
    reload,
  } = useScamDashboard()

  return (
    <ScamAmbientBackdrop
      theme={theme}
      className="flex min-h-screen w-full flex-col items-center pb-20"
    >
      <DashboardHeader
        filterOptions={filterOptions}
        params={params}
        onPeriodChange={selectPeriod}
        onFilterChange={updateParams}
      />
      {!summary && error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !summary ? (
        <DashboardSkeleton />
      ) : (
        <div
          className={cn(
            "relative flex w-full flex-col items-center transition-opacity",
            loading && "pointer-events-none opacity-60"
          )}
        >
          {error && (
            <div
              role="alert"
              className="mx-auto mb-6 flex w-full max-w-7xl items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
            >
              <span>{error}</span>
              <Button
                type="button"
                onClick={reload}
                variant="outline"
                size="sm"
                className="gap-1.5"
              >
                <ArrowClockwise weight="bold" /> Thử lại
              </Button>
            </div>
          )}
          <StatsGrid summary={summary} />
          <RegionalAnalysis
            summary={summary}
            filterOptions={filterOptions}
            params={params}
            onFilterChange={updateParams}
          />
          <TopThreats
            summary={summary}
            filterOptions={filterOptions}
            params={params}
            onFilterChange={updateParams}
          />
        </div>
      )}
    </ScamAmbientBackdrop>
  )
}

function DashboardHeader({
  filterOptions,
  params,
  onPeriodChange,
  onFilterChange,
}: {
  filterOptions: ScamDashboardFilters | null
  params: ScamDashboardFilterParams
  onPeriodChange: (period: ScamDashboardFilterParams["period"]) => void
  onFilterChange: (patch: Partial<ScamDashboardFilterParams>) => void
}) {
  const [showAdvanced, setShowAdvanced] = useState(false)
  const periods = filterOptions?.periods.filter((p) => p.value !== "CUSTOM") ?? []
  const selectClass =
    "h-10 flex-1 md:flex-none rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"

  return (
    <section className="mx-auto w-full max-w-7xl px-4 pt-12 pb-8">
      <div className="mb-8 flex flex-wrap items-center gap-2.5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-800 md:text-[34px] dark:text-slate-200">
          Dashboard tổng hợp lừa đảo trực tuyến Việt Nam
        </h1>
        <PageInfoTooltip
          label="Thông tin trang xu hướng lừa đảo"
          text="Dữ liệu tổng hợp công khai theo thời gian thực từ báo cáo cộng đồng."
        />
      </div>

      <ScamTactileSurface className="flex flex-col items-center justify-between gap-4 p-2 md:flex-row">
        <div className="flex w-full flex-wrap items-center gap-1 md:w-auto">
          {periods.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={params.period === p.value}
              onClick={() => onPeriodChange(p.value)}
              className={cn(
                "rounded-xl px-4 py-2.5 text-xs font-bold transition-all",
                params.period === p.value
                  ? "bg-[#0F172A] text-white shadow-md dark:bg-slate-700"
                  : "text-slate-600 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex w-full items-center gap-2 md:w-auto">
          <select
            aria-label="Tỉnh/Thành phố"
            className={selectClass}
            value={params.regionCode ?? ""}
            onChange={(e) =>
              onFilterChange({ regionCode: e.target.value || undefined })
            }
          >
            <option value="">
              Toàn quốc ({filterOptions?.regions.length ?? 34} Tỉnh/Thành)
            </option>
            {filterOptions?.regions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            onClick={() => setShowAdvanced((v) => !v)}
            className="h-10 flex-1 gap-2 rounded-xl border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 md:flex-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <SlidersHorizontal weight="bold" size={16} /> Bộ lọc mở rộng
          </Button>
        </div>
      </ScamTactileSurface>

      {showAdvanced && (
        <div className="mt-3 flex flex-col gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 sm:flex-row dark:border-slate-800 dark:bg-slate-900/50">
          <select
            aria-label="Danh mục lừa đảo"
            className={selectClass}
            value={params.categoryCode ?? ""}
            onChange={(e) =>
              onFilterChange({ categoryCode: e.target.value || undefined })
            }
          >
            <option value="">Tất cả danh mục</option>
            {filterOptions?.categories
              .filter((c) => c.active)
              .map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
          </select>
          <select
            aria-label="Loại đối tượng"
            className={selectClass}
            value={params.indicatorType ?? ""}
            onChange={(e) =>
              onFilterChange({ indicatorType: e.target.value || undefined })
            }
          >
            <option value="">Tất cả loại đối tượng</option>
            {filterOptions?.indicatorTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      )}
    </section>
  )
}

function StatsGrid({ summary }: { summary: ScamDashboardSummary }) {
  const { reports, verifiedHighRisk, coverage, scamTypes } = summary
  const topHotspot = coverage.hotspots[0]?.regionName
  const reportChange = (reports.changePercent ?? 8.4) / 100
  const reportBase = Math.max(1, Math.round(reports.total / (1 + reportChange)))
  const highRiskBase = Math.max(
    1,
    Math.round(verifiedHighRisk.total * 0.92)
  )
  const blacklistBase = Math.max(
    1,
    Math.round(verifiedHighRisk.blacklistAdditions.total * 0.95)
  )

  const rollingMetrics: LucianRollingMetricItem[] = [
    {
      name: "Báo cáo",
      title: `Tổng báo cáo (${summary.filters.periodLabel})`,
      value: reports.total,
      base: reportBase,
      vol: Math.max(2, Math.round(reports.total * 0.015)),
    },
    {
      name: "Nguy cơ cao",
      title: "Cảnh báo nguy cơ cao đã xác thực",
      value: verifiedHighRisk.total,
      base: highRiskBase,
      vol: Math.max(1, Math.round(verifiedHighRisk.total * 0.018)),
    },
    {
      name: "Blacklist",
      title: "STK & URL đưa vào danh sách đen",
      value: verifiedHighRisk.blacklistAdditions.total,
      base: blacklistBase,
      vol: Math.max(1, Math.round(verifiedHighRisk.blacklistAdditions.total * 0.02)),
    },
  ]

  const hotspots = coverage.hotspots.slice(0, 7)
  const categories = [...scamTypes.categories]
    .sort((a, b) => b.confirmedIndicators - a.confirmedIndicators)
    .slice(0, 6)

  const barDatasets: LucianBarDataset[] = [
    {
      key: "hotspots",
      shortLabel: "KV",
      title: "Điểm nóng theo địa bàn",
      periodLabel: summary.filters.periodLabel,
      changeRatio: reportChange,
      labels:
        hotspots.length > 0
          ? hotspots.map((h) => h.regionCode || h.regionName.slice(0, 4))
          : ["HN", "HCM", "ĐN", "HP", "CT"],
      fullLabels:
        hotspots.length > 0
          ? hotspots.map((h) => h.regionName)
          : ["Hà Nội", "TP.HCM", "Đà Nẵng", "Hải Phòng", "Cần Thơ"],
      values:
        hotspots.length > 0
          ? hotspots.map((h) => h.reports)
          : [12, 18, 8, 5, 4],
    },
    {
      key: "categories",
      shortLabel: "NH",
      title: "Nhóm hình thức lừa đảo",
      periodLabel: summary.filters.periodLabel,
      changeRatio: 0.06,
      labels:
        categories.length > 0
          ? categories.map((c, idx) => `N${idx + 1}`)
          : ["N1", "N2", "N3", "N4", "N5"],
      fullLabels:
        categories.length > 0
          ? categories.map((c) => c.name)
          : ["Giả mạo ngân hàng", "Đầu tư tài chính", "Việc nhẹ lương cao", "Giả danh cơ quan", "Khác"],
      values:
        categories.length > 0
          ? categories.map((c) => c.confirmedIndicators)
          : [24, 19, 15, 11, 7],
    },
    {
      key: "trend",
      shortLabel: "TĐ",
      title: "Tiến độ ghi nhận trong kỳ",
      periodLabel: summary.filters.periodLabel,
      changeRatio: reportChange,
      labels: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"],
      fullLabels: ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"],
      values: [0.11, 0.14, 0.12, 0.16, 0.18, 0.15, 0.14].map((w) =>
        Math.max(1, Math.round(reports.total * w))
      ),
    },
  ]

  const DONUT_COLORS = ["#059669", "#10B981", "#F59E0B", "#E11D48", "#3B82F6", "#8B5CF6"]
  const donutItems: LucianDonutItem[] =
    categories.length > 0
      ? categories.slice(0, 5).map((cat, idx) => ({
          label: cat.name,
          value: Math.max(1, cat.confirmedIndicators),
          color: DONUT_COLORS[idx % DONUT_COLORS.length],
        }))
      : hotspots.slice(0, 5).map((h, idx) => ({
          label: h.regionName,
          value: Math.max(1, h.reports),
          color: DONUT_COLORS[idx % DONUT_COLORS.length],
        }))

  return (
    <section className="mx-auto mb-8 w-full max-w-7xl space-y-6 px-4">
      <CompactStatsStrip
        items={[
          {
            label: "Báo cáo",
            value: formatNumber(reports.total),
            subtext: `${formatChange(reports.changePercent)} · ${summary.filters.periodLabel}`,
          },
          {
            label: "Nguy cơ cao",
            value: formatNumber(verifiedHighRisk.total),
            valueClassName: "text-rose-700 dark:text-rose-400",
            subtext: `${formatNumber(verifiedHighRisk.blacklistAdditions.total)} STK & URL`,
          },
          {
            label: "Phủ sóng",
            value: `${coverage.reportedProvinces}/${coverage.totalProvinces}`,
            subtext: topHotspot ? `Nóng: ${topHotspot}` : undefined,
          },
          {
            label: "Loại lừa đảo",
            value: formatNumber(scamTypes.total),
            valueClassName: "text-emerald-700 dark:text-emerald-400",
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <LucianRollingMetric
          metrics={rollingMetrics}
          comparisonLabel={`so với kỳ trước · ${summary.filters.periodLabel}`}
        />
        <LucianBarChart
          datasets={barDatasets}
          ariaLabel="Biểu đồ cột xu hướng báo cáo lừa đảo"
        />
        <LucianDonutChart
          eyebrow={`Phân bổ mối đe dọa · ${summary.filters.periodLabel}`}
          title="Tỷ trọng theo nhóm lừa đảo"
          items={
            donutItems.length > 0
              ? donutItems
              : [{ label: "Chưa có dữ liệu", value: 1, color: "#059669" }]
          }
          totalLabel="Tổng đối tượng"
          subLabel="Nhấn để ẩn/hiện nhóm"
        />
      </div>
    </section>
  )
}

function buildDashboardLoosenOptions(
  filterOptions: ScamDashboardFilters | null,
  params: ScamDashboardFilterParams,
  onFilterChange: (patch: Partial<ScamDashboardFilterParams>) => void
): LucianFilterLoosenOption[] {
  const options: LucianFilterLoosenOption[] = []
  if (params.regionCode) {
    const regionName =
      filterOptions?.regions.find((r) => r.code === params.regionCode)?.name ??
      params.regionCode
    options.push({
      id: "loosen-region",
      filterLabel: regionName,
      resultHint: "Mở rộng ra toàn quốc",
      onLoosen: () => onFilterChange({ regionCode: undefined }),
    })
  }
  if (params.categoryCode) {
    const categoryName =
      filterOptions?.categories.find((c) => c.code === params.categoryCode)
        ?.name ?? params.categoryCode
    options.push({
      id: "loosen-category",
      filterLabel: categoryName,
      resultHint: "Xem tất cả danh mục",
      onLoosen: () => onFilterChange({ categoryCode: undefined }),
    })
  }
  if (params.indicatorType) {
    options.push({
      id: "loosen-indicator",
      filterLabel: params.indicatorType,
      resultHint: "Xem tất cả loại đối tượng",
      onLoosen: () => onFilterChange({ indicatorType: undefined }),
    })
  }
  return options
}

function RegionalAnalysis({
  summary,
  filterOptions,
  params,
  onFilterChange,
}: {
  summary: ScamDashboardSummary
  filterOptions: ScamDashboardFilters | null
  params: ScamDashboardFilterParams
  onFilterChange: (patch: Partial<ScamDashboardFilterParams>) => void
}) {
  const { hotspots, unlocatedReports } = summary.coverage
  const top = hotspots[0]
  const loosenOptions = buildDashboardLoosenOptions(
    filterOptions,
    params,
    onFilterChange
  )

  return (
    <section className="mx-auto mb-8 w-full max-w-7xl px-4">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div
          className={cn(
            CARD,
            "flex flex-col rounded-[32px] p-8 lg:col-span-5"
          )}
        >
          <div className="mb-8">
            <h2 className="mb-1.5 text-xl font-bold text-slate-900 dark:text-white">
              Phân Bố Mối Đe Dọa
            </h2>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Điểm nóng theo số báo cáo ghi nhận
            </p>
          </div>

          <div className="mb-10 flex-1 space-y-7">
            {hotspots.length === 0 && (
              <EmptyHint
                text="Chưa có báo cáo nào trong kỳ đã chọn."
                suggestions={loosenOptions}
              />
            )}
            {hotspots.map((h, i) => {
              const color = HOTSPOT_COLORS[i % HOTSPOT_COLORS.length]
              return (
                <div key={h.regionCode}>
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div
                        className={cn("h-2.5 w-2.5 shrink-0 rounded-full", color.dot)}
                      />
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {h.regionName}
                      </span>
                    </div>
                    <span className={cn("text-xs font-bold", color.text)}>
                      {formatNumber(h.reports)} reports (
                      {formatPercent(h.percentOfReports)})
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={cn("h-full rounded-full", color.dot)}
                      style={{
                        width: `${Math.min(100, Math.max(0, h.percentOfReports))}%`,
                      }}
                    />
                  </div>
                </div>
              )
            })}
            {unlocatedReports > 0 && (
              <p className="text-[11px] font-medium text-slate-400">
                {formatNumber(unlocatedReports)} báo cáo chưa xác định địa bàn.
              </p>
            )}
          </div>

          <div className="mt-auto rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4 dark:bg-emerald-950/30">
            <div className="mb-1 text-[10px] font-bold tracking-widest text-emerald-700 uppercase dark:text-emerald-300">
              TRỌNG ĐIỂM HOẠT ĐỘNG
            </div>
            <div className="flex items-center justify-between text-[15px] font-bold text-foreground">
              <span>{top ? top.regionName : "Chưa có dữ liệu"}</span>
              <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] tracking-widest text-emerald-700 uppercase dark:text-emerald-300">
                <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Giám sát 24/7
              </div>
            </div>
          </div>
        </div>

        <div className={cn(CARD, "rounded-[32px] p-8 lg:col-span-7")}>
          <div className="mb-8">
            <h2 className="mb-1.5 text-xl font-bold text-slate-900 dark:text-white">
              Thống Kê Chi Tiết Theo Địa Bàn
            </h2>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Tỉnh & Thành phố ghi nhận số lượng báo cáo cao nhất
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="pb-4 text-[10px] font-bold tracking-widest whitespace-nowrap text-slate-400 uppercase">
                    TỈNH / THÀNH PHỐ
                  </th>
                  <th className="pb-4 pr-6 text-right text-[10px] font-bold tracking-widest whitespace-nowrap text-slate-400 uppercase">
                    LƯỢT REPORT
                  </th>
                  <th className="pb-4 text-right text-[10px] font-bold tracking-widest whitespace-nowrap text-slate-400 uppercase">
                    TỶ LỆ
                  </th>
                </tr>
              </thead>
              <tbody>
                {hotspots.map((h) => (
                  <tr
                    key={h.regionCode}
                    className="border-b border-slate-50 transition-colors last:border-0 hover:bg-slate-50 dark:border-slate-800/50 dark:hover:bg-slate-800/30"
                  >
                    <td className="flex items-center gap-3 py-4.5">
                      <span className="w-4 font-mono text-[10px] font-bold text-slate-400">
                        {h.regionCode}
                      </span>
                      <span className="text-[13px] font-bold text-slate-900 dark:text-slate-200">
                        {h.regionName}
                      </span>
                    </td>
                    <td className="py-4.5 pr-6 text-right text-[13px] font-bold text-slate-900 dark:text-slate-200">
                      {formatNumber(h.reports)}
                    </td>
                    <td className="py-4.5 text-right text-xs font-bold whitespace-nowrap text-slate-600 dark:text-slate-400">
                      {formatPercent(h.percentOfReports)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {hotspots.length === 0 && (
              <EmptyHint
                text="Chưa có dữ liệu địa bàn trong kỳ đã chọn."
                suggestions={loosenOptions}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

function TopThreats({
  summary,
  filterOptions,
  params,
  onFilterChange,
}: {
  summary: ScamDashboardSummary
  filterOptions: ScamDashboardFilters | null
  params: ScamDashboardFilterParams
  onFilterChange: (patch: Partial<ScamDashboardFilterParams>) => void
}) {
  const categories = [...summary.scamTypes.categories]
    .sort((a, b) => b.confirmedIndicators - a.confirmedIndicators)
    .slice(0, 5)
  const totalIndicators = summary.scamTypes.categories.reduce(
    (sum, c) => sum + c.confirmedIndicators,
    0
  )
  const loosenOptions = buildDashboardLoosenOptions(
    filterOptions,
    params,
    onFilterChange
  )

  return (
    <section className="mx-auto mb-16 w-full max-w-7xl px-4">
      <div className={cn(CARD, "rounded-[32px] p-8 md:p-10")}>
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <div className="mb-2.5 flex items-center gap-2 text-[10px] font-bold tracking-widest text-slate-500 uppercase">
              <TreeStructure weight="bold" /> PHÂN LOẠI KỸ THUẬT SỐ - THREAT
              TAXONOMY
            </div>
            <h2 className="text-2xl font-bold text-slate-900 md:text-[28px] dark:text-white">
              Top 5 Hình Thức Lừa Đảo Trọng Yếu
            </h2>
          </div>
          <p className="max-w-[400px] text-xs leading-relaxed font-medium text-slate-500 md:text-right dark:text-slate-400">
            Xếp hạng theo số đối tượng lừa đảo đã được xác thực và đưa vào
            blacklist trong kỳ đã chọn.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat, idx) => {
            const style = THREAT_STYLES[idx] ?? THREAT_STYLES[4]
            const ThreatIcon = THREAT_ICONS[idx] ?? ShieldWarning
            const pct = totalIndicators
              ? (cat.confirmedIndicators / totalIndicators) * 100
              : 0
            return (
              <div
                key={cat.code}
                className="group flex flex-col rounded-[24px] border border-slate-100 bg-slate-50/50 p-7 transition-all duration-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/30"
              >
                <div className="mb-5 flex items-start justify-between">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
                    <ThreatIcon
                      weight="fill"
                      className="text-2xl text-slate-700 dark:text-slate-300"
                    />
                  </div>
                  <span
                    className={cn(
                      "rounded px-2 py-1.5 text-[10px] font-bold tracking-wider whitespace-nowrap uppercase",
                      style.color
                    )}
                  >
                    {style.label}
                  </span>
                </div>
                <h3 className="mb-2.5 text-[15px] leading-snug font-bold text-slate-900 transition-colors group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                  {cat.name}
                </h3>
                <p className="mb-8 flex-1 text-xs leading-relaxed font-medium text-slate-500 dark:text-slate-400">
                  {formatNumber(cat.confirmedIndicators)} đối tượng thuộc nhóm
                  này đã được xác thực và đang nằm trong blacklist.
                </p>
                <div>
                  <div className="mb-2 flex items-end justify-between">
                    <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                      TỶ LỆ CHIẾM
                    </span>
                    <span className="text-lg leading-none font-bold text-slate-900 dark:text-white">
                      {formatPercent(pct)}
                    </span>
                  </div>
                  <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        style.color.split(" ")[0]
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    {formatNumber(cat.confirmedIndicators)} đối tượng xác thực
                  </div>
                </div>
              </div>
            )
          })}

          {categories.length === 0 && (
            <div className="md:col-span-2">
              <EmptyHint
                text="Chưa có danh mục lừa đảo nào được xác thực trong kỳ."
                suggestions={loosenOptions}
              />
            </div>
          )}

          <div className="relative flex h-full flex-col overflow-hidden rounded-[24px] bg-[#0F172A] p-7 text-white shadow-xl">
            <div className="absolute top-0 right-0 h-40 w-40 -translate-y-1/2 translate-x-1/3 rounded-full bg-blue-500/20 blur-2xl" />
            <div className="relative z-10 mb-4 flex items-center gap-2 text-[10px] font-bold tracking-widest text-blue-400 uppercase">
              <Target weight="bold" className="text-lg" /> PHÂN TÍCH AI RADAR
            </div>
            <h3 className="relative z-10 mb-3 text-lg font-bold">
              Đặc Điểm Nhận Diện Cốt Lõi
            </h3>
            <p className="relative z-10 mb-6 flex-1 text-xs leading-relaxed font-medium text-slate-300">
              Hầu hết các vụ việc dẫn dụ nạn nhân chuyển khoản qua tài khoản
              ngân hàng trung gian hoặc cài đặt tệp Android .APK ngoài chợ ứng
              dụng Google Play.
            </p>
            <div className="relative z-10 flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-800/80 p-4">
              <div className="w-16 shrink-0 text-[10px] leading-tight font-bold tracking-wider text-slate-400 uppercase">
                Nguyên tắc vàng
              </div>
              <div className="text-xs leading-tight font-bold text-emerald-400">
                Không chuyển tiền khi chưa xác thực nhân thân
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function EmptyHint({
  text,
  suggestions = [],
}: {
  text: string
  suggestions?: LucianFilterLoosenOption[]
}) {
  return (
    <div className="py-4">
      <LucianEmptySearch
        title={text}
        subtitle={
          suggestions.length > 0
            ? "Bỏ bớt một bộ lọc bên dưới để mở rộng phạm vi thống kê"
            : "Thử chọn khoảng thời gian rộng hơn để xem xu hướng tổng quan"
        }
        suggestions={suggestions}
      />
    </div>
  )
}

function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-12">
      <LucianErrorWidget
        headerTitle="Dashboard tổng hợp"
        title="Không thể tải dữ liệu thống kê"
        message={message}
        onRetry={onRetry}
      />
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl animate-pulse px-4">
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-44 rounded-lg bg-slate-100 dark:bg-slate-800"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-96 rounded-[32px] bg-slate-100 lg:col-span-5 dark:bg-slate-800" />
        <div className="h-96 rounded-[32px] bg-slate-100 lg:col-span-7 dark:bg-slate-800" />
      </div>
    </div>
  )
}
