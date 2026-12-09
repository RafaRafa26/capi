"use client"

import * as React from "react"
import { DownloadIcon, FileSpreadsheetIcon, FileTextIcon, FilterIcon, SearchIcon } from "lucide-react"

import { PeriodFilter } from "@/components/accounts/period-filter"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { deriveStatus, receivedTotal, type AccountStatus, type FilterChipKey, type FilterChips, type PeriodRange } from "@/lib/accounts/filter"
import { chipLabel } from "@/lib/accounts/labels"
import { formatBRL } from "@/lib/format"
import { markerBadgeStyle } from "@/lib/marker-colors"
import { cn } from "@/lib/utils"
import type { AccountEntry } from "@/modules/accounts/types"

// O portal do favorecido no celular (RN-38): o link chega pelo WhatsApp, então
// a primeira tela mostra o que importa sem rolar — um resumo, o seletor Em
// aberto / Recebidas / Todas, e a lista por mês, com o mais urgente primeiro.
// Os filtros e a exportação são os mesmos da versão de computador
// (portal-view.tsx), só reorganizados: filtros numa gaveta que sobe de baixo.

export type MobileView = "open" | "received" | "all"

const VIEW_LABEL: Record<MobileView, string> = { open: "Em aberto", received: "Recebidas", all: "Todas" }

const TONE = {
  overdue: "var(--negative)",
  today: "var(--warning)",
  upcoming: "var(--color-capi-lilac)",
  received: "var(--positive)",
} as const

function adjustedTotal(entry: AccountEntry): number {
  return entry.amount + entry.interest + entry.fine - entry.discount
}

function openAmount(entry: AccountEntry): number {
  return Math.max(0, entry.amount - entry.settledAmount)
}

/** O último recebimento — a lista de recebidas agrupa por ele. */
function lastReceipt(entry: AccountEntry): Date | null {
  return entry.settlements[0]?.settledAt ?? entry.paidAt
}

function monthTitle(date: Date): string {
  const text = date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }).replace(" de ", " ")
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function shortMonth(date: Date): string {
  return date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")
}

function dayMonth(date: Date): string {
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
}

function groupByMonth<T>(items: T[], dateOf: (item: T) => Date): { key: string; date: Date; items: T[] }[] {
  const groups: { key: string; date: Date; items: T[] }[] = []
  for (const item of items) {
    const date = dateOf(item)
    const key = `${date.getFullYear()}-${date.getMonth()}`
    const last = groups[groups.length - 1]
    if (last?.key === key) last.items.push(item)
    else groups.push({ key, date, items: [item] })
  }
  return groups
}

function plural(count: number) {
  return count === 1 ? "1 lançamento" : `${count} lançamentos`
}

// ---------------------------------------------------------------- resumo

function Summary({ view, entries, today }: { view: MobileView; entries: AccountEntry[]; today: Date }) {
  let overdue = 0
  let dueToday = 0
  let upcoming = 0
  let received = 0
  let total = 0
  let openCount = 0
  let receivedCount = 0
  for (const entry of entries) {
    const status = deriveStatus(entry, today)
    total += adjustedTotal(entry)
    if (entry.settledAmount > 0) {
      received += receivedTotal(entry)
      receivedCount += 1
    }
    if (status === "PAID") continue
    openCount += 1
    if (status === "OVERDUE") overdue += openAmount(entry)
    else if (status === "DUE_TODAY") dueToday += openAmount(entry)
    else upcoming += openAmount(entry)
  }
  const open = overdue + dueToday + upcoming

  const config = {
    open: {
      value: open,
      caption: `Em aberto · ${plural(openCount)}`,
      base: open,
      bar: [
        [overdue, TONE.overdue],
        [dueToday, TONE.today],
        [upcoming, TONE.upcoming],
      ],
      legend: [
        ["Vencido", overdue, TONE.overdue],
        ["Vence hoje", dueToday, TONE.today],
        ["A vencer", upcoming, TONE.upcoming],
      ],
    },
    received: {
      value: received,
      caption: `Recebidas · ${plural(receivedCount)}`,
      base: total,
      bar: [[received, TONE.received]],
      legend: [
        ["Recebido", received, TONE.received],
        ["Do total de", total, "var(--border)"],
      ],
    },
    all: {
      value: total,
      caption: `Todas · ${plural(entries.length)}`,
      base: total,
      bar: [
        [received, TONE.received],
        [overdue, TONE.overdue],
        [dueToday, TONE.today],
        [upcoming, TONE.upcoming],
      ],
      legend: [
        ["Recebido", received, TONE.received],
        ["Vencido", overdue, TONE.overdue],
        ["Vence hoje", dueToday, TONE.today],
        ["A vencer", upcoming, TONE.upcoming],
      ],
    },
  }[view] as { value: number; caption: string; base: number; bar: [number, string][]; legend: [string, number, string][] }

  return (
    <section className="rounded-2xl border bg-card p-4">
      <p className="text-xs font-medium text-muted-foreground">Suas contas a receber</p>
      <p className="mt-0.5 text-[28px] leading-tight font-bold tracking-tight tabular-nums">{formatBRL(config.value)}</p>
      <p className="text-xs text-muted-foreground">{config.caption}</p>
      <div className="my-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        {config.base > 0 &&
          config.bar.map(([value, color], index) =>
            value > 0 ? (
              <span key={index} style={{ width: `${(value / config.base) * 100}%`, backgroundColor: color }} />
            ) : null,
          )}
      </div>
      <dl className={cn("grid gap-x-3 gap-y-2", config.legend.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {config.legend.map(([label, value, color]) => (
          <div key={label} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
              {label}
            </dt>
            <dd className="truncate text-[13px] font-semibold tabular-nums">{formatBRL(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

// ---------------------------------------------------------------- linhas

const statusText: Record<Exclude<AccountStatus, "PAID">, string> = {
  OVERDUE: "Vencido",
  DUE_TODAY: "Vence hoje",
  UPCOMING: "A vencer",
}

function DateTile({ date, tone }: { date: Date; tone?: string }) {
  return (
    <span
      className="flex w-11 shrink-0 flex-col items-center rounded-xl bg-muted py-1 leading-tight"
      style={tone ? { backgroundColor: `color-mix(in oklch, ${tone} 15%, transparent)`, color: tone } : undefined}
    >
      <span className="text-base font-bold tabular-nums">{date.getDate()}</span>
      <span className={cn("text-[10.5px] font-semibold", !tone && "text-muted-foreground")}>{shortMonth(date)}</span>
    </span>
  )
}

function Row({
  entry,
  view,
  today,
  onOpen,
}: {
  entry: AccountEntry
  view: MobileView
  today: Date
  onOpen: (id: string) => void
}) {
  const status = deriveStatus(entry, today)
  const asReceived = view === "received" || (view === "all" && status === "PAID")
  const receiptDate = lastReceipt(entry)

  let tileDate = entry.dueDate
  let tone: string | undefined
  let value = openAmount(entry)
  let note: string
  let noteColor: string = "var(--muted-foreground)"

  if (asReceived) {
    tileDate = view === "received" && receiptDate ? receiptDate : entry.dueDate
    tone = view === "received" ? TONE.received : undefined
    value = receivedTotal(entry)
    note = status === "PAID" ? (receiptDate ? `recebido ${dayMonth(receiptDate)}` : "recebido") : "parcial"
    noteColor = TONE.received
  } else {
    if (status === "OVERDUE") tone = TONE.overdue
    if (status === "DUE_TODAY") tone = TONE.today
    note = entry.settledAmount > 0 ? "falta · parcial" : statusText[status as Exclude<AccountStatus, "PAID">]
    if (status === "OVERDUE") noteColor = TONE.overdue
    if (status === "DUE_TODAY") noteColor = TONE.today
  }

  const single = !entry.installment || entry.contract?.installmentsCount === 1
  const subtitle = `${single ? "Parcela única" : `Parcela ${entry.installment}`} · ${entry.description}`

  return (
    <button
      type="button"
      onClick={() => onOpen(entry.id)}
      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b px-4 py-2.5 text-left last:border-b-0 active:bg-muted/60"
    >
      <DateTile date={tileDate} tone={tone} />
      <span className="min-w-0">
        <span className="block truncate text-[13.5px] font-semibold">{entry.contactName}</span>
        <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
        {entry.marker && view !== "received" && (
          <span
            className="mt-1 inline-flex h-4.5 max-w-full items-center truncate rounded-full px-1.5 text-[10.5px] font-semibold"
            style={markerBadgeStyle(entry.marker.color)}
          >
            {entry.marker.name}
          </span>
        )}
      </span>
      <span className="text-right">
        <span className="block text-[13.5px] font-semibold whitespace-nowrap tabular-nums">{formatBRL(value)}</span>
        <span className="block text-[11px] font-semibold whitespace-nowrap" style={{ color: noteColor }}>
          {note}
        </span>
      </span>
    </button>
  )
}

// ---------------------------------------------------------------- filtros

function TogglePill({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-[13px] font-medium",
        selected ? "border-foreground bg-foreground text-background" : "bg-card text-muted-foreground",
      )}
    >
      {children}
    </button>
  )
}

function FiltersSheet({
  open,
  onOpenChange,
  period,
  onPeriodChange,
  today,
  chips,
  chipKeys,
  chipOptions,
  onToggle,
  onClear,
  resultCount,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  period: PeriodRange
  onPeriodChange: (range: PeriodRange) => void
  today: Date
  chips: FilterChips
  chipKeys: FilterChipKey[]
  chipOptions: Partial<Record<FilterChipKey, string[]>>
  onToggle: (key: FilterChipKey, value: string) => void
  onClear: () => void
  resultCount: number
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85svh] gap-0 rounded-t-2xl p-0">
        <SheetHeader className="px-4 pt-4 pb-2">
          <SheetTitle>Filtros</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4">
          <PeriodFilter value={period} onChange={onPeriodChange} today={today} />
          {chipKeys.map((key) => {
            const options = chipOptions[key] ?? []
            if (options.length === 0) return null
            return (
              <div key={key} className="flex flex-col gap-2">
                <p className="text-xs font-semibold text-muted-foreground">{chipLabel[key]}</p>
                <div className="flex flex-wrap gap-2">
                  {options.map((value) => (
                    <TogglePill
                      key={value}
                      selected={chips[key]?.includes(value) ?? false}
                      onClick={() => onToggle(key, value)}
                    >
                      {value}
                    </TogglePill>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        <div className="flex gap-2 border-t p-4">
          <Button variant="outline" className="h-10 flex-1" onClick={onClear}>
            Limpar
          </Button>
          <Button className="h-10 flex-1" onClick={() => onOpenChange(false)}>
            Ver {plural(resultCount)}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ---------------------------------------------------------------- tela

export function PortalMobile({
  organizationName,
  beneficiaryName,
  entries,
  today,
  search,
  onSearch,
  period,
  onPeriodChange,
  chips,
  chipKeys,
  chipOptions,
  onToggleChip,
  onClearFilters,
  exportHref,
  onOpen,
}: {
  organizationName: string
  beneficiaryName: string
  /** Já filtradas por período, busca e filtros da gaveta, por vencimento. */
  entries: AccountEntry[]
  today: Date
  search: string
  onSearch: (value: string) => void
  period: PeriodRange
  onPeriodChange: (range: PeriodRange) => void
  chips: FilterChips
  chipKeys: FilterChipKey[]
  chipOptions: Partial<Record<FilterChipKey, string[]>>
  onToggleChip: (key: FilterChipKey, value: string) => void
  onClearFilters: () => void
  exportHref: (format: "pdf" | "xlsx") => string
  onOpen: (id: string) => void
}) {
  const [view, setView] = React.useState<MobileView>("open")
  const [filtersOpen, setFiltersOpen] = React.useState(false)

  const openEntries = entries.filter((entry) => deriveStatus(entry, today) !== "PAID")
  const receivedEntries = entries
    .filter((entry) => entry.settledAmount > 0)
    .sort((a, b) => (lastReceipt(b)?.getTime() ?? 0) - (lastReceipt(a)?.getTime() ?? 0))
  const counts: Record<MobileView, number> = {
    open: openEntries.length,
    received: receivedEntries.length,
    all: entries.length,
  }
  const listed = view === "open" ? openEntries : view === "received" ? receivedEntries : entries
  const groups =
    view === "received"
      ? groupByMonth(listed, (entry) => lastReceipt(entry) ?? entry.dueDate)
      : groupByMonth(listed, (entry) => entry.dueDate)
  const groupTotal = (items: AccountEntry[]) =>
    items.reduce(
      (sum, entry) =>
        sum + (view === "received" ? receivedTotal(entry) : view === "open" ? openAmount(entry) : adjustedTotal(entry)),
      0,
    )
  const activeFilters =
    Object.values(chips).reduce((sum, values) => sum + (values?.length ?? 0), 0) + (period.preset === "all" ? 0 : 1)

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background/95 px-4 py-2.5 backdrop-blur">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-muted-foreground">{organizationName}</p>
          <p className="truncate text-base font-bold tracking-tight">{beneficiaryName}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="Exportar" />}>
            <DownloadIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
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
      </header>

      <div className="flex flex-col gap-3 px-4 pt-3">
        <Summary view={view} entries={entries} today={today} />

        <div role="tablist" aria-label="Quais contas mostrar" className="grid grid-cols-3 gap-1 rounded-xl border bg-card p-1">
          {(Object.keys(VIEW_LABEL) as MobileView[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              className={cn(
                "rounded-lg py-2 text-[13px] font-semibold whitespace-nowrap",
                view === key ? "bg-foreground text-background" : "text-muted-foreground",
              )}
            >
              {VIEW_LABEL[key]} <span className="font-medium opacity-60 tabular-nums">{counts[key]}</span>
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar cliente ou descrição"
              className="h-10 pl-8 text-base sm:text-sm"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
            />
          </div>
          <Button variant="outline" className="h-10" onClick={() => setFiltersOpen(true)}>
            <FilterIcon />
            Filtros
            {activeFilters > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                {activeFilters}
              </span>
            )}
          </Button>
        </div>
      </div>

      <div className="mt-2 flex-1">
        {groups.length === 0 ? (
          <p className="px-4 py-12 text-center text-sm text-muted-foreground">
            {view === "open" ? "Nada em aberto neste filtro." : "Nenhum lançamento neste filtro."}
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.key}>
              <div className="flex items-baseline justify-between px-4 pt-3 pb-1 text-xs font-semibold text-muted-foreground">
                <span>{view === "received" ? `Recebido em ${monthTitle(group.date).toLowerCase()}` : monthTitle(group.date)}</span>
                <span className="tabular-nums">{formatBRL(groupTotal(group.items))}</span>
              </div>
              {group.items.map((entry) => (
                <Row key={entry.id} entry={entry} view={view} today={today} onOpen={onOpen} />
              ))}
            </section>
          ))
        )}
      </div>

      <footer className="px-4 pt-6 pb-8 text-center text-xs text-muted-foreground">{organizationName} · via Capi</footer>

      <FiltersSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        period={period}
        onPeriodChange={onPeriodChange}
        today={today}
        chips={chips}
        chipKeys={chipKeys}
        chipOptions={chipOptions}
        onToggle={onToggleChip}
        onClear={onClearFilters}
        resultCount={listed.length}
      />
    </div>
  )
}
