/** Legacy guest timestamps are Vietnam local time; user timestamps carry an offset. */
export function quotaResetDate(value: string): Date {
  return new Date(
    /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}+07:00`
  )
}

export function formatQuotaReset(value: string): string {
  const date = quotaResetDate(value)
  if (Number.isNaN(date.getTime())) return "00:00 giờ Việt Nam"
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  }).format(date)
}
