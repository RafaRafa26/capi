import { describe, expect, it } from "vitest"

import type { AccountEntry } from "@/modules/accounts/types"

import { buildAccountsReport, NO_BENEFICIARY_LABEL } from "./report"

const today = new Date(2026, 9, 2) // 02/10/2026

let nextId = 0
function entry(overrides: Partial<AccountEntry>): AccountEntry {
  nextId += 1
  return {
    id: `e${nextId}`,
    kind: "rec",
    contactId: "c1",
    contactName: "Cliente",
    description: "Parcela",
    categoryId: "cat1",
    categoryName: "Receita - Vendas",
    paymentMethod: "Pix",
    paymentMethodCode: "PIX",
    bankAccountId: null,
    bankAccountName: null,
    dueDate: new Date(2026, 8, 20),
    paidAt: null,
    amount: 10_000,
    settledAmount: 0,
    interest: 0,
    fine: 0,
    discount: 0,
    settlements: [],
    allocations: [],
    beneficiaryIds: [],
    beneficiaryNames: [],
    entryStatus: "FORECAST",
    marker: null,
    notes: null,
    notesUpdatedAt: null,
    isPayout: false,
    ...overrides,
  }
}

function build(entries: AccountEntry[], query = "period=all", kind: "rec" | "pay" = "rec") {
  return buildAccountsReport({
    entries,
    kind,
    params: new URLSearchParams(query),
    organizationName: "Capi Demo",
    today,
  })
}

describe("buildAccountsReport", () => {
  it("groups receivables by favorecido, alphabetically, with 'Sem favorecido' last", () => {
    const report = build([
      entry({ beneficiaryNames: ["Zeca"] }),
      entry({ beneficiaryNames: [] }),
      entry({ beneficiaryNames: ["Ana"] }),
    ])
    expect(report.groups.map((group) => group.name)).toEqual(["Ana", "Zeca", NO_BENEFICIARY_LABEL])
  })

  it("groups payables by the contact, who is the one being paid", () => {
    const report = build(
      [entry({ kind: "pay", contactName: "Fornecedor B" }), entry({ kind: "pay", contactName: "Fornecedor A" })],
      "period=all",
      "pay",
    )
    expect(report.groups.map((group) => group.name)).toEqual(["Fornecedor A", "Fornecedor B"])
    expect(report.groupLabel).toBe("Fornecedor")
  })

  it("lists a split entry under each favorecido but counts it once in the total", () => {
    const report = build([entry({ beneficiaryNames: ["Ana", "Bia"], amount: 10_000 })])
    expect(report.groups).toHaveLength(2)
    expect(report.groups[0].openTotal).toBe(10_000)
    expect(report.groups[0].entries[0].sharedWith).toEqual(["Bia"])
    expect(report.totals.open).toBe(10_000)
    expect(report.totals.count).toBe(1)
  })

  it("lists each entry once, in the screen's order, for the PDF", () => {
    const report = build([
      entry({ description: "B", dueDate: new Date(2026, 8, 25), beneficiaryNames: ["Ana", "Bia"] }),
      entry({ description: "A", dueDate: new Date(2026, 8, 10) }),
    ])
    expect(report.entries.map((item) => item.entry.description)).toEqual(["A", "B"])
    expect(report.status).toBeNull()
  })

  it("totals the open amount of the listed entries, not their face value", () => {
    const report = build([
      entry({ amount: 20_000, settledAmount: 7_500 }),
      entry({ amount: 5_000, settledAmount: 5_000, paidAt: new Date(2026, 8, 25) }),
    ])
    expect(report.totals.amount).toBe(25_000)
    expect(report.totals.settled).toBe(12_500)
    expect(report.totals.open).toBe(12_500)
  })

  it("respects the status card filter, unlike the screen's period summary", () => {
    const report = build([
      entry({ dueDate: new Date(2026, 8, 1) }), // vencido
      entry({ dueDate: new Date(2026, 10, 1), amount: 99_000 }), // a vencer
    ], "period=all&card=OVERDUE")
    expect(report.totals.count).toBe(1)
    expect(report.totals.open).toBe(10_000)
    expect(report.filtersLabel).toBe("Situação: Vencido")
  })

  it("only opens sections for the filtered favorecidos", () => {
    const report = build([entry({ beneficiaryNames: ["Ana", "Bia"] })], "period=all&f_contact=Ana")
    expect(report.groups.map((group) => group.name)).toEqual(["Ana"])
    expect(report.filtersLabel).toBe("Favorecido: Ana")
  })

  it("labels the period with explicit dates", () => {
    expect(build([], "period=all").periodLabel).toBe("Todo o período")
    expect(build([], "period=month").periodLabel).toBe("01/10/2026 – 31/10/2026")
  })

  it("sums the PDF panel: overdue and upcoming by what is still open, settled with interest", () => {
    const report = build([
      // Vencida, paga em parte: falta 4.000 e entrou 6.000.
      entry({ dueDate: new Date(2026, 8, 20), amount: 10_000, settledAmount: 6_000, entryStatus: "PARTIAL" }),
      // Vence hoje e depois.
      entry({ dueDate: today, amount: 2_000 }),
      entry({ dueDate: new Date(2026, 10, 1), amount: 3_000 }),
      // Paga com juros.
      entry({ amount: 5_000, settledAmount: 5_000, interest: 100, paidAt: new Date(2026, 8, 21), entryStatus: "SETTLED" }),
    ])
    expect(report.summary).toEqual({ overdue: 4_000, upcoming: 5_000, settled: 11_100, open: 9_000 })
  })

  it("carries the subject and leaves its own filter out of the filters line", () => {
    const report = buildAccountsReport({
      entries: [entry({ beneficiaryNames: ["Ana"] })],
      kind: "rec",
      params: new URLSearchParams("period=all&f_contact=Ana&f_marker=Cobrado"),
      organizationName: "Capi Demo",
      organizationDocument: "12345678000190",
      subject: { label: "Favorecido", value: "Ana" },
      hiddenFilters: ["contact"],
      today,
    })
    expect(report.subject).toEqual({ label: "Favorecido", value: "Ana" })
    expect(report.organizationDocument).toBe("12345678000190")
    expect(report.filtersLabel).toBe("Marcador: Cobrado")
  })

  it("exports what the portal shows: the chosen group and situations, named in the filters line", () => {
    const report = build(
      [
        entry({ dueDate: new Date(2026, 8, 20) }),
        entry({ dueDate: new Date(2026, 10, 1) }),
        entry({ settledAmount: 10_000, paidAt: new Date(2026, 8, 21), entryStatus: "SETTLED" }),
      ],
      "period=all&view=open&sit=OVERDUE",
    )
    expect(report.entries).toHaveLength(1)
    expect(report.view).toBe("open")
    expect(report.statuses).toEqual(["OVERDUE"])
    expect(report.filtersLabel).toBe("Em aberto · Situação: Vencido")
  })
})
