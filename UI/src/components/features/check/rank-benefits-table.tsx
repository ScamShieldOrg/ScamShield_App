import type { RankBenefit } from "@/features/check/services/user-reputation.service"

export function RankBenefitsTable({
  ranks,
  currentRankId,
}: {
  ranks: RankBenefit[]
  currentRankId: number | null
}) {
  return (
    <section aria-labelledby="rank-benefits" className="space-y-3">
      <h2 id="rank-benefits" className="text-lg font-semibold text-foreground">
        Quyền lợi theo hạng
      </h2>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Ngưỡng điểm và hạn mức kiểm tra hằng ngày của từng hạng uy tín
          </caption>
          <thead className="bg-muted text-muted-foreground">
            <tr>
              <th scope="col" className="p-4">
                Hạng
              </th>
              <th scope="col" className="p-4">
                Điểm uy tín
              </th>
              <th scope="col" className="p-4">
                Lượt/ngày
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {ranks.map((rank) => (
              <tr
                key={rank.id}
                className={
                  rank.id === currentRankId ? "bg-primary/5" : "bg-background"
                }
              >
                <th scope="row" className="p-4 font-medium text-foreground">
                  {rank.name}
                  {rank.id === currentRankId && (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Hạng của bạn
                    </span>
                  )}
                </th>
                <td className="p-4 text-muted-foreground tabular-nums">
                  {rank.maxPoints === null
                    ? `Từ ${rank.minPoints}`
                    : `${rank.minPoints}–${rank.maxPoints}`}
                </td>
                <td className="p-4 font-semibold text-foreground tabular-nums">
                  {rank.dailyCheckLimit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">
        Hạn mức mới áp dụng ngay khi đổi hạng; số lượt đã dùng trong ngày được
        giữ nguyên. Lượt dư không cộng dồn.
      </p>
      <p className="text-xs text-muted-foreground">
        Mỗi kiểm tra hoàn tất tính một lượt, kể cả kết quả chưa xác định. Xem
        lịch sử không mất lượt. Gửi lại là yêu cầu mới và tính lượt nếu hoàn
        tất.
      </p>
    </section>
  )
}
