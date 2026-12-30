"use client"

import { useTheme } from "next-themes"
import {
  ToastContainer as ReactToastifyContainer,
  Slide,
  type ToastContainerProps,
} from "react-toastify"
import { LucianStackingToasts } from "@/components/lucian/lucian-stacking-toasts"

export function ToastContainer(props: ToastContainerProps) {
  const { resolvedTheme } = useTheme()

  return (
    <>
      <ReactToastifyContainer
        position="top-right"
        autoClose={5000}
        hideProgressBar={false}
        newestOnTop={true}
        closeOnClick={true}
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme={resolvedTheme === "dark" ? "dark" : "light"}
        transition={Slide}
        {...props}
      />
      <LucianStackingToasts />
    </>
  )
}
