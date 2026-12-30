"use client"

import Link from "next/link"
import { ArrowClockwise, ArrowRight, ShieldCheck } from "@phosphor-icons/react"
import { useUserReputation } from "@/features/check/hooks/use-user-reputation"
import { formatQuotaReset } from "@/features/check/utils/quota-time"
import { cn } from "@/lib/utils"
import { useScamCheckTheme } from "./scam-check-theme"
import { RankBenefitsTable } from "./rank-benefits-table"
import {
  LucianUsageMeter,
  type LucianUsageMeterRow,
} from "@/components/lucian/lucian-usage-meter"

export function UserReputation() {
  const { data, quota, error, isLoading, refresh } = useUserReputation()
  const { theme } = useScamCheckTheme()
  const current = data?.ranks.find((rank) => rank.id === data.rankId)
  const next = data?.nextRank
  const points = data?.reputationPoints ?? 0
  const progress = next
    ? Math.max(
        0,
        Math.min(
          100,
          ((points - (current?.minPoints ?? 0)) /
            (next.minPoints - (current?.minPoints ?? 0))) *
            100
        )
      )
    : 100

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-10 font-sans">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Đóng góp cộng đồng</p>
          <h1 className="font-heading text-2xl font-bold text-foreground sm:text-3xl">
            Hạng uy tín &amp; hạn mức
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Theo dõi điểm uy tín và số lượt kiểm tra được cấp mỗi ngày theo hạng
            của bạn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={isLoading}
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
        >
          <ArrowClockwise aria-hidden="true" size={16} /> Làm mới
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {error} Bấm Làm mới để thử lại.
        </div>
      )}
      {!data && !error && (
        <div
          aria-busy="true"
          role="status"
          className="space-y-4 rounded-xl border border-border p-6"
        >
          <span className="sr-only">Đang tải hạng uy tín</span>
          <div className="h-6 w-40 animate-pulse rounded bg-muted" />
          <div className="h-24 animate-pulse rounded bg-muted" />
        </div>
      )}

      {data && (
        <>
          <section
            aria-labelledby="current-rank"
            className={cn("rounded-xl border p-5 sm:p-6", theme.surfaceCard)}
          >
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="rounded-lg bg-primary/10 p-3 text-primary">
                  <ShieldCheck aria-hidden="true" size={28} weight="duotone" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Hạng hiện tại</p>
                  <h2
                    id="current-rank"
                    className="text-xl font-semibold text-foreground"
                  >
                    {quota?.rankName ?? "Chưa được xếp hạng"}
                  </h2>
                </div>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Điểm uy tín</p>
                <p className="text-3xl font-semibold text-foreground tabular-nums">
                  {points.toLocaleString("vi-VN")}
                </p>
              </div>
            </div>
            <div className="mt-6 space-y-3">
              <p className="text-sm text-muted-foreground">
                {next
                  ? `Còn ${Math.max(0, next.minPoints - points).toLocaleString("vi-VN")} điểm để đạt hạng ${next.name}`
                  : "Bạn đã đạt hạng cao nhất."}
              </p>
              <LucianUsageMeter
                title="Hạn mức & tiến độ uy tín"
                subtitle={
                  quota
                    ? `Hạng ${quota.rankName} · Đặt lại ${formatQuotaReset(quota.resetsAt)} (giờ Việt Nam)`
                    : "Theo dõi tiến độ đóng góp cộng đồng"
                }
                warningText="Lượt kiểm tra hôm nay sắp chạm giới hạn · đóng góp báo cáo để nâng hạng"
                actionHref="/user/report"
                actionLabel="Gửi báo cáo cộng đồng để tăng điểm uy tín"
                rows={
                  [
                    {
                      id: "reputation-progress",
                      label: next ? `Tiến độ lên hạng ${next.name}` : "Tiến độ hạng tối đa",
                      current: Math.round(progress),
                      limit: 100,
                      unit: "%",
                      projected: Math.min(100, Math.round(progress) + 12),
                      warnThreshold: 1.01,
                    },
                    ...(quota
                      ? [
                          {
                            id: "daily-quota",
                            label: "Lượt kiểm tra hôm nay",
                            current: quota.used,
                            limit: Math.max(1, quota.limit),
                            unit: "lượt",
                            projected: Math.min(
                              Math.max(1, quota.limit) * 1.25,
                              quota.used + Math.max(2, Math.round(quota.limit * 0.25))
                            ),
                            overrunNote:
                              "Dự kiến chạm giới hạn hôm nay nếu tiếp tục quét với tần suất hiện tại",
                            warnThreshold: 0.8,
                          },
                        ]
                      : []),
                  ] satisfies LucianUsageMeterRow[]
                }
              />
              <p className="text-xs text-muted-foreground">
                Điểm đóng góp được cập nhật sau khi báo cáo được kiểm duyệt.
              </p>
            </div>
          </section>

          <section
            aria-labelledby="today-quota"
            className={cn("rounded-xl border p-5 sm:p-6", theme.surfaceCard)}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 id="today-quota" className="font-semibold text-foreground">
                  Lượt kiểm tra hôm nay
                </h2>
                <p className="text-sm text-muted-foreground">
                  Đã dùng {quota?.used ?? 0}/{quota?.limit ?? 0} lượt · Còn{" "}
                  <strong className="text-foreground">
                    {quota?.remaining ?? 0}
                  </strong>{" "}
                  lượt
                </p>
                {quota && (
                  <p className="text-xs text-muted-foreground">
                    Đặt lại {formatQuotaReset(quota.resetsAt)} · giờ Việt Nam
                  </p>
                )}
              </div>
              <Link
                href="/user/check"
                className="inline-flex min-h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Kiểm tra nội dung <ArrowRight aria-hidden="true" size={16} />
              </Link>
            </div>
            {quota?.remaining === 0 && (
              <p role="status" className="mt-4 text-sm text-muted-foreground">
                Bạn đã hết lượt hôm nay. Bạn vẫn có thể xem lại lịch sử kiểm
                tra.
              </p>
            )}
          </section>

          <RankBenefitsTable ranks={data.ranks} currentRankId={data.rankId} />
        </>
      )}
    </div>
  )
}
