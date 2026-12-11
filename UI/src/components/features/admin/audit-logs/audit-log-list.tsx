"use client"

import {
  ArrowUUpLeft,
  CheckCircle,
  DotsThreeCircle,
  FileText,
  Folder,
  FolderPlus,
  Scales,
  ShieldCheck,
  Stack,
  XCircle,
} from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import type { AuditLogActionGroup } from "@/features/admin/services/admin-audit-logs"
import { cn } from "@/lib/utils"
import {
  actionLabel,
  entityLabel,
  formatAuditReason,
  formatAuditTime,
  UNKNOWN_ACTOR,
  type AuditLogEntry,
} from "./audit-log-data"

const actionStyles = {
  APPROVED: {
    icon: CheckCircle,
    row: "bg-emerald-50/60 hover:bg-emerald-100/60 dark:bg-emerald-950/25 dark:hover:bg-emerald-950/40",
    badge:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200",
  },
  REJECTED: {
    icon: XCircle,
    row: "bg-rose-50/60 hover:bg-rose-100/60 dark:bg-rose-950/25 dark:hover:bg-rose-950/40",
    badge: "bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200",
  },
  OTHER: {
    icon: DotsThreeCircle,
    row: "bg-muted/20 hover:bg-muted/50",
    badge: "bg-muted text-foreground/85",
  },
} satisfies Record<
  AuditLogActionGroup,
  { icon: typeof CheckCircle; row: string; badge: string }
>

const entityStyles = {
  report: {
    icon: FileText,
    badge: "bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200",
  },
  dispute: {
    icon: Scales,
    badge:
      "bg-violet-100 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200",
  },
  confirmedIndicator: {
    icon: ShieldCheck,
    badge: "bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200",
  },
  abuseEscalation: {
    icon: Folder,
    badge: "bg-blue-100 text-blue-900 dark:bg-blue-900/75 dark:text-blue-100",
  },
  other: {
    icon: Stack,
    badge: "bg-muted text-muted-foreground",
  },
}

const retractionStyle = {
  icon: ArrowUUpLeft,
  badge: "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200",
}

const abuseEscalationStyle = {
  icon: FolderPlus,
  row: "bg-blue-50 hover:bg-blue-100/70 dark:bg-blue-950/30 dark:hover:bg-blue-950/50",
  badge: "bg-blue-200 text-blue-950 dark:bg-blue-800/75 dark:text-blue-100",
}

const badgeClass =
  "inline-flex max-w-full items-start gap-1.5 rounded-lg px-2 py-1 text-[11px] leading-4 font-semibold"

function auditActionStyle(entry: AuditLogEntry) {
  if (entry.action === "CREATE_ABUSE_ESCALATION") {
    return abuseEscalationStyle
  }

  const style = actionStyles[entry.actionGroup] ?? actionStyles.OTHER
  if (
    entry.entityType === "CONFIRMED_INDICATOR" &&
    entry.action === "MODERATION_RETRACT"
  ) {
    return { ...style, ...retractionStyle }
  }
  return style
}

function AuditActionBadge({ entry }: { entry: AuditLogEntry }) {
  const style = auditActionStyle(entry)
  const Icon = style.icon

  return (
    <span className={cn(badgeClass, style.badge)}>
      <Icon aria-hidden="true" weight="fill" className="size-4 shrink-0" />
      <span className="min-w-0 break-words">
        {actionLabel(entry.action, entry.actionGroup)}
      </span>
    </span>
  )
}

function AuditEntityBadge({ entry }: { entry: AuditLogEntry }) {
  const type = entry.entityType
  const style =
    type === "ABUSE_FLAG" && entry.action === "CREATE_ABUSE_ESCALATION"
      ? entityStyles.abuseEscalation
      : type === "REPORT" || type === "REPORT_EVIDENCE"
        ? entityStyles.report
        : type === "DISPUTE"
          ? entityStyles.dispute
          : type === "CONFIRMED_INDICATOR"
            ? entityStyles.confirmedIndicator
            : entityStyles.other
  const Icon = style.icon

  return (
    <span className={cn(badgeClass, style.badge)}>
      <Icon aria-hidden="true" weight="bold" className="size-4 shrink-0" />
      <span className="min-w-0 break-words">{entityLabel(type)}</span>
    </span>
  )
}

export function AuditLogList({
  entries,
  onSelect,
}: {
  entries: AuditLogEntry[]
  onSelect: (entry: AuditLogEntry, trigger: HTMLElement) => void
}) {
  function details(entry: AuditLogEntry) {
    return (
      <Button
        variant="outline"
        size="sm"
        aria-label={`Xem chi tiết nhật ký ${entry.id}`}
        onClick={(event) => onSelect(entry, event.currentTarget)}
      >
        Chi tiết
      </Button>
    )
  }
  return (
    <>
      <div className="hidden overflow-x-auto xl:block">
        <table className="w-full table-fixed text-left text-xs">
          <caption className="sr-only">
            Nhật ký hoạt động, sắp xếp mới nhất trước
          </caption>
          <thead className="border-b border-border bg-muted/40 text-[11px] text-muted-foreground">
            <tr>
              {[
                "Thời gian (UTC+7)",
                "Người thực hiện",
                "Hành động",
                "Đối tượng",
                "Lý do",
                "Thao tác",
              ].map((label) => (
                <th scope="col" key={label} className="px-4 py-3 font-semibold">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {entries.map((entry) => (
              <tr key={entry.id} className={auditActionStyle(entry).row}>
                <td className="px-4 py-4 align-top">
                  <time dateTime={entry.createdAt} className="tabular-nums">
                    {formatAuditTime(entry.createdAt)}
                  </time>
                  <span className="mt-1 block text-[11px] text-muted-foreground">
                    #{entry.id}
                  </span>
                </td>
                <td className="px-4 py-4 align-top">
                  <span className="font-medium break-words">
                    {entry.actorName ?? UNKNOWN_ACTOR}
                  </span>
                  {entry.actorUserId !== null && (
                    <span className="mt-1 block text-muted-foreground">
                      ID {entry.actorUserId}
                    </span>
                  )}
                </td>
                <th
                  scope="row"
                  className="px-4 py-4 align-top font-medium break-words"
                >
                  <AuditActionBadge entry={entry} />
                </th>
                <td className="px-4 py-4 align-top">
                  <AuditEntityBadge entry={entry} />
                  <span className="mt-1 block text-muted-foreground">
                    {entry.entityId === null ? "—" : `#${entry.entityId}`}
                  </span>
                </td>
                <td className="px-4 py-4 align-top text-muted-foreground">
                  <p className="line-clamp-2 leading-5 break-words">
                    {formatAuditReason(entry.action, entry.reason)}
                  </p>
                </td>
                <td className="px-4 py-4 align-top">{details(entry)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul
        className="divide-y divide-border xl:hidden"
        aria-label="Nhật ký hoạt động"
      >
        {entries.map((entry) => (
          <li
            key={entry.id}
            className={cn("min-w-0 p-4", auditActionStyle(entry).row)}
          >
            <div className="flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
              <time dateTime={entry.createdAt}>
                {formatAuditTime(entry.createdAt)}
              </time>
              <span>#{entry.id}</span>
            </div>
            <h3 className="mt-2 font-heading text-sm font-semibold break-words">
              <AuditActionBadge entry={entry} />
            </h3>
            <p className="mt-1 text-xs break-words">
              {entry.actorName ?? UNKNOWN_ACTOR}
              {entry.actorUserId !== null ? ` · ID ${entry.actorUserId}` : ""}
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <AuditEntityBadge entry={entry} />
              {entry.entityId !== null && <span>#{entry.entityId}</span>}
            </p>
            <p className="mt-2 line-clamp-2 text-xs leading-5 break-words text-muted-foreground">
              {formatAuditReason(entry.action, entry.reason)}
            </p>
            <div className="mt-3">{details(entry)}</div>
          </li>
        ))}
      </ul>
    </>
  )
}
