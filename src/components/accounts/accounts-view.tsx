"use client"

import * as React from "react"
import { usePathname, useSearchParams } from "next/navigation"
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FilterIcon,
  CheckIcon,
  ReceiptTextIcon,
  MessageSquarePlusIcon,
  MessageSquareTextIcon,
  RepeatIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react"

import { AccountEntryDialog } from "@/components/accounts/account-entry-dialog"
import { EntryDetailSheet } from "@/components/accounts/entry-detail-sheet"
import { EntryNotesDialog } from "@/components/accounts/entry-notes-dialog"
import { FilterChip } from "@/components/accounts/filter-chip"
import { PeriodFilter } from "@/components/accounts/period-filter"
import { EmptyState } from "@/components/empty-state"
import { Page, PageToolbar } from "@/components/page"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  applyAccountsFilters,
  buildPageItems,
  deriveStatus,
  distinctChipValues,
  NO_MARKER_LABEL,
  totalPages,
  type AccountStatus,
  type FilterChipKey,
  type FilterChips,
  type PeriodRange,
  type SortDirection,
  type SortField,
} from "@/lib/accounts/filter"
import { chipLabel, kindConfig, statusBadgeStyle, statusLabel } from "@/lib/accounts/labels"
import {
  chipOrder,
  encodeChipValues,
  parseChipsFromParams,
  parsePeriodFromParams,
  periodToParams,
} from "@/lib/accounts/params"
import { categoryColor } from "@/lib/category-color"
import { formatBRL, formatDate } from "@/lib/format"
import { markerBadgeStyle } from "@/lib/marker-colors"
import { cn } from "@/lib/utils"
import type { BankAccount } from "@/modules/bank-accounts/types"
import type { AccountEntry, LedgerKind } from "@/modules/accounts/types"
import type { Category } from "@/modules/categories/types"
import type { Contact } from "@/modules/contacts/types"
import type { Marker } from "@/modules/markers/types"
import { useOrgPath } from "@/hooks/use-org-path"

const PAGE_SIZE_OPTIONS = [10, 25, 50] as const

const summaryDotColor: Record<"overdue" | "dueToday" | "upcoming" | "paid" | "total", string> = {
  overdue: "var(--negative)",
  dueToday: "var(--warning)",
  upcoming: "var(--muted-foreground)",
  paid: "var(--positive)",
  total: "var(--foreground)",
}

// Color only carries meaning when there is money in the bucket: a red
// "R$ 0,00 vencidos" reads as an alarm that isn't there.
const summaryValueClass: Record<"overdue" | "dueToday" | "upcoming" | "paid" | "total", string> = {
  overdue: "text-negative",
  dueToday: "",
  upcoming: "",
  paid: "text-positive",
  total: "",
}

function sortAria(active: boolean, direction: SortDirection): "ascending" | "descending" | undefined {
  if (!active) return undefined
  return direction === "asc" ? "ascending" : "descending"
}

type SummaryKey = "overdue" | "dueToday" | "upcoming" | "paid" | "total"

const summaryStatusMap: Record<Exclude<SummaryKey, "total">, AccountStatus> = {
  overdue: "OVERDUE",
  dueToday: "DUE_TODAY",
  upcoming: "UPCOMING",
  paid: "PAID",
}

// Juros/multa/desconto da baixa (RN-03) mudam o que de fato entrou ou saiu.
function adjustedTotal(entry: AccountEntry): number {
  return entry.amount + entry.interest + entry.fine - entry.discount
}

export function AccountsView({
  kind,
  entries,
  beneficiaries,
  contacts,
  categories,
  bankAccounts,
  markers,
}: {
  kind: LedgerKind
  entries: AccountEntry[]
  beneficiaries: { id: string; name: string }[]
  contacts: Contact[]
  categories: Category[]
  bankAccounts: BankAccount[]
  // Marcadores (RN-36) do lado desta tela — a receber ou a pagar.
  markers: Marker[]
}) {
  const toOrg = useOrgPath()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  // The screen's own query params, so the file matches the filters on screen.
  const exportHref = (format: "pdf" | "xlsx") =>
    toOrg(`/reports/accounts/${format}?kind=${kind}&${searchParams.toString()}`)
  const today = React.useMemo(() => new Date(), [])
  const config = kindConfig[kind]
  const [detailEntryId, setDetailEntryId] = React.useState<string | null>(null)
  const [editingEntry, setEditingEntry] = React.useState<AccountEntry | null>(null)
  const [notesEntryId, setNotesEntryId] = React.useState<string | null>(null)

  const kindEntries = React.useMemo(() => entries.filter((entry) => entry.kind === kind), [entries, kind])

  // Derived (not stored) so the Sheet always shows the freshest copy of the
  // same id after router.refresh() following an edit/delete/undo, instead of
  // a stale snapshot from when it was opened.
  const detailEntry = React.useMemo(
    () => (detailEntryId ? (entries.find((entry) => entry.id === detailEntryId) ?? null) : null),
    [entries, detailEntryId],
  )

  const notesEntry = React.useMemo(
    () => (notesEntryId ? (entries.find((entry) => entry.id === notesEntryId) ?? null) : null),
    [entries, notesEntryId],
  )

  const period = React.useMemo(() => parsePeriodFromParams(searchParams, today), [searchParams, today])
  const search = searchParams.get("q") ?? ""
  const chips = React.useMemo(() => parseChipsFromParams(searchParams), [searchParams])
  const status = (searchParams.get("card") as AccountStatus | null) || null
  const sortField = (searchParams.get("sort") as SortField | null) || "dueDate"
  const sortDirection = (searchParams.get("dir") as SortDirection | null) || "asc"
  const page = Number(searchParams.get("page") ?? "1") || 1
  const pageSize = Number(searchParams.get("size") ?? "10") || 10

  const [openChipKey, setOpenChipKey] = React.useState<FilterChipKey | null>(null)
  const [goToPageInput, setGoToPageInput] = React.useState("")

  function updateParams(patch: Record<string, string | null>, options: { resetPage?: boolean } = {}) {
    const params = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) params.delete(key)
      else params.set(key, value)
    }
    if (options.resetPage !== false && !("page" in patch)) {
      params.delete("page")
    }
    // Filtering, sorting and paging all run client-side over `entries`, so the
    // server has nothing new to render — the native History API updates the
    // URL (and useSearchParams) without a server round-trip.
    window.history.replaceState(null, "", `${pathname}?${params.toString()}`)
  }

  function handlePeriodChange(range: PeriodRange) {
    updateParams(periodToParams(range, today))
  }

  function handleSearchChange(value: string) {
    updateParams({ q: value || null })
  }

  function setChips(next: FilterChips) {
    const patch: Record<string, string | null> = {}
    for (const key of chipOrder) {
      const values = next[key]
      patch[`f_${key}`] = values ? encodeChipValues(values) : null
    }
    updateParams(patch)
  }

  function addChip(key: FilterChipKey) {
    if (!(key in chips)) {
      setChips({ ...chips, [key]: [] })
    }
    setOpenChipKey(key)
  }

  function applyChipValues(key: FilterChipKey, values: string[]) {
    if (values.length === 0) {
      const next = { ...chips }
      delete next[key]
      setChips(next)
      return
    }
    setChips({ ...chips, [key]: values })
  }

  function removeChip(key: FilterChipKey) {
    const next = { ...chips }
    delete next[key]
    setChips(next)
    if (openChipKey === key) setOpenChipKey(null)
  }

  function clearFilters() {
    const patch: Record<string, string | null> = { q: null }
    for (const key of chipOrder) patch[`f_${key}`] = null
    updateParams(patch)
  }

  function toggleStatus(key: Exclude<SummaryKey, "total">) {
    const nextStatus = summaryStatusMap[key]
    updateParams({ card: status === nextStatus ? null : nextStatus })
  }

  function toggleSort(field: SortField) {
    if (sortField === field) {
      updateParams({ dir: sortDirection === "asc" ? "desc" : "asc" }, { resetPage: false })
    } else {
      updateParams({ sort: field, dir: "asc" }, { resetPage: false })
    }
  }

  function setPage(nextPage: number) {
    updateParams({ page: String(nextPage) }, { resetPage: false })
  }

  function setPageSize(nextSize: string) {
    updateParams({ size: nextSize })
  }

  const { entries: filteredEntries, summary } = React.useMemo(
    () =>
      applyAccountsFilters(kindEntries, {
        period,
        search,
        chips,
        status,
        sort: { field: sortField, direction: sortDirection },
        today,
      }),
    [kindEntries, period, search, chips, status, sortField, sortDirection, today],
  )

  const pages = totalPages(filteredEntries.length, pageSize)
  const currentPage = Math.max(1, Math.min(page, pages))
  const pageStart = filteredEntries.length === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const pageEnd = Math.min(currentPage * pageSize, filteredEntries.length)
  const pageEntries = filteredEntries.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const chipOptions = React.useMemo(() => {
    const options: Record<FilterChipKey, string[]> = {
      client: distinctChipValues(kindEntries, "client"),
      // The full universe of Favorecido contacts registered in the org —
      // not just the ones already used in a visible entry.
      contact: beneficiaries.map((beneficiary) => beneficiary.name),
      category: distinctChipValues(kindEntries, "category"),
      paymentMethod: distinctChipValues(kindEntries, "paymentMethod"),
      bankAccount: distinctChipValues(kindEntries, "bankAccount"),
      // Todos os marcadores cadastrados, como no Favorecido acima.
      marker: [NO_MARKER_LABEL, ...markers.map((marker) => marker.name)],
    }
    return options
  }, [kindEntries, beneficiaries, markers])

  // Em Contas a Pagar o contato é o Fornecedor, e o chip Cliente não se aplica.
  const availableChipKeys = kind === "rec" ? chipOrder : chipOrder.filter((key) => key !== "client")
  const activeChipKeys = availableChipKeys.filter((key) => key in chips)

  const periodRangeLabel =
    period.from && period.to ? `${formatDate(period.from)} – ${formatDate(period.to)}` : "Todo o período"

  // Only the sorted column shows its arrow; the others reveal theirs on hover
  // or focus, so the header row isn't a wall of icons (Carbon data table).
  function sortIcon(field: SortField) {
    if (sortField !== field)
      return (
        <ArrowUpDownIcon
          aria-hidden
          className="size-3.5 opacity-0 transition-opacity group-hover/sort:opacity-100 group-focus-visible/sort:opacity-100"
        />
      )
    return sortDirection === "asc" ? (
      <ArrowUpIcon aria-hidden className="size-3.5" />
    ) : (
      <ArrowDownIcon aria-hidden className="size-3.5" />
    )
  }

  function sortButton(field: SortField, label: string, className?: string) {
    return (
      <button
        type="button"
        onClick={() => toggleSort(field)}
        className={cn(
          "group/sort -mx-1 flex items-center gap-1 rounded-md px-1 py-0.5 hover:text-foreground",
          sortField === field && "font-semibold text-foreground",
          className,
        )}
      >
        {label}
        {sortIcon(field)}
      </button>
    )
  }

  const hasFilters = search !== "" || activeChipKeys.length > 0 || status !== null

  function handleGoToPage() {
    const parsed = Number(goToPageInput)
    if (!Number.isFinite(parsed) || parsed < 1) return
    setPage(Math.min(Math.round(parsed), pages))
    setGoToPageInput("")
  }

  const summaryCells: { key: SummaryKey; label: string }[] = [
    { key: "overdue", label: "Vencidos" },
    { key: "dueToday", label: "Vencem hoje" },
    { key: "upcoming", label: "A vencer" },
    { key: "paid", label: config.summaryPaidLabel },
    { key: "total", label: "Total do período" },
  ]

  const pageItems = buildPageItems(currentPage, pages)

  return (
    <Page>
      <PageToolbar>
        <PeriodFilter value={period} onChange={handlePeriodChange} today={today} />

        <div className="relative w-full sm:w-65">
          <SearchIcon
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Buscar lançamentos"
            placeholder="Buscar por nome ou descrição"
            className="pl-8"
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" />}>
            <FilterIcon />
            Mais filtros
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {availableChipKeys.map((key) => (
              <DropdownMenuItem key={key} onClick={() => addChip(key)}>
                {chipLabel[key]}
                {(chips[key]?.length ?? 0) > 0 && (
                  <CheckIcon className="ml-auto" aria-label="Filtro aplicado" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" className="ml-auto" />}>
            <DownloadIcon />
            Exportar
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {/* Plain <a>, not <Link>: these are files from a route handler, not pages. */}
            <DropdownMenuItem render={<a href={exportHref("pdf")} target="_blank" rel="noopener" />}>
              <FileTextIcon />
              PDF
            </DropdownMenuItem>
            <DropdownMenuItem render={<a href={exportHref("xlsx")} download />}>
              <FileSpreadsheetIcon />
              Excel (.xlsx)
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </PageToolbar>

      {activeChipKeys.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">Mais filtros selecionados</span>
          <div className="flex flex-wrap items-center gap-2">
            {activeChipKeys.map((key) => (
              <FilterChip
                key={key}
                label={chipLabel[key]}
                options={chipOptions[key]}
                selected={chips[key] ?? []}
                open={openChipKey === key}
                onOpenChange={(open) => setOpenChipKey(open ? key : null)}
                onApply={(values) => applyChipValues(key, values)}
                onRemove={() => removeChip(key)}
                allowSelectAll={key === "contact" || key === "client"}
              />
            ))}
            <Button variant="ghost" size="sm" onClick={clearFilters} className="text-muted-foreground">
              <Trash2Icon />
              Limpar filtros
            </Button>
          </div>
        </div>
      )}

      <div
        role="group"
        aria-label="Filtrar por situação"
        className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:flex sm:flex-wrap"
      >
        {summaryCells.map((cell) => {
          const isTotal = cell.key === "total"
          const isActive = isTotal
            ? status === null
            : status === summaryStatusMap[cell.key as Exclude<SummaryKey, "total">]
          const data = summary[cell.key]
          return (
            <button
              key={cell.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => (isTotal ? updateParams({ card: null }) : toggleStatus(cell.key as Exclude<SummaryKey, "total">))}
              className={cn(
                "flex min-w-0 flex-1 flex-col gap-1 rounded-lg px-3 py-2 text-left transition-[background-color,box-shadow] sm:min-w-37.5",
                isTotal && "col-span-2 sm:col-span-1",
                isActive ? "bg-card shadow-sm ring-1 ring-border" : "hover:bg-card/50",
              )}
            >
              <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: summaryDotColor[cell.key] }}
                  />
                  {cell.label}
                </span>
                <span className="tabular-nums">
                  {data.count}
                  <span className="sr-only"> {data.count === 1 ? "lançamento" : "lançamentos"}</span>
                </span>
              </span>
              <span
                className={cn(
                  "truncate text-lg font-semibold tabular-nums",
                  data.total !== 0 && summaryValueClass[cell.key],
                )}
              >
                {formatBRL(data.total)}
              </span>
            </button>
          )
        })}
      </div>

      {filteredEntries.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={<SearchIcon />}
            title="Nenhum lançamento com esses filtros"
            description="Ajuste a busca, a situação ou os filtros, ou amplie o período de vencimento."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  clearFilters()
                  updateParams({ card: null })
                }}
              >
                Limpar filtros
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<ReceiptTextIcon />}
            title={`Nenhuma conta ${kind === "rec" ? "a receber" : "a pagar"} neste período`}
            description={
              kind === "rec"
                ? "Registre uma venda pelo botão Registrar ou escolha outro período de vencimento."
                : "Registre uma despesa pelo botão Registrar ou escolha outro período de vencimento."
            }
          />
        )
      ) : (
      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {filteredEntries.length} {filteredEntries.length === 1 ? "lançamento" : "lançamentos"}
        </p>

        {/* min-w: on a phone the table scrolls sideways instead of crushing columns. */}
        <Table className="min-w-190 table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-28" aria-sort={sortAria(sortField === "dueDate", sortDirection)}>
                {sortButton("dueDate", "Vencimento")}
              </TableHead>
              <TableHead className="w-28">{config.paymentColumnLabel}</TableHead>
              <TableHead aria-sort={sortAria(sortField === "description", sortDirection)}>
                {sortButton("description", "Resumo do lançamento")}
              </TableHead>
              <TableHead className="w-32 text-right" aria-sort={sortAria(sortField === "amount", sortDirection)}>
                {sortButton("amount", "Total", "ml-auto")}
              </TableHead>
              <TableHead className="w-32 text-right">{config.amountColumnLabel}</TableHead>
              <TableHead className="w-30">Situação</TableHead>
              <TableHead className="w-12 px-1">
                <span className="sr-only">Acompanhamento</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageEntries.map((entry) => {
              const entryStatus = deriveStatus(entry, today)
              const title = entry.installment ? `${entry.installment} - ${entry.description}` : entry.description
              const hasFollowUp = entry.marker !== null || entry.notes !== null
              return (
                // The whole row is a mouse target; keyboard and screen-reader
                // users reach the same action through the title button, so the
                // row keeps its table semantics.
                <TableRow
                  key={entry.id}
                  onClick={() => setDetailEntryId(entry.id)}
                  className="cursor-pointer has-[button[data-row-action]:focus-visible]:bg-muted/50"
                >
                  <TableCell className="py-3">{formatDate(entry.dueDate)}</TableCell>
                  <TableCell className="py-3 text-muted-foreground">
                    {entry.paidAt ? formatDate(entry.paidAt) : config.emptyPaymentDate}
                  </TableCell>
                  <TableCell className="py-3">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {entry.contract?.modality === "RECURRING" && (
                        <Tooltip>
                          <TooltipTrigger render={<span className="shrink-0" />}>
                            <RepeatIcon className="size-3.5 text-muted-foreground" aria-label="Recorrente" />
                          </TooltipTrigger>
                          <TooltipContent>Recorrente</TooltipContent>
                        </Tooltip>
                      )}
                      <button
                        type="button"
                        data-row-action
                        onClick={(event) => {
                          event.stopPropagation()
                          setDetailEntryId(entry.id)
                        }}
                        className="min-w-0 truncate rounded-sm text-left font-medium focus-visible:underline"
                      >
                        {title}
                      </button>
                    </div>
                    <div className="mt-1 flex min-w-0 items-center gap-3 text-xs text-muted-foreground">
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span
                          aria-hidden
                          className="size-1.75 shrink-0 rounded-full"
                          style={{ backgroundColor: categoryColor(entry.categoryId) }}
                        />
                        {entry.categoryName}
                      </span>
                      <span className="truncate">{entry.contactName}</span>
                      {entry.marker && (
                        <span
                          className="inline-flex h-5 shrink-0 items-center rounded-full px-2 text-caption font-medium"
                          style={markerBadgeStyle(entry.marker.color)}
                        >
                          {entry.marker.name}
                        </span>
                      )}
                    </div>
                    {entry.notes && (
                      <p className="mt-1 truncate text-xs text-muted-foreground italic" title={entry.notes}>
                        {entry.notes}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="py-3 text-right">{formatBRL(adjustedTotal(entry))}</TableCell>
                  <TableCell className="py-3 text-right font-semibold">
                    {formatBRL(Math.max(0, entry.amount - entry.settledAmount))}
                  </TableCell>
                  <TableCell className="py-3">
                    <span
                      className="inline-flex h-5.5 items-center rounded-full bg-muted px-2 text-xs font-medium text-muted-foreground"
                      style={statusBadgeStyle[entryStatus]}
                    >
                      {statusLabel(entryStatus, kind)}
                    </span>
                  </TableCell>
                  <TableCell
                    className="px-1 py-3 text-center"
                    // The row itself opens the detail Sheet — keep clicks on
                    // this button to the dialog.
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={hasFollowUp ? "Editar acompanhamento" : "Adicionar acompanhamento"}
                            className={cn(!hasFollowUp && "text-muted-foreground")}
                            onClick={() => setNotesEntryId(entry.id)}
                          />
                        }
                      >
                        {hasFollowUp ? <MessageSquareTextIcon /> : <MessageSquarePlusIcon />}
                      </TooltipTrigger>
                      <TooltipContent>{hasFollowUp ? "Editar acompanhamento" : "Adicionar acompanhamento"}</TooltipContent>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>

        <div className="flex flex-col gap-3 rounded-xl bg-muted p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">Totais do período</p>
            <p className="text-xs text-muted-foreground">{periodRangeLabel}</p>
          </div>
          <dl className="grid grid-cols-3 gap-4 sm:flex sm:items-center sm:gap-8">
            <div className="sm:text-right">
              <dt className="text-xs text-muted-foreground">Total</dt>
              <dd className="font-semibold tabular-nums">{formatBRL(summary.total.total)}</dd>
            </div>
            <div className="sm:text-right">
              <dt className="text-xs text-muted-foreground">{config.summaryPaidLabel}</dt>
              <dd className="font-semibold tabular-nums">{formatBRL(summary.paid.total)}</dd>
            </div>
            <div className="sm:text-right">
              <dt className="text-xs text-muted-foreground">Em aberto</dt>
              <dd className="font-semibold tabular-nums">
                {formatBRL(summary.overdue.total + summary.dueToday.total + summary.upcoming.total)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="grid grid-cols-1 items-center gap-3 pt-1 md:grid-cols-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Select value={String(pageSize)} onValueChange={(value) => value && setPageSize(value)}>
              <SelectTrigger className="w-fit" aria-label="Registros por página">
                <SelectValue>{(value: string) => value}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZE_OPTIONS.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span aria-hidden>Registros por página</span>
          </div>

          <nav aria-label="Paginação" className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
                aria-label="Página anterior"
              >
                <ChevronLeftIcon />
                <span className="hidden sm:inline">Anterior</span>
              </Button>
              {pageItems.map((item, index) =>
                item === "ellipsis" ? (
                  <span key={`ellipsis-${index}`} aria-hidden className="px-1.5 text-sm text-muted-foreground">
                    …
                  </span>
                ) : (
                  <Button
                    key={item}
                    variant={item === currentPage ? "secondary" : "ghost"}
                    size="icon-sm"
                    aria-label={`Página ${item}`}
                    aria-current={item === currentPage ? "page" : undefined}
                    onClick={() => setPage(item)}
                    className="tabular-nums"
                  >
                    {item}
                  </Button>
                ),
              )}
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= pages}
                onClick={() => setPage(currentPage + 1)}
                aria-label="Próxima página"
              >
                <span className="hidden sm:inline">Próxima</span>
                <ChevronRightIcon />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Mostrando {pageStart}–{pageEnd} de {filteredEntries.length}
            </p>
          </nav>

          {pages > 1 && (
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground md:justify-end">
              <label htmlFor="go-to-page">Ir para página</label>
              <Input
                id="go-to-page"
                type="number"
                inputMode="numeric"
                min={1}
                max={pages}
                value={goToPageInput}
                onChange={(event) => setGoToPageInput(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && handleGoToPage()}
                className="w-16"
              />
              <Button variant="outline" size="sm" onClick={handleGoToPage}>
                Ir
              </Button>
            </div>
          )}
        </div>
      </div>
      )}

      <EntryDetailSheet
        entry={detailEntry}
        kind={kind}
        open={detailEntry !== null}
        onOpenChange={(nextOpen) => !nextOpen && setDetailEntryId(null)}
        onEdit={(entry) => {
          setDetailEntryId(null)
          setEditingEntry(entry)
        }}
      />

      <EntryNotesDialog
        entry={notesEntry}
        kind={kind}
        markers={markers}
        open={notesEntry !== null}
        onOpenChange={(nextOpen) => !nextOpen && setNotesEntryId(null)}
      />

      <AccountEntryDialog
        entry={editingEntry}
        kind={kind}
        open={editingEntry !== null}
        onOpenChange={(nextOpen) => !nextOpen && setEditingEntry(null)}
        contacts={contacts}
        categories={categories}
        bankAccounts={bankAccounts}
      />
    </Page>
  )
}
