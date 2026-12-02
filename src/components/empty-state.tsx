import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Replaces a list or table that has nothing to show (Carbon empty-state
 * pattern): a short title, one line on what to do next, and at most one
 * action. Two flavours share it — first use ("Nenhum contato cadastrado
 * ainda", action: create) and no results ("Nenhum resultado", action: clear
 * filters). Never a dead end: say how to get content here.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-6 py-12 text-center",
        className,
      )}
    >
      {icon && (
        <div
          aria-hidden
          className="mb-2 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5"
        >
          {icon}
        </div>
      )}
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}
