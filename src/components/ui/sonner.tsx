"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

// Frota 065 tem um tema só (DESIGN.md — "Ouro & Carvão", claro, sem
// alternância) — sem next-themes aqui, o toast fica preso em "light" de
// propósito, igual ao resto do app (color-scheme: light, fixo, em index.css).
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      duration={4000}
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4.5" />
        ),
        info: (
          <InfoIcon className="size-4.5" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4.5" />
        ),
        error: (
          <OctagonXIcon className="size-4.5" />
        ),
        loading: (
          <Loader2Icon className="size-4.5 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
