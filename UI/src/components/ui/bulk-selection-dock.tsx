// Lucian UX/UI Prompt #178 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#178
"use client"

import "./bulk-selection-dock.css"

export interface BulkSelectionAction {
  id: string
  label: string
  variant?: "default" | "primary" | "danger"
  onClick: () => void
}

interface BulkSelectionDockProps {
  selectedCount: number
  itemUnit?: string
  actions: BulkSelectionAction[]
  onClear: () => void
  undoLabel?: string | null
  onUndo?: () => void
}

export function BulkSelectionDock({
  selectedCount,
  itemUnit = "mục",
  actions,
  onClear,
  undoLabel = null,
  onUndo,
}: BulkSelectionDockProps) {
  if (selectedCount === 0 && !undoLabel) return null

  return (
    <div className="u178-dock-wrap" aria-live="polite">
      <div className="ux u178" data-state={selectedCount > 0 ? "selected" : "undo"}>
        <div className="dock" hidden={selectedCount === 0} role="region" aria-label="Thanh thao tác hàng loạt">
          <span className="u178-count">
            <span className="u178-badge">{selectedCount}</span>
            <span>
              Đã chọn {selectedCount} {itemUnit}
            </span>
          </span>
          <div className="u178-acts">
            {actions.map((action) => (
              <button
                key={action.id}
                type="button"
                className={
                  action.variant === "primary"
                    ? "primary"
                    : action.variant === "danger"
                      ? "danger"
                      : undefined
                }
                onClick={action.onClick}
              >
                {action.label}
              </button>
            ))}
            <button type="button" className="ghost" onClick={onClear}>
              Bỏ chọn
            </button>
          </div>
        </div>
        {undoLabel && onUndo ? (
          <div style={{ display: "flex", justifyContent: "center" }}>
            <button type="button" className="restore" onClick={onUndo}>
              {undoLabel} ↶
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
