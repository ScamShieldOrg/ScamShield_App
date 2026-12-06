"use client"

import { Flask, Info } from "@phosphor-icons/react"
import {
  ActiveConfiguration,
  ConfigurationEditor,
} from "./configuration-editor"
import { ValidationPanel } from "./validation-panel"
import { ApprovalPanel } from "./approval-panel"
import { GovernanceHistory } from "./governance-history"
import { useThresholdGovernance } from "./use-threshold-governance"
import { Status } from "./governance-primitives"
import { CouncilRagSettings } from "./council-rag-settings"

export function AdminThresholdsDashboard() {
  const state = useThresholdGovernance()
  const step = !state.draft
    ? 0
    : state.draft.approval
      ? 3
      : state.matched && state.evaluation?.passed
        ? 2
        : 1
  return (
    <div className="mx-auto max-w-[1800px] space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Quản trị mô hình
          </p>
          <h1 className="font-heading text-xl font-bold tracking-tight sm:text-2xl">
            Mô hình AI & ngưỡng quyết định
          </h1>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Đánh giá thay đổi, phê duyệt cấu hình và truy vết từng phiên bản.
          </p>
        </div>
        <Status>
          <Flask size={15} aria-hidden="true" />
          Chế độ mô phỏng
        </Status>
      </header>
      <nav
        aria-label="Các phần quản trị cấu hình"
        className="flex flex-wrap gap-2"
      >
        {[
          ["active-config", "Cấu hình"],
          ["validation", "Validation"],
          ["approval", "Phê duyệt"],
          ["versions", "Phiên bản"],
          ["config-audit", "Audit log"],
        ].map(([id, label]) => (
          <a
            href={`#${id}`}
            key={id}
            className="rounded-md border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            {label}
          </a>
        ))}
      </nav>
      <ActiveConfiguration state={state} />
      <ol
        aria-label="Tiến trình thay đổi cấu hình"
        className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-4"
      >
        {["Tạo bản nháp", "Validation", "Phê duyệt & freeze", "Kích hoạt"].map(
          (label, index) => (
            <li
              key={label}
              aria-current={step === index ? "step" : undefined}
              className={`flex items-center gap-2 rounded-md px-2 py-2 text-xs ${step === index ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground"}`}
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-current font-mono">
                {index + 1}
              </span>
              {label}
            </li>
          )
        )}
      </ol>
      <p
        role="status"
        aria-live="polite"
        className="text-xs leading-5 text-foreground"
      >
        {state.notice || "Tạo bản nháp để bắt đầu một thay đổi có kiểm soát."}
      </p>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <ConfigurationEditor state={state} />
          <ValidationPanel state={state} />
        </div>
        <ApprovalPanel key={state.draft?.id ?? "empty"} state={state} />
      </div>
      <GovernanceHistory state={state} />
      <details className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <summary className="cursor-pointer rounded-md text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">
          Tham khảo kiến trúc · Hội đồng AI & RAG
        </summary>
        <p className="my-4 text-xs leading-5 text-muted-foreground">
          Thông tin tham khảo từ kho mã, không thuộc phạm vi thay đổi threshold
          của bản mô phỏng.
        </p>
        <CouncilRagSettings />
      </details>
    </div>
  )
}
