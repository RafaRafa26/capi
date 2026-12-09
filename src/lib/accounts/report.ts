// O relatório de contas (RN-36) montado uma vez e desenhado duas — no PDF
// (components/accounts/accounts-report-pdf.tsx) e no XLSX (report-xlsx.ts).
// Lê os mesmos query params da tela (params.ts), então o arquivo exportado
// bate com o que estava filtrado na hora do clique.
import {
  applyAccountsFilters,
  deriveStatus,
  filterByStatuses,
  filterByView,
  type EntryView,
  receivedTotal,
  type FilterChipKey,
  type AccountStatus,
  type SortDirection,
  type SortField,
} from "@/lib/accounts/filter"
import { chipLabel, kindConfig, statusLabel } from "@/lib/accounts/labels"
import {
  chipOrder,
  parseChipsFromParams,
  parsePeriodFromParams,
  parseStatusesFromParams,
  parseViewFromParams,
} from "@/lib/accounts/params"
import { formatDate } from "@/lib/format"
import type { AccountEntry, LedgerKind } from "@/modules/accounts/types"

export const NO_BENEFICIARY_LABEL = "Sem favorecido"

const VIEW_LABEL: Record<EntryView, string> = { open: "Em aberto", received: "Recebidas", all: "Todas" }

export interface ReportEntry {
  entry: AccountEntry
  status: AccountStatus
  statusLabel: string
  // amount − settledAmount, nunca negativo — o "A receber"/"A pagar".
  openAmount: number
  // Os outros favorecidos de um lançamento que aparece em mais de uma seção.
  sharedWith: string[]
}

export interface ReportGroup {
  name: string
  entries: ReportEntry[]
  openTotal: number
}

/** Os números do painel do PDF (RN-36), sobre as contas filtradas. */
export interface ReportSummary {
  /** O que falta das vencidas. */
  overdue: number
  /** O que falta das que vencem hoje ou depois. */
  upcoming: number
  /** O que de fato entrou/saiu — com juros e multa, menos desconto — inclusive parciais. */
  settled: number
  /** overdue + upcoming: tudo que ainda falta. */
  open: number
}

export interface AccountsReport {
  kind: LedgerKind
  organizationName: string
  organizationDocument: string | null
  /** De quem é o relatório, quando é de alguém: o favorecido, no portal. */
  subject: { label: string; value: string } | null
  title: string
  periodLabel: string
  // "Marcador: Combinou Pagamento · Busca: "lucia"" — vazio sem filtro.
  filtersLabel: string
  groupLabel: string
  generatedAt: Date
  // O card de situação da tela — null em "Total do período".
  status: AccountStatus | null
  /** O grupo escolhido no portal no celular (Em aberto / Recebidas / Todas); null fora dele. */
  view: EntryView | null
  /** As situações marcadas no filtro de situação do portal; vazio é todas. */
  statuses: AccountStatus[]
  // A lista do PDF: cada lançamento uma vez, na ordem da tela.
  entries: ReportEntry[]
  // As seções por favorecido/fornecedor, usadas pelo XLSX.
  groups: ReportGroup[]
  // Cada lançamento conta uma vez, mesmo aparecendo em várias seções.
  totals: { count: number; amount: number; settled: number; open: number }
  summary: ReportSummary
}

export function openAmount(entry: Pick<AccountEntry, "amount" | "settledAmount">): number {
  return Math.max(0, entry.amount - entry.settledAmount)
}

// No receber, o favorecido é quem recebe o repasse da venda; no pagar, quem
// recebe o pagamento já é o próprio contato do lançamento.
function groupNames(entry: AccountEntry, kind: LedgerKind): string[] {
  if (kind === "pay") return [entry.contactName]
  return entry.beneficiaryNames.length > 0 ? entry.beneficiaryNames : [NO_BENEFICIARY_LABEL]
}

export function buildAccountsReport({
  entries,
  kind,
  params,
  organizationName,
  organizationDocument = null,
  subject = null,
  hiddenFilters = [],
  today,
}: {
  entries: AccountEntry[]
  kind: LedgerKind
  params: URLSearchParams
  organizationName: string
  organizationDocument?: string | null
  subject?: { label: string; value: string } | null
  /** Filtros aplicados que não vão para a linha "Filtros" — o Favorecido fixo do portal, que já é o assunto. */
  hiddenFilters?: FilterChipKey[]
  today: Date
}): AccountsReport {
  const period = parsePeriodFromParams(params, today)
  const search = params.get("q") ?? ""
  const chips = parseChipsFromParams(params)
  const status = (params.get("card") as AccountStatus | null) || null
  const view = parseViewFromParams(params)
  const statuses = parseStatusesFromParams(params)

  const { entries: filtered } = applyAccountsFilters(
    // O arquivo sai com o que a tela mostra: o grupo e as situações escolhidos no portal.
    filterByStatuses(filterByView(entries.filter((entry) => entry.kind === kind), view, today), statuses, today),
    {
      period,
      search,
      chips,
      status,
      sort: {
        field: (params.get("sort") as SortField | null) || "dueDate",
        direction: (params.get("dir") as SortDirection | null) || "asc",
      },
      today,
    },
  )

  // Com o chip Favorecido ativo, um lançamento dividido não deve abrir seção
  // para o favorecido que ficou de fora do filtro.
  const beneficiaryFilter = kind === "rec" && chips.contact?.length ? new Set(chips.contact) : null

  const byName = new Map<string, ReportEntry[]>()
  for (const entry of filtered) {
    const names = groupNames(entry, kind)
    const entryStatus = deriveStatus(entry, today)
    for (const name of names) {
      if (beneficiaryFilter && !beneficiaryFilter.has(name)) continue
      const list = byName.get(name) ?? []
      list.push({
        entry,
        status: entryStatus,
        statusLabel: statusLabel(entryStatus, kind),
        openAmount: openAmount(entry),
        sharedWith: names.filter((other) => other !== name),
      })
      byName.set(name, list)
    }
  }

  const groups = Array.from(byName, ([name, groupEntries]) => ({
    name,
    entries: groupEntries,
    openTotal: groupEntries.reduce((sum, item) => sum + item.openAmount, 0),
  })).sort((a, b) => {
    if (a.name === NO_BENEFICIARY_LABEL) return 1
    if (b.name === NO_BENEFICIARY_LABEL) return -1
    return a.name.localeCompare(b.name, "pt-BR")
  })

  const filters: string[] = []
  if (view && view !== "all") filters.push(VIEW_LABEL[view])
  if (status) filters.push(`Situação: ${statusLabel(status, kind)}`)
  if (statuses.length > 0) filters.push(`Situação: ${statuses.map((item) => statusLabel(item, kind)).join(", ")}`)
  for (const key of chipOrder) {
    const values = chips[key]
    if (values?.length && !hiddenFilters.includes(key)) filters.push(`${chipLabel[key]}: ${values.join(", ")}`)
  }
  if (search) filters.push(`Busca: "${search}"`)

  const summary: ReportSummary = { overdue: 0, upcoming: 0, settled: 0, open: 0 }
  for (const entry of filtered) {
    const entryStatus = deriveStatus(entry, today)
    if (entry.settledAmount > 0) summary.settled += receivedTotal(entry)
    if (entryStatus === "PAID") continue
    if (entryStatus === "OVERDUE") summary.overdue += openAmount(entry)
    else summary.upcoming += openAmount(entry)
  }
  summary.open = summary.overdue + summary.upcoming

  return {
    kind,
    organizationName,
    organizationDocument,
    subject,
    view,
    statuses,
    title: kind === "pay" ? "Contas a pagar" : "Contas a receber",
    // Datas explícitas, não "Este mês": o arquivo é lido dias depois.
    periodLabel:
      period.from && period.to ? `${formatDate(period.from)} – ${formatDate(period.to)}` : "Todo o período",
    filtersLabel: filters.join(" · "),
    groupLabel: kind === "pay" ? kindConfig.pay.contactLabel : "Favorecido",
    generatedAt: today,
    status,
    entries: filtered.map((entry) => {
      const entryStatus = deriveStatus(entry, today)
      return {
        entry,
        status: entryStatus,
        statusLabel: statusLabel(entryStatus, kind),
        openAmount: openAmount(entry),
        sharedWith: [],
      }
    }),
    groups,
    totals: {
      count: filtered.length,
      amount: filtered.reduce((sum, entry) => sum + entry.amount, 0),
      settled: filtered.reduce((sum, entry) => sum + Math.min(entry.settledAmount, entry.amount), 0),
      open: filtered.reduce((sum, entry) => sum + openAmount(entry), 0),
    },
    summary,
  }
}

export function reportFileName(report: AccountsReport, extension: "pdf" | "xlsx"): string {
  const slug = report.kind === "pay" ? "contas-a-pagar" : "contas-a-receber"
  const date = report.generatedAt.toLocaleDateString("sv-SE") // AAAA-MM-DD
  return `${slug}-${date}.${extension}`
}
