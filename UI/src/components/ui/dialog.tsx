"use client"

import * as React from "react"
import { Dialog as BaseDialog } from "@base-ui/react/dialog"
import { cn } from "@/lib/utils"

export const Dialog = BaseDialog.Root
export const DialogTrigger = BaseDialog.Trigger
export const DialogPortal = BaseDialog.Portal
export const DialogClose = BaseDialog.Close
export const DialogTitle = BaseDialog.Title
export const DialogDescription = BaseDialog.Description

export function DialogBackdrop({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof BaseDialog.Backdrop>) {
  return (
    <BaseDialog.Backdrop
      className={cn(
        "fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none",
        className
      )}
      {...props}
    />
  )
}

export type DialogContentVariant = "modal" | "drawer-left" | "drawer-right"

export interface DialogContentProps
  extends React.ComponentPropsWithoutRef<typeof BaseDialog.Popup> {
  variant?: DialogContentVariant
  backdropClassName?: string
  viewportClassName?: string
}

export function DialogContent({
  variant = "modal",
  className,
  backdropClassName,
  viewportClassName,
  children,
  ...props
}: DialogContentProps) {
  const isModal = variant === "modal"
  const isDrawerLeft = variant === "drawer-left"

  return (
    <BaseDialog.Portal>
      <DialogBackdrop className={backdropClassName} />
      <BaseDialog.Viewport
        className={cn(
          "fixed inset-0 z-50 flex",
          isModal && "items-center justify-center p-4",
          isDrawerLeft && "items-stretch justify-start",
          variant === "drawer-right" && "items-stretch justify-end",
          viewportClassName
        )}
      >
        <BaseDialog.Popup
          className={cn(
            "relative z-50 outline-none transition-all duration-200 motion-reduce:transition-none",
            isModal &&
              "max-h-[calc(100dvh-2rem)] w-full max-w-lg data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
            isDrawerLeft &&
              "h-dvh w-64 max-w-[85vw] shadow-2xl data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full",
            variant === "drawer-right" &&
              "h-dvh w-72 max-w-[85vw] shadow-2xl data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full",
            className
          )}
          {...props}
        >
          {children}
        </BaseDialog.Popup>
      </BaseDialog.Viewport>
    </BaseDialog.Portal>
  )
}
