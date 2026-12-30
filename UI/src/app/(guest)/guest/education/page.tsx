"use client"

import React from "react"
import {
  SquaresFour,
  Tag,
  Warning,
  VideoCamera,
  ChatCircleText,
  PhoneCall,
  Eye,
  Target,
  ShieldCheck,
} from "@phosphor-icons/react"
import type { Icon } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import { useEducationHub } from "@/features/education/hooks/use-education-hub"
import { PageInfoTooltip } from "@/components/shared/page-info-tooltip"
import { EmptySearchState } from "@/components/shared/empty-search-state"
import { ErrorRecoveryWidget } from "@/components/shared/error-recovery-widget"
import {
  useScamCheckTheme,
  type ScamCheckThemeConfig,
} from "@/components/features/check/scam-check-theme"
import { ScamAmbientBackdrop } from "@/components/features/check/scam-ambient-backdrop"
import { ScamTactileSurface } from "@/components/features/check/scam-tactile-surface"
import type {
  EducationCategory,
  EducationChannelType,
  EducationContent,
} from "@/features/education/types/education.types"

const THEMES = [
  { text: "text-red-500", bg: "bg-red-50" },
  { text: "text-indigo-500", bg: "bg-indigo-50" },
  { text: "text-blue-500", bg: "bg-blue-50" },
  { text: "text-amber-600", bg: "bg-amber-50" },
]

const CHANNEL_ICONS: Record<EducationChannelType, Icon> = {
  SMS: ChatCircleText,
  VIDEO: VideoCamera,
  CHAT: ChatCircleText,
  CALL: PhoneCall,
}

export default function GuestEducationHubPage() {
  const { theme } = useScamCheckTheme()
  const { hub, loading, error, categoryCode, setCategoryCode, reload } =
    useEducationHub()

  return (
    <ScamAmbientBackdrop
      theme={theme}
      className="flex min-h-screen w-full flex-col items-center pb-20"
    >
      <HeroSection
        theme={theme}
        categories={hub?.filters.categories ?? []}
        activeCode={categoryCode}
        onSelect={setCategoryCode}
      />
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !hub ? (
        <LibrarySkeleton />
      ) : (
        <LibrarySection
          scenarios={hub.scenarios}
          total={hub.totalScenarios}
          loading={loading}
          activeCategoryLabel={
            hub.filters.categories.find((c) => c.code === categoryCode)?.name
          }
          onResetCategory={() => setCategoryCode(undefined)}
        />
      )}
    </ScamAmbientBackdrop>
  )
}

function HeroSection({
  theme,
  categories,
  activeCode,
  onSelect,
}: {
  theme: ScamCheckThemeConfig
  categories: EducationCategory[]
  activeCode: string | undefined
  onSelect: (code: string | undefined) => void
}) {
  const filters: { code: string | undefined; label: string; icon: Icon }[] = [
    { code: undefined, label: "Tất cả", icon: SquaresFour },
    ...categories.map((c) => ({ code: c.code, label: c.name, icon: Tag })),
  ]

  return (
    <section className="relative mx-auto w-full max-w-7xl px-4 pt-10 pb-8">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-heading text-2xl font-bold tracking-[-0.025em] text-foreground sm:text-3xl">
            Học Viện Phòng Chống Lừa Đảo
          </h1>
          <PageInfoTooltip
            label="Thông tin học viện phòng chống lừa đảo"
            text="Nhận diện thủ đoạn công nghệ cao và bảo vệ gia đình trên không gian mạng."
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filters.map((filter) => {
            const active = activeCode === filter.code
            return (
              <button
                key={filter.code ?? "all"}
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(filter.code)}
                className={cn(
                  "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  active
                    ? cn("border-transparent shadow-xs", theme.ctaButton)
                    : theme.secondaryButton
                )}
              >
                <filter.icon weight={active ? "fill" : "bold"} size={15} />
                {filter.label}
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function LibrarySection({
  scenarios,
  total,
  loading,
  activeCategoryLabel,
  onResetCategory,
}: {
  scenarios: EducationContent[]
  total: number
  loading: boolean
  activeCategoryLabel?: string
  onResetCategory: () => void
}) {
  return (
    <section className="mx-auto mb-16 w-full max-w-7xl px-4">
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <h2 className="font-heading text-xl font-bold text-foreground sm:text-2xl">
          Thư viện giải phẫu thủ đoạn
        </h2>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Hiển thị {scenarios.length} ca thực địa mới nhất
          {total > scenarios.length ? ` (trên tổng ${total} ca)` : ""}
        </p>
      </div>

      {scenarios.length === 0 ? (
        <div className="py-8">
          <EmptySearchState
            title={
              activeCategoryLabel
                ? `Chưa có ca nào thuộc “${activeCategoryLabel}”`
                : "Chưa có ca giải phẫu nào"
            }
            subtitle={
              activeCategoryLabel
                ? "Bỏ bộ lọc danh mục để xem toàn bộ thư viện thủ đoạn thực địa"
                : "Thư viện đang được cập nhật thêm các tình huống mới"
            }
            suggestions={
              activeCategoryLabel
                ? [
                    {
                      id: "reset-category",
                      filterLabel: activeCategoryLabel,
                      resultHint: "Xem tất cả danh mục",
                      onLoosen: onResetCategory,
                    },
                  ]
                : []
            }
          />
        </div>
      ) : (
        <div
          className={cn(
            "grid grid-cols-1 gap-6 transition-opacity lg:grid-cols-2",
            loading && "pointer-events-none opacity-60"
          )}
        >
          {scenarios.map((scenario, index) => (
            <ScenarioCard key={scenario.id} scenario={scenario} index={index} />
          ))}
        </div>
      )}
    </section>
  )
}

function HighlightedMessage({
  message,
  highlight,
}: {
  message: string
  highlight?: string
}) {
  if (!highlight || !message.includes(highlight)) return <>{message}</>
  const [before, ...rest] = message.split(highlight)
  return (
    <>
      {before}
      <span className="text-red-500 underline decoration-red-300 underline-offset-2">
        {highlight}
      </span>
      {rest.join(highlight)}
    </>
  )
}

function ScenarioCard({
  scenario,
  index,
}: {
  scenario: EducationContent
  index: number
}) {
  const theme = THEMES[index % THEMES.length]
  const content = scenario.structuredContent
  const example = content?.example
  const ChannelIcon = example?.channelType
    ? CHANNEL_ICONS[example.channelType]
    : ChatCircleText

  const insights = [
    {
      label: "NHẬN DIỆN",
      items: content?.recognitionSigns ?? [],
      icon: Eye,
      color: theme.text,
    },
    {
      label: "MỤC TIÊU",
      items: content?.scammerGoal ? [content.scammerGoal] : [],
      icon: Target,
      color: "text-orange-500",
    },
    {
      label: "HÀNH ĐỘNG",
      items: content?.recommendedActions ?? [],
      icon: ShieldCheck,
      color: "text-blue-500",
    },
  ].filter((i) => i.items.length > 0)

  return (
    <ScamTactileSurface className="group flex h-full flex-col overflow-hidden transition-shadow hover:shadow-xl">
      <div
        className={cn(
          "flex items-center justify-between border-b border-black/5 px-7 py-5 md:px-8 dark:border-white/5",
          theme.bg
        )}
      >
        <div className="flex items-center gap-2">
          <Warning weight="fill" className={cn("text-lg", theme.text)} />
          <span
            className={cn(
              "text-[10px] font-bold tracking-widest uppercase",
              theme.text
            )}
          >
            {scenario.tag ?? scenario.category?.name ?? "THỦ ĐOẠN"}
          </span>
        </div>
        {scenario.badgeLabel && (
          <span
            className={cn(
              "rounded-full bg-white px-3 py-1 text-[10px] font-bold tracking-wider whitespace-nowrap uppercase shadow-sm dark:bg-slate-900",
              theme.text
            )}
          >
            {scenario.badgeLabel}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-7 pt-6 md:p-8">
        <h3 className="mb-2 text-[19px] leading-snug font-bold text-slate-900 transition-colors group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
          {scenario.title}
        </h3>
        {scenario.summary && (
          <p className="mb-6 text-[13px] leading-relaxed font-medium text-slate-500 dark:text-slate-400">
            {scenario.summary}
          </p>
        )}

        {example?.message && (
          <div className="mb-6 rounded-2xl border border-indigo-100 bg-indigo-50/80 p-4 dark:border-indigo-700/50 dark:bg-indigo-800/50">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                <ChannelIcon weight="fill" className="text-slate-400" />
                {example.senderName}
              </div>
              <span className="text-[10px] font-bold text-slate-400">
                {example.displayTime}
              </span>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white p-3.5 text-[13px] leading-relaxed font-medium text-slate-700 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <HighlightedMessage
                message={example.message}
                highlight={example.highlightedText}
              />
            </div>
          </div>
        )}

        {insights.length > 0 && (
          <div className="mt-auto grid grid-cols-1 gap-3 md:grid-cols-3">
            {insights.map((insight) => (
              <div
                key={insight.label}
                className="flex flex-col rounded-xl border border-indigo-100 bg-indigo-50 p-4 dark:border-indigo-700/50 dark:bg-indigo-800/30"
              >
                <div
                  className={cn(
                    "mb-2 flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase",
                    insight.color
                  )}
                >
                  <insight.icon weight="bold" className="text-sm" />
                  {insight.label}
                </div>
                {insight.items.length === 1 ? (
                  <p className="text-xs leading-relaxed font-medium text-slate-600 dark:text-slate-400">
                    {insight.items[0]}
                  </p>
                ) : (
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed font-medium text-slate-600 dark:text-slate-400">
                    {insight.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </ScamTactileSurface>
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
      <ErrorRecoveryWidget
        headerTitle="Học viện phòng chống lừa đảo"
        title="Không thể tải thư viện tình huống"
        message={message}
        onRetry={onRetry}
      />
    </div>
  )
}

function LibrarySkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-7xl animate-pulse grid-cols-1 gap-6 px-4 lg:grid-cols-2">
      {[0, 1].map((i) => (
        <div
          key={i}
          className="h-96 rounded-lg bg-slate-100 dark:bg-slate-800"
        />
      ))}
    </div>
  )
}
