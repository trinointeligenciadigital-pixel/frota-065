import * as React from "react"

import { cn } from "@/lib/utils"

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto"
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-sm", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b [&_tr]:hover:bg-transparent", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        // 52px por linha: respiro para a pílula de 22px e alvo de toque para o ⋯.
        "h-[52px] border-b border-line transition-colors hover:bg-ground has-aria-expanded:bg-ground data-[state=selected]:bg-chip focus-visible:bg-ground focus-visible:outline-none focus-visible:ring-2 focus-visible:-ring-offset-2 focus-visible:ring-primary/50",
        className
      )}
      {...props}
    />
  )
}

// `numero`: coluna de números (km, valores). Alinha à direita, junto do fim do
// algarismo, e usa dígitos de largura fixa para as casas ficarem uma sob a
// outra. O cabeçalho da coluna precisa receber o mesmo `numero`.
function TableHead({
  className,
  numero = false,
  ...props
}: React.ComponentProps<"th"> & { numero?: boolean }) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-3 align-middle text-legenda font-semibold tracking-[0.04em] whitespace-nowrap text-muted-ink uppercase [&:has([role=checkbox])]:pr-0",
        numero ? "text-right" : "text-left",
        className
      )}
      {...props}
    />
  )
}

function TableCell({
  className,
  numero = false,
  ...props
}: React.ComponentProps<"td"> & { numero?: boolean }) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-3 py-1 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        numero && "text-right tabular-nums",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
