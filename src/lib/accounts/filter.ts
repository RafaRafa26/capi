import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  endOfDay,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isSameDay,
  isSameMonth,
  isSameWeek,
  isSameYear,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
  subMonths,
} from "date-fns"

import { formatDate, formatMonthYear } from "@/lib/format"

export type AccountStatus = "OVERDUE" | "DUE_TODAY" | "UPCOMING" | "PAID"

export interface AccountLike {
  dueDate: Date
  paidAt: Date | null
  amount: number
  contactName: string
  description: string
}

export type PeriodPreset =
  | "today"
  | "week"
  | "month"
  | "year"
  | "last30"
  | "last12months"
  /** Os próximos 30 dias, a contar de hoje — o que vem por aí (portal no celular). */
  | "next30"
  | "all"
  | "custom"

export interface PeriodRange {
  preset: PeriodPreset
  from: Date | null
  to: Date | null
}

export function getPeriodRange(
  preset: PeriodPreset,
  reference: Date,
  custom?: { from: Date; to: Date },
): PeriodRange {
  switch (preset) {
    case "today":
      return { preset, from: startOfDay(reference), to: endOfDay(reference) }
    case "week":
      return {
        preset,
        from: startOfWeek(reference, { weekStartsOn: 0 }),
        to: endOfWeek(reference, { weekStartsOn: 0 }),
      }
    case "month":
      return { preset, from: startOfMonth(reference), to: endOfMonth(reference) }
    case "year":
      return { preset, from: startOfYear(reference), to: endOfYear(reference) }
    case "last30":
      return { preset, from: startOfDay(subDays(reference, 29)), to: endOfDay(reference) }
    case "last12months":
      return { preset, from: startOfDay(subMonths(reference, 12)), to: endOfDay(reference) }
    case "next30":
      return { preset, from: startOfDay(reference), to: endOfDay(addDays(reference, 29)) }
    case "all":
      return { preset, from: null, to: null }
    case "custom":
      return {
        preset,
        from: custom ? startOfDay(custom.from) : null,
        to: custom ? endOfDay(custom.to) : null,
      }
  }
}

export function canShiftPeriod(preset: PeriodPreset): boolean {
  return preset !== "all" && preset !== "custom" && preset !== "next30"
}

export function shiftPeriod(range: PeriodRange, direction: 1 | -1): PeriodRange {
  if (!canShiftPeriod(range.preset) || !range.from || !range.to) return range
  switch (range.preset) {
    case "today":
      return getPeriodRange("today", addDays(range.from, direction))
    case "week":
      return getPeriodRange("week", addWeeks(range.from, direction))
    case "month":
      return getPeriodRange("month", addMonths(range.from, direction))
    case "year":
      return getPeriodRange("year", addYears(range.from, direction))
    case "last30": {
      const spanDays = differenceInCalendarDays(range.to, range.from) + 1
      return {
        preset: "last30",
        from: addDays(range.from, direction * spanDays),
        to: addDays(range.to, direction * spanDays),
      }
    }
    case "last12months":
      return {
        preset: "last12months",
        from: addMonths(range.from, direction * 12),
        to: addMonths(range.to, direction * 12),
      }
    default:
      return range
  }
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function periodLabel(range: PeriodRange, today: Date = new Date()): string {
  if (range.preset === "all" || !range.from || !range.to) return "Todo o período"
  switch (range.preset) {
    case "today":
      return isSameDay(range.from, today) ? "Hoje" : formatDate(range.from)
    case "week":
      return isSameWeek(range.from, today, { weekStartsOn: 0 })
        ? "Esta semana"
        : `${format(range.from, "dd/MM")} – ${format(range.to, "dd/MM")}`
    case "month":
      return isSameMonth(range.from, today) ? "Este mês" : capitalize(formatMonthYear(range.from))
    case "year":
      return isSameYear(range.from, today) ? "Este ano" : format(range.from, "yyyy")
    case "last30":
      return isSameDay(range.to, today) ? "Últimos 30 dias" : `${formatDate(range.from)} – ${formatDate(range.to)}`
    case "last12months":
      return isSameDay(range.to, today)
        ? "Últimos 12 meses"
        : `${formatDate(range.from)} – ${formatDate(range.to)}`
    case "next30":
      return isSameDay(range.from, today) ? "Próximos 30 dias" : `${formatDate(range.from)} – ${formatDate(range.to)}`
    case "custom":
      return `${formatDate(range.from)} – ${formatDate(range.to)}`
    default:
      return "Todo o período"
  }
}

export function deriveStatus(entry: Pick<AccountLike, "dueDate" | "paidAt">, today: Date): AccountStatus {
  if (entry.paidAt) return "PAID"
  const due = startOfDay(entry.dueDate).getTime()
  const ref = startOfDay(today).getTime()
  if (due < ref) return "OVERDUE"
  if (due === ref) return "DUE_TODAY"
  return "UPCOMING"
}

export function filterByPeriod<T extends { dueDate: Date }>(entries: T[], range: PeriodRange): T[] {
  if (!range.from || !range.to) return entries
  const from = range.from.getTime()
  const to = range.to.getTime()
  return entries.filter((entry) => {
    const time = entry.dueDate.getTime()
    return time >= from && time <= to
  })
}

/**
 * O grupo de contas do portal no celular (RN-38): as que ainda têm algo a
 * receber, as que já receberam algo (parciais inclusive) ou todas. Uma parcela
 * paga em parte está nas duas primeiras.
 */
export type EntryView = "open" | "received" | "all"

export function filterByView<T extends { dueDate: Date; paidAt: Date | null; settledAmount: number }>(
  entries: T[],
  view: EntryView | null,
  today: Date,
): T[] {
  if (view === "open") return entries.filter((entry) => deriveStatus(entry, today) !== "PAID")
  if (view === "received") return entries.filter((entry) => entry.settledAmount > 0)
  return entries
}

/** Situação com mais de um valor ao mesmo tempo ("vencidas e que vencem hoje"); vazio é todas. */
export function filterByStatuses<T extends { dueDate: Date; paidAt: Date | null }>(
  entries: T[],
  statuses: AccountStatus[],
  today: Date,
): T[] {
  if (statuses.length === 0) return entries
  return entries.filter((entry) => statuses.includes(deriveStatus(entry, today)))
}

export function filterBySearch<T extends { contactName: string; description: string; notes?: string | null }>(
  entries: T[],
  query: string,
): T[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return entries
  return entries.filter(
    (entry) =>
      entry.contactName.toLowerCase().includes(normalized) ||
      entry.description.toLowerCase().includes(normalized) ||
      // A observação de acompanhamento (RN-36) — achar "combinou pagamento".
      (entry.notes?.toLowerCase().includes(normalized) ?? false),
  )
}

export type FilterChipKey = "client" | "contact" | "category" | "paymentMethod" | "bankAccount" | "marker"

// Valor do chip Marcador para quem não tem nenhum — "quem ainda não cobrei".
export const NO_MARKER_LABEL = "Sem marcador"

export type FilterChips = Partial<Record<FilterChipKey, string[]>>

interface ChippableEntry {
  // Cliente do lançamento — só oferecido como chip em Contas a Receber.
  contactName: string
  // "contact" here means Favorecido (RN-04's repasse beneficiary) — a sale
  // can pay out to more than one, so this is a list, unlike the other
  // single-valued chip fields.
  beneficiaryNames: string[]
  categoryName: string
  paymentMethod: string
  bankAccountName: string | null
  // Marcador de acompanhamento (RN-36); ausente conta como "Sem marcador".
  marker?: { name: string } | null
}

function chipValues(entry: ChippableEntry, key: FilterChipKey): string[] {
  switch (key) {
    case "client":
      return [entry.contactName]
    case "contact":
      return entry.beneficiaryNames
    case "category":
      return [entry.categoryName]
    case "paymentMethod":
      return [entry.paymentMethod]
    case "bankAccount":
      // Sem conta (repasse ainda não conciliado) não casa com nenhum chip.
      return entry.bankAccountName ? [entry.bankAccountName] : []
    case "marker":
      return [entry.marker?.name ?? NO_MARKER_LABEL]
  }
}

export function applyChips<T extends ChippableEntry>(entries: T[], chips: FilterChips): T[] {
  const activeKeys = (Object.keys(chips) as FilterChipKey[]).filter((key) => (chips[key]?.length ?? 0) > 0)
  if (activeKeys.length === 0) return entries
  return entries.filter((entry) =>
    activeKeys.every((key) => chipValues(entry, key).some((value) => chips[key]!.includes(value))),
  )
}

export function distinctChipValues<T extends ChippableEntry>(entries: T[], key: FilterChipKey): string[] {
  const values = new Set(entries.flatMap((entry) => chipValues(entry, key)))
  return Array.from(values).sort((a, b) => a.localeCompare(b, "pt-BR"))
}

export function filterByStatus<T extends { dueDate: Date; paidAt: Date | null }>(
  entries: T[],
  status: AccountStatus | null,
  today: Date,
): T[] {
  if (!status) return entries
  return entries.filter((entry) => deriveStatus(entry, today) === status)
}

export type SortField = "dueDate" | "description" | "amount"
export type SortDirection = "asc" | "desc"

export interface SortState {
  field: SortField
  direction: SortDirection
}

export function sortEntries<T extends { dueDate: Date; description: string; amount: number }>(
  entries: T[],
  sort: SortState,
): T[] {
  const sorted = [...entries].sort((a, b) => {
    let comparison = 0
    if (sort.field === "dueDate") comparison = a.dueDate.getTime() - b.dueDate.getTime()
    else if (sort.field === "description") comparison = a.description.localeCompare(b.description, "pt-BR")
    else comparison = a.amount - b.amount
    return sort.direction === "asc" ? comparison : -comparison
  })
  return sorted
}

export interface StatusSummary {
  count: number
  total: number
}

export interface AccountsSummary {
  overdue: StatusSummary
  dueToday: StatusSummary
  upcoming: StatusSummary
  paid: StatusSummary
  total: StatusSummary
}

export interface SummarizableEntry {
  dueDate: Date
  paidAt: Date | null
  amount: number
  settledAmount: number
  interest: number
  fine: number
  discount: number
}

/**
 * O que de fato entrou/saiu num lançamento já liquidado: a parte do valor
 * original quitada mais juros e multa, menos desconto (RN-02/RN-03) — mesma
 * conta de settlements/domain.ts#netSettledAmount, sobre o agregado da Entry.
 */
export function receivedTotal(entry: Pick<SummarizableEntry, "settledAmount" | "interest" | "fine" | "discount">): number {
  return entry.settledAmount + entry.interest + entry.fine - entry.discount
}

/**
 * Recebidos/Pagos somam o valor efetivamente movimentado (com juros, multa e
 * desconto); os abertos seguem pelo valor original, que é o que se espera
 * receber/pagar.
 */
export function computeSummary<T extends SummarizableEntry>(entries: T[], today: Date): AccountsSummary {
  const summary: AccountsSummary = {
    overdue: { count: 0, total: 0 },
    dueToday: { count: 0, total: 0 },
    upcoming: { count: 0, total: 0 },
    paid: { count: 0, total: 0 },
    total: { count: entries.length, total: 0 },
  }
  for (const entry of entries) {
    const status = deriveStatus(entry, today)
    const key =
      status === "OVERDUE" ? "overdue" : status === "DUE_TODAY" ? "dueToday" : status === "UPCOMING" ? "upcoming" : "paid"
    const value = key === "paid" ? receivedTotal(entry) : entry.amount
    summary[key].count += 1
    summary[key].total += value
    summary.total.total += value
  }
  return summary
}

export function paginate<T>(entries: T[], page: number, pageSize: number): T[] {
  const start = (page - 1) * pageSize
  return entries.slice(start, start + pageSize)
}

export function totalPages(count: number, pageSize: number): number {
  return Math.max(1, Math.ceil(count / pageSize))
}

export type PageItem = number | "ellipsis"

export function buildPageItems(current: number, total: number): PageItem[] {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1)
  const items: PageItem[] = [1]
  const start = Math.max(2, current - 2)
  const end = Math.min(total - 1, current + 2)
  if (start > 2) items.push("ellipsis")
  for (let page = start; page <= end; page += 1) items.push(page)
  if (end < total - 1) items.push("ellipsis")
  items.push(total)
  return items
}

export interface ApplyAccountsFiltersParams {
  period: PeriodRange
  search: string
  chips: FilterChips
  status: AccountStatus | null
  sort: SortState
  today: Date
}

export function applyAccountsFilters<
  T extends ChippableEntry &
    SummarizableEntry & {
    description: string
    contactName: string
  },
>(
  entries: T[],
  params: ApplyAccountsFiltersParams,
): { entries: T[]; summary: AccountsSummary } {
  const byPeriod = filterByPeriod(entries, params.period)
  const bySearch = filterBySearch(byPeriod, params.search)
  const byChips = applyChips(bySearch, params.chips)
  const summary = computeSummary(byChips, params.today)
  const byStatus = filterByStatus(byChips, params.status, params.today)
  const sorted = sortEntries(byStatus, params.sort)
  return { entries: sorted, summary }
}
