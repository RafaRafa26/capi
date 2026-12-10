"use client"

import * as React from "react"
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, DownloadIcon, FilterIcon, SearchIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  deriveStatus,
  filterByStatuses,
  filterByView,
  getPeriodRange,
  periodLabel,
  receivedTotal,
  type AccountStatus,
  type EntryView,
  type FilterChipKey,
  type FilterChips,
  type PeriodPreset,
  type PeriodRange,
} from "@/lib/accounts/filter"
import { chipLabel } from "@/lib/accounts/labels"
import { fromParamDate, toParamDate } from "@/lib/accounts/params"
import { formatBRL } from "@/lib/format"
import { markerBadgeStyle } from "@/lib/marker-colors"
import { cn } from "@/lib/utils"
import type { AccountEntry } from "@/modules/accounts/types"

// O portal do favorecido no celular (RN-38): o link chega pelo WhatsApp, então
// a primeira tela mostra o que importa sem rolar — um resumo, o seletor Em
// aberto / Recebidas / Todas, e a lista por mês, com o mais urgente primeiro.
// Os filtros e a exportação são os mesmos da versão de computador
// (portal-view.tsx), só reorganizados: filtros numa gaveta que sobe de baixo.

export type MobileView = EntryView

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

const STATUS_ORDER: AccountStatus[] = ["OVERDUE", "DUE_TODAY", "UPCOMING", "PAID"]
const STATUS_LABEL: Record<AccountStatus, string> = {
  OVERDUE: "Vencido",
  DUE_TODAY: "Vence hoje",
  UPCOMING: "A vencer",
  PAID: "Recebido",
}
const STATUS_TONE: Record<AccountStatus, string> = {
  OVERDUE: TONE.overdue,
  DUE_TODAY: TONE.today,
  UPCOMING: TONE.upcoming,
  PAID: TONE.received,
}

const PERIOD_OPTIONS: { preset: PeriodPreset; label: string }[] = [
  { preset: "all", label: "Todo o período" },
  { preset: "month", label: "Este mês" },
  { preset: "next30", label: "Próximos 30 dias" },
  { preset: "year", label: "Este ano" },
  { preset: "custom", label: "Escolher datas" },
]

/** Sem acento e em minúsculas — "jose" acha "José". */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}

function TogglePill({
  selected,
  onClick,
  tone,
  disabled,
  children,
}: {
  selected: boolean
  onClick: () => void
  tone?: string
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "rounded-full border px-3 py-1.5 text-[13px] font-medium disabled:opacity-40",
        selected ? "border-foreground bg-foreground text-background" : "bg-card text-muted-foreground",
      )}
      style={selected && tone ? { backgroundColor: tone, borderColor: tone, color: "var(--background)" } : undefined}
    >
      {children}
    </button>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-semibold text-muted-foreground">{title}</p>
      {children}
    </div>
  )
}

/** Opções prontas e, em "Escolher datas", De e Até no calendário do próprio celular. */
function PeriodSection({
  period,
  onPeriodChange,
  today,
}: {
  period: PeriodRange
  onPeriodChange: (range: PeriodRange) => void
  today: Date
}) {
  const [custom, setCustom] = React.useState(period.preset === "custom")
  const [from, setFrom] = React.useState(period.preset === "custom" && period.from ? toParamDate(period.from) : "")
  const [to, setTo] = React.useState(period.preset === "custom" && period.to ? toParamDate(period.to) : "")
  const selected: PeriodPreset = custom ? "custom" : period.preset

  function choose(preset: PeriodPreset) {
    if (preset === "custom") {
      setCustom(true)
      return
    }
    setCustom(false)
    onPeriodChange(getPeriodRange(preset, today))
  }

  function changeDate(which: "from" | "to", value: string) {
    const nextFrom = which === "from" ? value : from
    const nextTo = which === "to" ? value : to
    if (which === "from") setFrom(value)
    else setTo(value)
    const start = fromParamDate(nextFrom)
    const end = fromParamDate(nextTo)
    if (!start || !end) return
    // Datas trocadas viram o intervalo certo, em vez de uma lista vazia.
    const [first, last] = start <= end ? [start, end] : [end, start]
    onPeriodChange(getPeriodRange("custom", today, { from: first, to: last }))
  }

  return (
    <Section title="Vencimento">
      <div className="flex flex-wrap gap-2">
        {PERIOD_OPTIONS.map((option) => (
          <TogglePill key={option.preset} selected={selected === option.preset} onClick={() => choose(option.preset)}>
            {option.label}
          </TogglePill>
        ))}
      </div>
      {custom && (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 rounded-xl border bg-card px-3 py-2">
            <span className="text-[11px] font-semibold text-muted-foreground">De</span>
            <input
              type="date"
              value={from}
              onChange={(event) => changeDate("from", event.target.value)}
              className="w-full bg-transparent text-base outline-none [color-scheme:light_dark]"
            />
          </label>
          <label className="flex flex-col gap-1 rounded-xl border bg-card px-3 py-2">
            <span className="text-[11px] font-semibold text-muted-foreground">Até</span>
            <input
              type="date"
              value={to}
              onChange={(event) => changeDate("to", event.target.value)}
              className="w-full bg-transparent text-base outline-none [color-scheme:light_dark]"
            />
          </label>
        </div>
      )}
    </Section>
  )
}

/** A tela de clientes da gaveta: busca e caixas de marcar, os marcados no topo. */
function ClientPicker({
  options,
  counts,
  selected,
  onApply,
  onBack,
}: {
  options: string[]
  counts: Map<string, number>
  selected: string[]
  onApply: (values: string[]) => void
  onBack: () => void
}) {
  const [query, setQuery] = React.useState("")
  const [draft, setDraft] = React.useState(() => new Set(selected))
  const term = normalize(query.trim())
  const matches = options.filter((name) => !term || normalize(name).includes(term))
  const checked = matches.filter((name) => draft.has(name))
  const unchecked = matches.filter((name) => !draft.has(name))

  function toggle(name: string) {
    setDraft((current) => {
      const next = new Set(current)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  const item = (name: string) => (
    <button
      key={name}
      type="button"
      role="checkbox"
      aria-checked={draft.has(name)}
      onClick={() => toggle(name)}
      className="flex w-full items-center gap-3 border-b px-4 py-2.5 text-left active:bg-muted/60"
    >
      <span
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-md border-2",
          draft.has(name) ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50",
        )}
      >
        {draft.has(name) && <CheckIcon className="size-3.5" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{name}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{counts.get(name) ?? 0}</span>
    </button>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b px-2 py-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ChevronLeftIcon />
          Filtros
        </Button>
        <p className="text-base font-semibold">Cliente</p>
        <Button variant="ghost" size="sm" onClick={() => setDraft(new Set())} disabled={draft.size === 0}>
          Limpar
        </Button>
      </div>
      <div className="relative px-4 pt-3 pb-2">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-6.5 mt-0.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar cliente"
          className="h-10 pl-8 text-base"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {checked.length > 0 && (
          <>
            <p className="px-4 pt-2 pb-1 text-[11px] font-bold text-muted-foreground">Selecionados</p>
            {checked.map(item)}
          </>
        )}
        {unchecked.length > 0 && (
          <>
            <p className="px-4 pt-2 pb-1 text-[11px] font-bold text-muted-foreground">
              {term ? "Resultados" : "Todos os clientes"}
            </p>
            {unchecked.map(item)}
          </>
        )}
        {matches.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">Nenhum cliente com esse nome.</p>}
      </div>
      <div className="border-t p-4">
        <Button className="h-10 w-full" onClick={() => onApply([...draft])}>
          {draft.size === 0 ? "Aplicar · todos os clientes" : `Aplicar · ${draft.size === 1 ? "1 cliente" : `${draft.size} clientes`}`}
        </Button>
      </div>
    </div>
  )
}

function FiltersSheet({
  open,
  onOpenChange,
  statuses,
  statusCounts,
  onToggleStatus,
  period,
  onPeriodChange,
  today,
  chips,
  chipKeys,
  chipOptions,
  clientCounts,
  onToggle,
  onSetChip,
  onClear,
  resultCount,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  statuses: AccountStatus[]
  statusCounts: Record<AccountStatus, number>
  onToggleStatus: (status: AccountStatus) => void
  period: PeriodRange
  onPeriodChange: (range: PeriodRange) => void
  today: Date
  chips: FilterChips
  chipKeys: FilterChipKey[]
  chipOptions: Partial<Record<FilterChipKey, string[]>>
  clientCounts: Map<string, number>
  onToggle: (key: FilterChipKey, value: string) => void
  onSetChip: (key: FilterChipKey, values: string[]) => void
  onClear: () => void
  resultCount: number
}) {
  const [panel, setPanel] = React.useState<"main" | "client">("main")
  const clients = chips.client ?? []

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) setPanel("main")
      }}
    >
      <SheetContent side="bottom" className="gap-0 rounded-t-2xl p-0 data-[side=bottom]:h-[88svh]" showCloseButton={panel === "main"}>
        {panel === "client" ? (
          <ClientPicker
            options={chipOptions.client ?? []}
            counts={clientCounts}
            selected={clients}
            onBack={() => setPanel("main")}
            onApply={(values) => {
              onSetChip("client", values)
              setPanel("main")
            }}
          />
        ) : (
          <>
            <SheetHeader className="px-4 pt-4 pb-2">
              <SheetTitle>Filtros</SheetTitle>
            </SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4">
              <Section title="Situação">
                <div className="flex flex-wrap gap-2">
                  {STATUS_ORDER.map((status) => (
                    <TogglePill
                      key={status}
                      selected={statuses.includes(status)}
                      tone={STATUS_TONE[status]}
                      disabled={statusCounts[status] === 0 && !statuses.includes(status)}
                      onClick={() => onToggleStatus(status)}
                    >
                      {STATUS_LABEL[status]} <span className="opacity-60 tabular-nums">{statusCounts[status]}</span>
                    </TogglePill>
                  ))}
                </div>
              </Section>

              <PeriodSection period={period} onPeriodChange={onPeriodChange} today={today} />

              {(chipOptions.client?.length ?? 0) > 0 && (
                <Section title="Cliente">
                  <button
                    type="button"
                    onClick={() => setPanel("client")}
                    className="flex items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2.5 text-left"
                  >
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold">
                        {clients.length === 0
                          ? "Todos os clientes"
                          : clients.length === 1
                            ? "1 cliente"
                            : `${clients.length} clientes`}
                      </span>
                      {clients.length > 0 && (
                        <span className="block truncate text-xs text-muted-foreground">{clients.join(", ")}</span>
                      )}
                    </span>
                    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </Section>
              )}

              {chipKeys
                .filter((key) => key !== "client")
                .map((key) => {
                  const options = chipOptions[key] ?? []
                  if (options.length === 0) return null
                  return (
                    <Section key={key} title={chipLabel[key]}>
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
                    </Section>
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
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

/** Antes de gerar o arquivo, o que vai nele: exatamente o que está na tela. */
function ExportSheet({
  open,
  onOpenChange,
  summary,
  exportHref,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  summary: [string, string][]
  exportHref: (format: "pdf" | "xlsx") => string
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="gap-0 rounded-t-2xl p-0">
        <SheetHeader className="px-4 pt-4 pb-1">
          <SheetTitle>Exportar</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4 pb-4">
          <p className="text-sm text-muted-foreground">O arquivo sai com o que está na tela:</p>
          <dl className="flex flex-col gap-1.5 rounded-xl border bg-card px-3 py-2.5 text-[13px]">
            {summary.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex gap-2 border-t p-4">
          <Button
            variant="outline"
            className="h-10 flex-1"
            nativeButton={false}
            render={<a href={exportHref("xlsx")} download onClick={() => onOpenChange(false)} />}
          >
            Excel (.xlsx)
          </Button>
          <Button
            className="h-10 flex-1"
            nativeButton={false}
            render={<a href={exportHref("pdf")} target="_blank" rel="noopener" onClick={() => onOpenChange(false)} />}
          >
            PDF
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** Uma etiqueta de filtro ativo, com "×" para tirar sem abrir a gaveta. */
function ActiveFilter({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-secondary py-1 pr-1 pl-3 text-xs font-semibold text-secondary-foreground">
      <span className="truncate">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Tirar o filtro ${label}`}
        className="grid size-5 shrink-0 place-items-center rounded-full hover:bg-background/40"
      >
        <XIcon className="size-3" />
      </button>
    </span>
  )
}

// ---------------------------------------------------------------- tela

export function PortalMobile({
  organizationName,
  beneficiaryName,
  entries: baseEntries,
  today,
  view,
  onViewChange,
  statuses,
  onToggleStatus,
  search,
  onSearch,
  period,
  onPeriodChange,
  chips,
  chipKeys,
  chipOptions,
  clientCounts,
  onToggleChip,
  onSetChip,
  onClearFilters,
  exportHref,
  onOpen,
}: {
  organizationName: string
  beneficiaryName: string
  /** Filtradas por período, busca e filtros da gaveta (menos situação), por vencimento. */
  entries: AccountEntry[]
  today: Date
  view: MobileView
  onViewChange: (view: MobileView) => void
  statuses: AccountStatus[]
  onToggleStatus: (status: AccountStatus) => void
  search: string
  onSearch: (value: string) => void
  period: PeriodRange
  onPeriodChange: (range: PeriodRange) => void
  chips: FilterChips
  chipKeys: FilterChipKey[]
  chipOptions: Partial<Record<FilterChipKey, string[]>>
  clientCounts: Map<string, number>
  onToggleChip: (key: FilterChipKey, value: string) => void
  onSetChip: (key: FilterChipKey, values: string[]) => void
  onClearFilters: () => void
  exportHref: (format: "pdf" | "xlsx") => string
  onOpen: (id: string) => void
}) {
  const [filtersOpen, setFiltersOpen] = React.useState(false)
  const [exportOpen, setExportOpen] = React.useState(false)

  const entries = filterByStatuses(baseEntries, statuses, today)
  const openEntries = filterByView(entries, "open", today)
  const receivedEntries = filterByView(entries, "received", today).sort(
    (a, b) => (lastReceipt(b)?.getTime() ?? 0) - (lastReceipt(a)?.getTime() ?? 0),
  )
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

  // A contagem de cada situação dentro do grupo escolhido — em Em aberto, Recebido fica em zero.
  const statusCounts = React.useMemo(() => {
    const result: Record<AccountStatus, number> = { OVERDUE: 0, DUE_TODAY: 0, UPCOMING: 0, PAID: 0 }
    for (const entry of filterByView(baseEntries, view, today)) result[deriveStatus(entry, today)] += 1
    return result
  }, [baseEntries, view, today])

  const clients = chips.client ?? []
  const otherChips = chipKeys.filter((key) => key !== "client").flatMap((key) => (chips[key] ?? []).map((value) => ({ key, value })))
  const active: { label: string; remove: () => void }[] = [
    ...statuses.map((status) => ({ label: STATUS_LABEL[status], remove: () => onToggleStatus(status) })),
    ...(period.preset === "all"
      ? []
      : [{ label: periodLabel(period, today), remove: () => onPeriodChange(getPeriodRange("all", today)) }]),
    ...(clients.length > 0
      ? [{ label: clients.length === 1 ? clients[0] : `${clients.length} clientes`, remove: () => onSetChip("client", []) }]
      : []),
    ...otherChips.map(({ key, value }) => ({ label: value, remove: () => onToggleChip(key, value) })),
  ]

  const exportSummary: [string, string][] = [
    ["Mostrando", VIEW_LABEL[view]],
    ["Situação", statuses.length > 0 ? statuses.map((status) => STATUS_LABEL[status]).join(", ") : "Todas"],
    ["Vencimento", period.preset === "all" ? "Todo o período" : periodLabel(period, today)],
    ["Clientes", clients.length > 0 ? clients.join(", ") : "Todos"],
    ...chipKeys
      .filter((key) => key !== "client" && (chips[key]?.length ?? 0) > 0)
      .map((key): [string, string] => [chipLabel[key], chips[key]!.join(", ")]),
    ...(search ? [["Busca", `"${search}"`] as [string, string]] : []),
    ["Lançamentos", String(listed.length)],
  ]

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background/95 px-4 py-2.5 backdrop-blur">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-muted-foreground">{organizationName}</p>
          <p className="truncate text-base font-bold tracking-tight">{beneficiaryName}</p>
        </div>
        <Button variant="outline" size="icon" aria-label="Exportar" onClick={() => setExportOpen(true)}>
          <DownloadIcon />
        </Button>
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
              onClick={() => onViewChange(key)}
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
            {active.length > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                {active.length}
              </span>
            )}
          </Button>
        </div>

        {active.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {active.map((filter) => (
              <ActiveFilter key={filter.label} label={filter.label} onRemove={filter.remove} />
            ))}
          </div>
        )}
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
        statuses={statuses}
        statusCounts={statusCounts}
        onToggleStatus={onToggleStatus}
        period={period}
        onPeriodChange={onPeriodChange}
        today={today}
        chips={chips}
        chipKeys={chipKeys}
        chipOptions={chipOptions}
        clientCounts={clientCounts}
        onToggle={onToggleChip}
        onSetChip={onSetChip}
        onClear={onClearFilters}
        resultCount={listed.length}
      />

      <ExportSheet open={exportOpen} onOpenChange={setExportOpen} summary={exportSummary} exportHref={exportHref} />
    </div>
  )
}
