import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * The content area of every app page: one width, one gutter, one rhythm, so
 * moving between modules doesn't shift the content around. Workspace layouts
 * that fill the viewport (Contas e Extratos) opt out and lay out their own panes.
 */
function Page({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page"
      className={cn("mx-auto flex w-full max-w-page flex-1 flex-col gap-5 px-4 py-5 sm:px-6 sm:py-6", className)}
      {...props}
    />
  )
}

/**
 * The row above a list: the page's create action first, then search and
 * filters, then secondary actions (export) pushed right with `ml-auto`. The
 * create action stays on the left so it doesn't stack under the header's
 * global "Registrar" button.
 */
function PageToolbar({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-toolbar"
      className={cn("flex flex-wrap items-end gap-2", className)}
      {...props}
    />
  )
}

/** A titled group of content inside a page (e.g. "Receitas" / "Despesas"). */
function PageSection({
  title,
  description,
  action,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & {
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
}) {
  const id = React.useId()
  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-3", className)} {...props}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={id} className="text-sm font-semibold">
            {title}
          </h2>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export { Page, PageToolbar, PageSection }
