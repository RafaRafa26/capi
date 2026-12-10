"use client"

import * as React from "react"
import { usePathname, useSearchParams } from "next/navigation"
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FilterIcon,
  RepeatIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react"

import { FilterChip } from "@/components/accounts/filter-chip"
import { PeriodFilter } from "@/components/accounts/period-filter"
import { PortalEntrySheet } from "@/components/portal/portal-entry-sheet"
import { PortalMobile } from "@/components/portal/portal-mobile"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  applyAccountsFilters,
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
import { chipLabel, statusBadgeStyle, statusLabel } from "@/lib/accounts/labels"
import {
  encodeChipValues,
  parseChipsFromParams,
  parsePeriodFromParams,
  parseStatusesFromParams,
  parseViewFromParams,
  periodToParams,
} from "@/lib/accounts/params"
import { formatBRL, formatDate } from "@/lib/format"
import { markerBadgeStyle } from "@/lib/marker-colors"
import { PORTAL_CHIP_KEYS, withPortalDefaults } from "@/lib/portal/params"
import { cn } from "@/lib/utils"
import type { AccountEntry } from "@/modules/accounts/types"
import type { PortalData } from "@/modules/portal/types"

// O portal do favorecido (RN-38): a tela de Contas a receber da empresa, só
// de leitura, com as contas que envolvem o favorecido do link. Mesmos filtros,
// cartões e exportação (lib/accounts), sem nenhuma ação que grave — não há
// server action aqui, e os componentes da tela interna que editam não são
// importados.

const PAGE_SIZE = 25

type SummaryKey = "overdue" | "dueToday" | "upcoming" | "paid" | "total"

const summaryCells: { key: SummaryKey; label: string; dot: string; value: string }[] = [
  { key: "overdue", label: "Vencidos", dot: "var(--negative)", value: "text-negative" },
  { key: "dueToday", label: "Vencem hoje", dot: "var(--warning)", value: "" },
  { key: "upcoming", label: "A vencer", dot: "var(--muted-foreground)", value: "" },
  { key: "paid", label: "Recebidos", dot: "var(--positive)", value: "text-positive" },
  { key: "total", label: "Total do período", dot: "var(--foreground)", value: "" },
]

const summaryStatus: Record<Exclude<SummaryKey, "total">, AccountStatus> = {
  overdue: "OVERDUE",
  dueToday: "DUE_TODAY",
  upcoming: "UPCOMING",
  paid: "PAID",
}

// Juros/multa/desconto da baixa (RN-03) mudam o que de fato entrou.
function adjustedTotal(entry: AccountEntry): number {
  return entry.amount + entry.interest + entry.fine - entry.discount
}

function openAmount(entry: AccountEntry): number {
  return Math.max(0, entry.amount - entry.settledAmount)
}

function entryTitle(entry: AccountEntry): string {
  return entry.installment ? `${entry.installment} - ${entry.description}` : entry.description
}

/** "Antônio Ribeiro 60%, Carlos Antunes 40%" — só quando a venda é dividida. */
function repasseLabel(entry: AccountEntry): string | null {
  if (entry.allocations.length < 2) return null
  return entry.allocations
    .map((allocation) =>
      allocation.percentage !== null ? `${allocation.beneficiaryName} ${allocation.percentage}%` : allocation.beneficiaryName,
    )
    .join(", ")
}

function StatusBadge({ status }: { status: AccountStatus }) {
  return (
    <span
      className="inline-flex h-5.5 shrink-0 items-center rounded-full bg-muted px-2 text-xs font-medium whitespace-nowrap text-muted-foreground"
      style={statusBadgeStyle[status]}
    >
      {statusLabel(status, "rec")}
    </span>
  )
}

function FollowUp({ entry }: { entry: AccountEntry }) {
  if (!entry.marker && !entry.notes) return null
  return (
    <div className="mt-1.5 flex flex-col gap-1">
      {entry.marker && (
        <span
          className="inline-flex h-5 w-fit items-center rounded-full px-2 text-[11px] font-medium"
          style={markerBadgeStyle(entry.marker.color)}
        >
          {entry.marker.name}
        </span>
      )}
      {entry.notes && <p className="line-clamp-2 text-xs text-muted-foreground italic">{entry.notes}</p>}
    </div>
  )
}

export function PortalView({ data }: { data: PortalData }) {
  const pathname = usePathname()
  const rawParams = useSearchParams()
  const searchParams = React.useMemo(() => withPortalDefaults(rawParams), [rawParams])
  const today = React.useMemo(() => new Date(), [])
  const [detailEntryId, setDetailEntryId] = React.useState<string | null>(null)
  const [openChipKey, setOpenChipKey] = React.useState<FilterChipKey | null>(null)

  const period = React.useMemo(() => parsePeriodFromParams(searchParams, today), [searchParams, today])
  const search = searchParams.get("q") ?? ""
  const chips = React.useMemo(() => {
    const parsed = parseChipsFromParams(searchParams)
    // Só os filtros que o portal oferece, mesmo num link editado à mão.
    return Object.fromEntries(
      Object.entries(parsed).filter(([key]) => PORTAL_CHIP_KEYS.includes(key as FilterChipKey)),
    ) as FilterChips
  }, [searchParams])
  const status = (searchParams.get("card") as AccountStatus | null) || null
  const sortField = (searchParams.get("sort") as SortField | null) || "dueDate"
  const sortDirection = (searchParams.get("dir") as SortDirection | null) || "asc"
  const page = Number(searchParams.get("page") ?? "1") || 1

  // O celular guarda o grupo (Em aberto / Recebidas / Todas) e a situação no
  // endereço, para o arquivo exportado sair igual à tela. O computador filtra
  // a situação pelos cartões do topo e não tem grupo: o arquivo dele não leva esses dois.
  const mobileView = parseViewFromParams(searchParams) ?? "open"
  const statuses = parseStatusesFromParams(searchParams)

  function exportHref(format: "pdf" | "xlsx") {
    const params = new URLSearchParams(searchParams.toString())
    params.delete("view")
    params.delete("sit")
    return `${pathname}/${format}?${params.toString()}`
  }

  function mobileExportHref(format: "pdf" | "xlsx") {
    const params = new URLSearchParams(searchParams.toString())
    params.delete("card")
    params.set("view", mobileView)
    return `${pathname}/${format}?${params.toString()}`
  }

  function updateParams(patch: Record<string, string | null>, options: { resetPage?: boolean } = {}) {
    const params = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) params.delete(key)
      else params.set(key, value)
    }
    if (options.resetPage !== false && !("page" in patch)) params.delete("page")
    // Tudo é filtrado no navegador: só a URL muda, sem ida ao servidor.
    window.history.replaceState(null, "", `${pathname}?${params.toString()}`)
  }

  function setChips(next: FilterChips) {
    const patch: Record<string, string | null> = {}
    for (const key of PORTAL_CHIP_KEYS) {
      const values = next[key]
      patch[`f_${key}`] = values ? encodeChipValues(values) : null
    }
    updateParams(patch)
  }

  function addChip(key: FilterChipKey) {
    if (!(key in chips)) setChips({ ...chips, [key]: [] })
    setOpenChipKey(key)
  }

  function applyChipValues(key: FilterChipKey, values: string[]) {
    if (values.length === 0) {
      removeChip(key)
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
    for (const key of PORTAL_CHIP_KEYS) patch[`f_${key}`] = null
    updateParams(patch)
  }

  function toggleSort(field: SortField) {
    if (sortField === field) updateParams({ dir: sortDirection === "asc" ? "desc" : "asc" }, { resetPage: false })
    else updateParams({ sort: field, dir: "asc" }, { resetPage: false })
  }

  const { entries: filtered, summary } = React.useMemo(
    () =>
      applyAccountsFilters(data.entries, {
        period,
        search,
        chips,
        status,
        sort: { field: sortField, direction: sortDirection },
        today,
      }),
    [data.entries, period, search, chips, status, sortField, sortDirection, today],
  )

  // O celular separa Em aberto / Recebidas / Todas no próprio seletor: aqui só
  // período, busca e filtros da gaveta, sempre por vencimento.
  const mobileEntries = React.useMemo(
    () =>
      applyAccountsFilters(data.entries, {
        period,
        search,
        chips,
        status: null,
        sort: { field: "dueDate", direction: "asc" },
        today,
      }).entries,
    [data.entries, period, search, chips, today],
  )

  function toggleChipValue(key: FilterChipKey, value: string) {
    const current = chips[key] ?? []
    const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
    const updated = { ...chips }
    if (next.length > 0) updated[key] = next
    else delete updated[key]
    setChips(updated)
  }

  function toggleStatus(status: AccountStatus) {
    const next = statuses.includes(status) ? statuses.filter((item) => item !== status) : [...statuses, status]
    updateParams({ sit: next.length > 0 ? next.join(",") : null })
  }

  function clearMobileFilters() {
    const patch: Record<string, string | null> = { period: "all", from: null, to: null, sit: null }
    for (const key of PORTAL_CHIP_KEYS) patch[`f_${key}`] = null
    updateParams(patch)
  }

  const pages = totalPages(filtered.length, PAGE_SIZE)
  const currentPage = Math.max(1, Math.min(page, pages))
  const pageEntries = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const pageStart = filtered.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1
  const pageEnd = Math.min(currentPage * PAGE_SIZE, filtered.length)

  const chipOptions = React.useMemo(
    () => ({
      client: distinctChipValues(data.entries, "client"),
      category: distinctChipValues(data.entries, "category"),
      paymentMethod: distinctChipValues(data.entries, "paymentMethod"),
      marker: [NO_MARKER_LABEL, ...distinctChipValues(data.entries, "marker").filter((name) => name !== NO_MARKER_LABEL)],
    }),
    [data.entries],
  )
  const activeChipKeys = PORTAL_CHIP_KEYS.filter((key) => key in chips)
  const clientCounts = React.useMemo(() => {
    const counts = new Map<string, number>()
    for (const entry of data.entries) counts.set(entry.contactName, (counts.get(entry.contactName) ?? 0) + 1)
    return counts
  }, [data.entries])

  const detailEntry = detailEntryId ? (data.entries.find((entry) => entry.id === detailEntryId) ?? null) : null

  function sortIcon(field: SortField) {
    if (sortField !== field) return <ArrowUpDownIcon className="size-3.5 text-muted-foreground" />
    return sortDirection === "asc" ? <ArrowUpIcon className="size-3.5" /> : <ArrowDownIcon className="size-3.5" />
  }

  function openOnKey(event: React.KeyboardEvent, entryId: string) {
    if (event.key !== "Enter" && event.key !== " ") return
    event.preventDefault()
    setDetailEntryId(entryId)
  }

  return (
    <>
      {/* Computador: a tela de Contas a receber da empresa. */}
      <div className="mx-auto hidden w-full max-w-290 flex-col gap-5 px-6 pt-6 pb-10 md:flex">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted-foreground">{data.organizationName}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">Contas a receber</h1>
            <p className="text-sm text-muted-foreground">{data.beneficiaryName}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button className="h-8.5" />}>
                <DownloadIcon />
                Exportar
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {/* Plain <a>: são arquivos de um route handler, não páginas. */}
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
          </div>
        </header>

        <div className="flex flex-wrap items-end gap-2.5">
          <PeriodFilter
            value={period}
            onChange={(range: PeriodRange) => updateParams(periodToParams(range, today))}
            today={today}
          />
          <div className="relative w-full sm:w-65">
            <SearchIcon className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por cliente ou descrição..."
              className="h-8.5 pl-8"
              value={search}
              onChange={(event) => updateParams({ q: event.target.value || null })}
            />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" className="h-8.5" />}>
              <FilterIcon />
              Mais filtros
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {PORTAL_CHIP_KEYS.map((key) => (
                <DropdownMenuItem key={key} onClick={() => addChip(key)}>
                  {chipLabel[key]}
                  {(chips[key]?.length ?? 0) > 0 && <span className="ml-auto text-xs">✓</span>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {activeChipKeys.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {activeChipKeys.map((key) => (
              <FilterChip
                key={key}
                label={chipLabel[key]}
                options={chipOptions[key as keyof typeof chipOptions]}
                selected={chips[key] ?? []}
                open={openChipKey === key}
                onOpenChange={(open) => setOpenChipKey(open ? key : null)}
                onApply={(values) => applyChipValues(key, values)}
                onRemove={() => removeChip(key)}
                allowSelectAll={key === "client"}
              />
            ))}
            <button
              type="button"
              onClick={clearFilters}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <Trash2Icon className="size-3.5" />
              Limpar filtros
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:flex sm:flex-wrap">
          {summaryCells.map((cell) => {
            const isTotal = cell.key === "total"
            const isActive = isTotal ? status === null : status === summaryStatus[cell.key as Exclude<SummaryKey, "total">]
            const cellData = summary[cell.key]
            return (
              <button
                key={cell.key}
                type="button"
                onClick={() =>
                  updateParams({
                    card: isTotal || isActive ? null : summaryStatus[cell.key as Exclude<SummaryKey, "total">],
                  })
                }
                className={cn(
                  "flex flex-col gap-1 rounded-lg px-3 py-2 text-left transition-all sm:min-w-37.5 sm:flex-1",
                  isTotal && "col-span-2",
                  isActive ? "bg-card shadow-sm ring-1 ring-border" : "hover:bg-card/50",
                )}
              >
                <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: cell.dot }} />
                    {cell.label}
                  </span>
                  <span>{cellData.count}</span>
                </span>
                <span className={cn("text-base font-semibold sm:text-lg", cell.value)}>{formatBRL(cellData.total)}</span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-[12.5px] text-muted-foreground">{filtered.length} lançamentos</p>

          <div className="rounded-xl border">
            <table className="w-full table-fixed border-collapse text-sm">
              <thead>
                <tr className="h-10 border-b text-xs text-muted-foreground">
                  <th className="w-26 px-3 text-left font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("dueDate")}
                      className={cn("flex items-center gap-1", sortField === "dueDate" && "font-semibold text-foreground")}
                    >
                      Vencimento
                      {sortIcon("dueDate")}
                    </button>
                  </th>
                  <th className="w-26 px-3 text-left font-medium">Recebimento</th>
                  <th className="px-3 text-left font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("description")}
                      className={cn("flex items-center gap-1", sortField === "description" && "font-semibold text-foreground")}
                    >
                      Resumo do lançamento
                      {sortIcon("description")}
                    </button>
                  </th>
                  <th className="w-29 px-3 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort("amount")}
                      className={cn("ml-auto flex items-center gap-1", sortField === "amount" && "font-semibold text-foreground")}
                    >
                      Total
                      {sortIcon("amount")}
                    </button>
                  </th>
                  <th className="w-29 px-3 text-right font-medium">A receber</th>
                  <th className="w-28 px-3 text-left font-medium">Situação</th>
                </tr>
              </thead>
              <tbody>
                {pageEntries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-16 text-center text-sm text-muted-foreground">
                      Nenhum lançamento neste filtro.
                    </td>
                  </tr>
                ) : (
                  pageEntries.map((entry) => {
                    const entryStatus = deriveStatus(entry, today)
                    const repasse = repasseLabel(entry)
                    return (
                      <tr
                        key={entry.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setDetailEntryId(entry.id)}
                        onKeyDown={(event) => openOnKey(event, entry.id)}
                        className="cursor-pointer border-b text-[13px] last:border-b-0 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                      >
                        <td className="px-3 py-3 align-top tabular-nums">{formatDate(entry.dueDate)}</td>
                        <td className="px-3 py-3 align-top tabular-nums text-muted-foreground">
                          {entry.paidAt ? formatDate(entry.paidAt) : "—"}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {entry.contract?.modality === "RECURRING" && (
                              <RepeatIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Recorrente" />
                            )}
                            <p className="truncate font-medium">{entryTitle(entry)}</p>
                          </div>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {entry.contactName}
                            {repasse && ` · Repasse: ${repasse}`}
                          </p>
                          <FollowUp entry={entry} />
                        </td>
                        <td className="px-3 py-3 text-right align-top tabular-nums">{formatBRL(adjustedTotal(entry))}</td>
                        <td className="px-3 py-3 text-right align-top font-semibold tabular-nums">
                          {formatBRL(openAmount(entry))}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <StatusBadge status={entryStatus} />
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>


          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted p-3.5">
            <div>
              <p className="text-sm font-semibold">Totais do período</p>
              <p className="text-xs text-muted-foreground">
                {period.from && period.to ? `${formatDate(period.from)} – ${formatDate(period.to)}` : "Todo o período"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Total</p>
                <p className="font-semibold">{formatBRL(summary.total.total)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Recebidos</p>
                <p className="font-semibold">{formatBRL(summary.paid.total)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Em aberto</p>
                <p className="font-semibold">
                  {formatBRL(summary.overdue.total + summary.dueToday.total + summary.upcoming.total)}
                </p>
              </div>
            </div>
          </div>

          {pages > 1 && (
            <div className="flex flex-col items-center gap-1">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => updateParams({ page: String(currentPage - 1) }, { resetPage: false })}
                >
                  ‹ Anterior
                </Button>
                <span className="text-sm text-muted-foreground">
                  Página {currentPage} de {pages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= pages}
                  onClick={() => updateParams({ page: String(currentPage + 1) }, { resetPage: false })}
                >
                  Próxima ›
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Mostrando {pageStart} – {pageEnd} de {filtered.length} lançamentos
              </p>
            </div>
          )}
        </div>

        <footer className="pt-4 text-center text-xs text-muted-foreground">{data.organizationName} · via Capi</footer>
      </div>

      {/* Celular: resumo, Em aberto / Recebidas / Todas e a lista por mês (portal-mobile.tsx). */}
      <div className="md:hidden">
        <PortalMobile
          organizationName={data.organizationName}
          beneficiaryName={data.beneficiaryName}
          entries={mobileEntries}
          today={today}
          view={mobileView}
          onViewChange={(view) => updateParams({ view })}
          statuses={statuses}
          onToggleStatus={toggleStatus}
          search={search}
          onSearch={(value) => updateParams({ q: value || null })}
          period={period}
          onPeriodChange={(range) => updateParams(periodToParams(range, today))}
          chips={chips}
          chipKeys={PORTAL_CHIP_KEYS}
          chipOptions={chipOptions}
          clientCounts={clientCounts}
          onToggleChip={toggleChipValue}
          onSetChip={applyChipValues}
          onClearFilters={clearMobileFilters}
          exportHref={mobileExportHref}
          onOpen={setDetailEntryId}
        />
      </div>

      <PortalEntrySheet
        entry={detailEntry}
        entries={data.entries}
        payouts={detailEntry ? (data.payoutsByEntry[detailEntry.id] ?? []) : []}
        beneficiaryName={data.beneficiaryName}
        open={detailEntry !== null}
        onOpenChange={(open) => !open && setDetailEntryId(null)}
      />
    </>
  )
}
