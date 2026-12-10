import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { prismaAdmin } from "@/db/client"
import { createTestOrganization, removeTestOrganizations, type TestOrg } from "@/db/__tests__/environment"
import { getBeneficiaryStatement } from "@/modules/payouts/service"
import { listBankTransactions } from "@/modules/statements/service"
import { BusinessError, NotFound } from "@/shared/errors"
import {
  createAndSettlePayable,
  createAndSettleTransfer,
  deleteTransfer,
  getTransfer,
  createSettlement,
  createSettlementBatch,
  getMatchInfoForTransactions,
  getSettlementReceipt,
  issueSettlementReceipt,
  listCandidateEntries,
  manualSettleEntry,
  suggestMatchesForTransaction,
  undoBankTransactionReconciliation,
  undoSettlement,
} from "./service"

let org: TestOrg
let expenseCategoryId: string
let supplierId: string
let beneficiaryId: string

beforeAll(async () => {
  org = await createTestOrganization("Settlements")
  const suffix = Date.now()

  const [expenseCategory, supplier, beneficiary] = await Promise.all([
    prismaAdmin.category.create({ data: { organizationId: org.id, name: `Despesa ${suffix}`, type: "EXPENSE" } }),
    prismaAdmin.contact.create({
      data: {
        organizationId: org.id,
        name: "Fornecedor de teste",
        document: `supplier-${suffix}`,
        personType: "COMPANY",
        contactTypes: ["SUPPLIER"],
      },
    }),
    prismaAdmin.contact.create({
      data: {
        organizationId: org.id,
        name: "Favorecido de teste",
        document: `beneficiary-${suffix}`,
        personType: "INDIVIDUAL",
        contactTypes: ["BENEFICIARY"],
      },
    }),
  ])
  expenseCategoryId = expenseCategory.id
  supplierId = supplier.id
  beneficiaryId = beneficiary.id
})

afterAll(async () => {
  await removeTestOrganizations([org.id])
})

async function createReceivableEntry(amount: number, opts?: { allocationAmount?: number; beneficiaryId?: string }) {
  const sale = await prismaAdmin.sale.create({
    data: {
      organizationId: org.id,
      contactId: org.contactId,
      categoryId: org.categoryId,
      bankAccountId: org.bankAccountId,
      description: "Venda de teste",
      totalAmount: amount,
      paymentMethod: "PIX",
      billingType: "INSTALLMENTS",
      installmentsCount: 1,
      billingFrequency: "MONTHLY",
      firstDueDate: new Date(2026, 7, 10),
      entries: {
        create: [
          {
            organizationId: org.id,
            contactId: org.contactId,
            categoryId: org.categoryId,
            bankAccountId: org.bankAccountId,
            installmentNumber: 1,
            type: "RECEIVABLE",
            description: "Parcela de teste",
            dueDate: new Date(2026, 7, 10),
            amount,
            paymentMethod: "PIX",
          },
        ],
      },
      ...(opts?.allocationAmount
        ? {
            allocations: {
              create: [
                {
                  organizationId: org.id,
                  beneficiaryId: opts.beneficiaryId ?? beneficiaryId,
                  mode: "FIXED_AMOUNT" as const,
                  amount: opts.allocationAmount,
                  order: 0,
                },
              ],
            },
          }
        : {}),
    },
    include: { entries: true },
  })
  return { sale, entry: sale.entries[0] }
}

async function createBankTransaction(amount: number, date = new Date(2026, 7, 10), bankAccountId = org.bankAccountId) {
  const bankImport = await prismaAdmin.import.create({
    data: { organizationId: org.id, bankAccountId, fileName: "test.ofx" },
  })
  return prismaAdmin.bankTransaction.create({
    data: {
      organizationId: org.id,
      bankAccountId,
      importId: bankImport.id,
      bankReference: `ref-${Date.now()}-${Math.random()}`,
      date,
      amount,
      description: "Transação de teste",
    },
  })
}

describe("listCandidateEntries", () => {
  it("lists every open entry of the side with what the search table shows, leaving settled ones out", async () => {
    const { entry: open } = await createReceivableEntry(12_345)
    const { entry: settled } = await createReceivableEntry(5_000)
    await manualSettleEntry(org.id, { entryId: settled.id, settledAt: new Date(2026, 7, 12), settledAmount: 5_000 })

    const receivables = await listCandidateEntries(org.id, { type: "RECEIVABLE", bankAccountId: org.bankAccountId })
    const payables = await listCandidateEntries(org.id, { type: "PAYABLE", bankAccountId: org.bankAccountId })

    const candidate = receivables.find((e) => e.id === open.id)
    expect(candidate).toMatchObject({ amount: 12_345, installment: "1/1", contactId: org.contactId, categoryId: org.categoryId })
    expect(candidate?.categoryName).toBeTruthy()
    expect(receivables.map((e) => e.id)).not.toContain(settled.id)
    expect(payables.map((e) => e.id)).not.toContain(open.id)
  })
})

describe("createSettlement", () => {
  it("settles an entry in full and marks the bank transaction RECONCILED", async () => {
    const { entry } = await createReceivableEntry(10_000)
    const transaction = await createBankTransaction(10_000)

    await createSettlement(org.id, {
      entryId: entry.id,
      bankTransactionId: transaction.id,
      settledAmount: 10_000,
      settledAt: new Date(2026, 7, 10),
    })

    const updatedEntry = await prismaAdmin.entry.findUniqueOrThrow({ where: { id: entry.id } })
    expect(updatedEntry.status).toBe("SETTLED")
    expect(updatedEntry.settledAmount).toBe(10_000)

    const updatedTransaction = await prismaAdmin.bankTransaction.findUniqueOrThrow({ where: { id: transaction.id } })
    expect(updatedTransaction.status).toBe("RECONCILED")
  })

  it("dates the settlement on the bank transaction's day, not the day it was reconciled", async () => {
    const { entry } = await createReceivableEntry(10_000)
    const transaction = await createBankTransaction(10_000, new Date(Date.UTC(2026, 7, 3)))

    await createSettlement(org.id, {
      entryId: entry.id,
      bankTransactionId: transaction.id,
      settledAmount: 10_000,
      settledAt: new Date(Date.UTC(2026, 7, 20)),
    })

    const settlement = await prismaAdmin.settlement.findFirstOrThrow({ where: { entryId: entry.id } })
    expect(settlement.settledAt.toISOString().slice(0, 10)).toBe("2026-08-03")
  })

  it("leaves the entry PARTIAL when the settled amount is less than the total", async () => {
    const { entry } = await createReceivableEntry(10_000)
    const transaction = await createBankTransaction(4_000)

    await createSettlement(org.id, {
      entryId: entry.id,
      bankTransactionId: transaction.id,
      settledAmount: 4_000,
      settledAt: new Date(2026, 7, 10),
    })

    const updatedEntry = await prismaAdmin.entry.findUniqueOrThrow({ where: { id: entry.id } })
    expect(updatedEntry.status).toBe("PARTIAL")
    expect(updatedEntry.settledAmount).toBe(4_000)
  })

  it("rejects a second transaction of the same amount settling an already settled entry", async () => {
    const { entry } = await createReceivableEntry(87_000)
    const first = await createBankTransaction(87_000)
    const second = await createBankTransaction(87_000)

    await createSettlement(org.id, { entryId: entry.id, bankTransactionId: first.id, settledAmount: 87_000, settledAt: new Date() })
    await expect(
      createSettlement(org.id, { entryId: entry.id, bankTransactionId: second.id, settledAmount: 87_000, settledAt: new Date() }),
    ).rejects.toThrow(BusinessError)

    const updatedEntry = await prismaAdmin.entry.findUniqueOrThrow({ where: { id: entry.id } })
    expect(updatedEntry.settledAmount).toBe(87_000)
    const untouched = await prismaAdmin.bankTransaction.findUniqueOrThrow({ where: { id: second.id } })
    expect(untouched.status).toBe("PENDING")
  })

  it("rejects settling more than what's left open on a partially settled entry", async () => {
    const { entry } = await createReceivableEntry(10_000)
    const first = await createBankTransaction(6_000)
    const second = await createBankTransaction(6_000)

    await createSettlement(org.id, { entryId: entry.id, bankTransactionId: first.id, settledAmount: 6_000, settledAt: new Date() })
    await expect(
      createSettlement(org.id, { entryId: entry.id, bankTransactionId: second.id, settledAmount: 6_000, settledAt: new Date() }),
    ).rejects.toThrow(BusinessError)
  })

  it("never lets two concurrent reconciliations settle the same entry twice", async () => {
    const { entry } = await createReceivableEntry(50_000)
    const [first, second] = await Promise.all([createBankTransaction(50_000), createBankTransaction(50_000)])

    const results = await Promise.allSettled(
      [first, second].map((transaction) =>
        createSettlement(org.id, { entryId: entry.id, bankTransactionId: transaction.id, settledAmount: 50_000, settledAt: new Date() }),
      ),
    )

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1)
    const settlements = await prismaAdmin.settlement.count({ where: { entryId: entry.id } })
    expect(settlements).toBe(1)
  })

  it("rejects an unknown entry", async () => {
    const transaction = await createBankTransaction(1_000)
    await expect(
      createSettlement(org.id, {
        entryId: "00000000-0000-0000-0000-000000000000",
        bankTransactionId: transaction.id,
        settledAmount: 1_000,
        settledAt: new Date(),
      }),
    ).rejects.toThrow(NotFound)
  })
})

describe("createSettlementBatch", () => {
  it("settles multiple entries from a single bank transaction (RN-07)", async () => {
    const { entry: entryA } = await createReceivableEntry(6_000)
    const { entry: entryB } = await createReceivableEntry(4_000)
    const transaction = await createBankTransaction(10_000)

    await createSettlementBatch(org.id, {
      bankTransactionId: transaction.id,
      items: [
        { entryId: entryA.id, settledAmount: 6_000, settledAt: new Date(2026, 7, 10) },
        { entryId: entryB.id, settledAmount: 4_000, settledAt: new Date(2026, 7, 10) },
      ],
    })

    const [updatedA, updatedB] = await Promise.all([
      prismaAdmin.entry.findUniqueOrThrow({ where: { id: entryA.id } }),
      prismaAdmin.entry.findUniqueOrThrow({ where: { id: entryB.id } }),
    ])
    expect(updatedA.status).toBe("SETTLED")
    expect(updatedB.status).toBe("SETTLED")
  })

  it("closes a transaction paid with interest and fine against the entry's original amount (RN-03)", async () => {
    const ownBeneficiary = await prismaAdmin.contact.create({
      data: {
        organizationId: org.id,
        name: "Favorecido com juros",
        document: `beneficiary-interest-${Date.now()}`,
        personType: "INDIVIDUAL",
        contactTypes: ["BENEFICIARY"],
      },
    })
    const { entry } = await createReceivableEntry(10_000, { allocationAmount: 10_000, beneficiaryId: ownBeneficiary.id })
    const transaction = await createBankTransaction(10_700)

    await createSettlementBatch(org.id, {
      bankTransactionId: transaction.id,
      items: [{ entryId: entry.id, settledAmount: 10_000, interest: 500, fine: 200, settledAt: new Date(2026, 7, 10) }],
    })

    const updated = await prismaAdmin.entry.findUniqueOrThrow({ where: { id: entry.id } })
    expect(updated).toMatchObject({ status: "SETTLED", settledAmount: 10_000, interest: 500, fine: 200, discount: 0 })
    // Juros e multa compõem o crédito do favorecido (RN-02).
    const statement = await getBeneficiaryStatement(org.id, ownBeneficiary.id)
    expect(statement.available).toBe(10_700)
  })

  it("settles an entry in full when paid with a discount", async () => {
    const { entry } = await createReceivableEntry(10_000)
    const transaction = await createBankTransaction(9_500)

    await createSettlementBatch(org.id, {
      bankTransactionId: transaction.id,
      items: [{ entryId: entry.id, settledAmount: 10_000, discount: 500, settledAt: new Date(2026, 7, 10) }],
    })

    const updated = await prismaAdmin.entry.findUniqueOrThrow({ where: { id: entry.id } })
    expect(updated).toMatchObject({ status: "SETTLED", settledAmount: 10_000, discount: 500 })
    const receipt = await getSettlementReceipt(
      org.id,
      (await prismaAdmin.settlement.findFirstOrThrow({ where: { entryId: entry.id } })).id,
    )
    expect(receipt).toMatchObject({ settledAmount: 10_000, discount: 500 })
  })

  it("rejects settling more than the bank transaction, adjustments included", async () => {
    const { entry } = await createReceivableEntry(10_000)
    const transaction = await createBankTransaction(10_000)

    await expect(
      createSettlementBatch(org.id, {
        bankTransactionId: transaction.id,
        items: [{ entryId: entry.id, settledAmount: 10_000, interest: 1, settledAt: new Date(2026, 7, 10) }],
      }),
    ).rejects.toBeInstanceOf(BusinessError)
    expect((await prismaAdmin.entry.findUniqueOrThrow({ where: { id: entry.id } })).status).toBe("FORECAST")
  })
})

describe("undoSettlement", () => {
  it("reverts the entry and bank transaction to their pre-settlement state", async () => {
    const { entry } = await createReceivableEntry(10_000)
    const transaction = await createBankTransaction(10_000)

    await createSettlement(org.id, {
      entryId: entry.id,
      bankTransactionId: transaction.id,
      settledAmount: 10_000,
      settledAt: new Date(2026, 7, 10),
    })

    const settlement = await prismaAdmin.settlement.findFirstOrThrow({ where: { entryId: entry.id } })
    await undoSettlement(org.id, settlement.id)

    const updatedEntry = await prismaAdmin.entry.findUniqueOrThrow({ where: { id: entry.id } })
    expect(updatedEntry.status).toBe("FORECAST")
    expect(updatedEntry.settledAmount).toBeNull()

    const updatedTransaction = await prismaAdmin.bankTransaction.findUniqueOrThrow({ where: { id: transaction.id } })
    expect(updatedTransaction.status).toBe("PENDING")
  })
})

describe("undoBankTransactionReconciliation", () => {
  async function isListedForReconciliation(transactionId: string) {
    return (await listBankTransactions(org.id, org.bankAccountId)).some((t) => t.id === transactionId)
  }

  it("unlinks every entry a batch settled and puts the transaction back up for reconciliation", async () => {
    const { entry: entryA } = await createReceivableEntry(7_000)
    const { entry: entryB } = await createReceivableEntry(3_000)
    const transaction = await createBankTransaction(10_000)

    await createSettlementBatch(org.id, {
      bankTransactionId: transaction.id,
      items: [
        { entryId: entryA.id, settledAmount: 7_000, settledAt: new Date(2026, 7, 10) },
        { entryId: entryB.id, settledAmount: 3_000, settledAt: new Date(2026, 7, 10) },
      ],
    })
    expect(await isListedForReconciliation(transaction.id)).toBe(false)

    await undoBankTransactionReconciliation(org.id, transaction.id)

    const entries = await prismaAdmin.entry.findMany({ where: { id: { in: [entryA.id, entryB.id] } } })
    expect(entries.map((entry) => [entry.status, entry.settledAmount])).toEqual([
      ["FORECAST", null],
      ["FORECAST", null],
    ])
    expect(await prismaAdmin.settlement.count({ where: { bankTransactionId: transaction.id } })).toBe(0)
    const updatedTransaction = await prismaAdmin.bankTransaction.findUniqueOrThrow({ where: { id: transaction.id } })
    expect(updatedTransaction.status).toBe("PENDING")
    expect(await isListedForReconciliation(transaction.id)).toBe(true)
  })

  it("keeps the entry's other settlements, leaving it partially settled", async () => {
    const { entry } = await createReceivableEntry(10_000)
    await manualSettleEntry(org.id, { entryId: entry.id, settledAmount: 4_000, settledAt: new Date(2026, 7, 5), note: "Dinheiro" })
    const transaction = await createBankTransaction(6_000)
    await createSettlement(org.id, {
      entryId: entry.id,
      bankTransactionId: transaction.id,
      settledAmount: 6_000,
      settledAt: new Date(2026, 7, 10),
    })

    await undoBankTransactionReconciliation(org.id, transaction.id)

    const updated = await prismaAdmin.entry.findUniqueOrThrow({ where: { id: entry.id } })
    expect(updated.status).toBe("PARTIAL")
    expect(updated.settledAmount).toBe(4_000)
  })
})

describe("manualSettleEntry", () => {
  it("settles the remaining amount without touching a bank transaction or crediting a favorecido", async () => {
    const { entry } = await createReceivableEntry(10_000, { allocationAmount: 5_000 })

    await manualSettleEntry(org.id, {
      entryId: entry.id,
      settledAt: new Date(2026, 7, 12),
      note: "Pago em espécie",
    })

    const updatedEntry = await prismaAdmin.entry.findUniqueOrThrow({ where: { id: entry.id } })
    expect(updatedEntry.status).toBe("SETTLED")

    const statement = await getBeneficiaryStatement(org.id, beneficiaryId)
    expect(statement.available).toBe(0)
  })

  it("rejects an entry that's already fully settled", async () => {
    const { entry } = await createReceivableEntry(5_000)
    await manualSettleEntry(org.id, { entryId: entry.id, settledAt: new Date(2026, 7, 12) })

    await expect(manualSettleEntry(org.id, { entryId: entry.id, settledAt: new Date(2026, 7, 13) })).rejects.toThrow(
      BusinessError,
    )
  })

  it("accepts a partial settledAmount (RN-06), leaving the entry PARTIAL", async () => {
    const { entry } = await createReceivableEntry(10_000)

    await manualSettleEntry(org.id, { entryId: entry.id, settledAt: new Date(2026, 7, 12), settledAmount: 4_000 })

    const updatedEntry = await prismaAdmin.entry.findUniqueOrThrow({ where: { id: entry.id } })
    expect(updatedEntry.status).toBe("PARTIAL")
    expect(updatedEntry.settledAmount).toBe(4_000)
  })

  it("rejects a settledAmount greater than what's left", async () => {
    const { entry } = await createReceivableEntry(10_000)

    await expect(
      manualSettleEntry(org.id, { entryId: entry.id, settledAt: new Date(2026, 7, 12), settledAmount: 10_001 }),
    ).rejects.toBeInstanceOf(BusinessError)
  })
})

describe("createAndSettlePayable", () => {
  it("creates a standalone PAYABLE entry already settled by the transaction", async () => {
    const transaction = await createBankTransaction(-3_000)

    await createAndSettlePayable(org.id, {
      contactId: supplierId,
      categoryId: expenseCategoryId,
      bankAccountId: org.bankAccountId,
      description: "Taxa bancária de teste",
      bankTransactionId: transaction.id,
      settledAmount: 3_000,
      settledAt: new Date(2026, 7, 10),
    })

    const entry = await prismaAdmin.entry.findFirstOrThrow({
      where: { organizationId: org.id, contactId: supplierId, description: "Taxa bancária de teste" },
    })
    expect(entry.type).toBe("PAYABLE")
    expect(entry.status).toBe("SETTLED")
    expect(entry.saleId).toBeNull()

    const updatedTransaction = await prismaAdmin.bankTransaction.findUniqueOrThrow({ where: { id: transaction.id } })
    expect(updatedTransaction.status).toBe("RECONCILED")
  })
})

describe("createAndSettleTransfer", () => {
  let savingsAccountId: string

  beforeAll(async () => {
    const savings = await prismaAdmin.bankAccount.create({
      data: {
        organizationId: org.id,
        name: "Poupança",
        bank: "Test Bank",
        branchNumber: "",
        accountNumber: `savings-${Date.now()}`,
        holderType: "COMPANY",
        controlStartDate: new Date(),
      },
    })
    savingsAccountId = savings.id
  })

  it("creates both legs, settles this account's one and suggests the other on the counterpart account", async () => {
    const outgoing = await createBankTransaction(-25_000, new Date(2026, 7, 12))

    await createAndSettleTransfer(org.id, { bankTransactionId: outgoing.id, counterpartBankAccountId: savingsAccountId })

    const settlement = await prismaAdmin.settlement.findFirstOrThrow({
      where: { bankTransactionId: outgoing.id },
      include: { entry: { include: { transferPair: true } } },
    })
    expect(settlement.settledAmount).toBe(25_000)
    expect(settlement.entry).toMatchObject({
      type: "TRANSFER",
      transferDirection: "OUT",
      bankAccountId: org.bankAccountId,
      status: "SETTLED",
      contactId: null,
      categoryId: null,
      description: "Transferência de Test Bank Account para Poupança",
    })
    expect(settlement.entry.transferPair).toMatchObject({
      type: "TRANSFER",
      transferDirection: "IN",
      bankAccountId: savingsAccountId,
      status: "FORECAST",
      amount: 25_000,
    })
    expect((await prismaAdmin.bankTransaction.findUniqueOrThrow({ where: { id: outgoing.id } })).status).toBe("RECONCILED")

    // A entrada na poupança sugere a outra perna — e só ela, não a OUT.
    const incoming = await createBankTransaction(25_000, new Date(2026, 7, 12), savingsAccountId)
    const [info] = await getMatchInfoForTransactions(org.id, [incoming.id])
    expect(info.suggestions.map((s) => s.id)).toEqual([settlement.entry.transferPair!.id])
    expect(info.suggestions[0].contactName).toBe("Transferência")

    await createSettlement(org.id, {
      entryId: settlement.entry.transferPair!.id,
      bankTransactionId: incoming.id,
      settledAmount: 25_000,
      settledAt: incoming.date,
    })
    const [matched] = await getMatchInfoForTransactions(org.id, [incoming.id])
    expect(matched.matches[0]).toMatchObject({ entryType: "TRANSFER", categoryName: "Transferência" })
  })

  it("from an entrada, the chosen account is the origin", async () => {
    const incoming = await createBankTransaction(7_000)

    await createAndSettleTransfer(org.id, { bankTransactionId: incoming.id, counterpartBankAccountId: savingsAccountId })

    const settlement = await prismaAdmin.settlement.findFirstOrThrow({ where: { bankTransactionId: incoming.id }, include: { entry: true } })
    expect(settlement.entry).toMatchObject({
      transferDirection: "IN",
      bankAccountId: org.bankAccountId,
      description: "Transferência de Poupança para Test Bank Account",
    })
  })

  it("rejects the statement's own account as the counterpart", async () => {
    const transaction = await createBankTransaction(-1_000)
    await expect(
      createAndSettleTransfer(org.id, { bankTransactionId: transaction.id, counterpartBankAccountId: org.bankAccountId }),
    ).rejects.toBeInstanceOf(BusinessError)
  })

  it("undoing the only settled leg discards the whole transfer", async () => {
    const transaction = await createBankTransaction(-3_000)
    await createAndSettleTransfer(org.id, { bankTransactionId: transaction.id, counterpartBankAccountId: savingsAccountId })
    const settlement = await prismaAdmin.settlement.findFirstOrThrow({ where: { bankTransactionId: transaction.id } })
    const leg = await prismaAdmin.entry.findUniqueOrThrow({ where: { id: settlement.entryId } })

    await undoBankTransactionReconciliation(org.id, transaction.id)

    expect(await prismaAdmin.entry.count({ where: { id: { in: [leg.id, leg.transferPairId!] } } })).toBe(0)
    expect((await prismaAdmin.bankTransaction.findUniqueOrThrow({ where: { id: transaction.id } })).status).toBe("PENDING")
  })

  it("getTransfer lists the origin first and which leg is reconciled, from either leg", async () => {
    const transaction = await createBankTransaction(-4_000, new Date(2026, 7, 15))
    await createAndSettleTransfer(org.id, { bankTransactionId: transaction.id, counterpartBankAccountId: savingsAccountId })
    const settlement = await prismaAdmin.settlement.findFirstOrThrow({ where: { bankTransactionId: transaction.id }, include: { entry: true } })

    const expected = {
      description: "Transferência de Test Bank Account para Poupança",
      legs: [
        {
          bankAccountName: "Test Bank Account",
          direction: "OUT",
          amount: -4_000,
          reconciled: true,
          bankTransactions: [{ id: transaction.id, description: transaction.description, amount: -4_000 }],
        },
        { bankAccountName: "Poupança", direction: "IN", amount: 4_000, reconciled: false, bankTransactions: [] },
      ],
    }
    expect(await getTransfer(org.id, settlement.entryId)).toMatchObject(expected)
    expect(await getTransfer(org.id, settlement.entry.transferPairId!)).toMatchObject(expected)
  })

  it("getTransfer rejects an entry that isn't a transfer", async () => {
    const { entry } = await createReceivableEntry(1_000)
    await expect(getTransfer(org.id, entry.id)).rejects.toBeInstanceOf(NotFound)
  })

  it("deleteTransfer removes both legs, even with one reconciled, and frees the bank transaction", async () => {
    const transaction = await createBankTransaction(-5_000)
    await createAndSettleTransfer(org.id, { bankTransactionId: transaction.id, counterpartBankAccountId: savingsAccountId })
    const settlement = await prismaAdmin.settlement.findFirstOrThrow({ where: { bankTransactionId: transaction.id }, include: { entry: true } })

    // Pela perna IN (a não conciliada) também apaga as duas.
    await deleteTransfer(org.id, settlement.entry.transferPairId!)

    expect(await prismaAdmin.entry.count({ where: { id: { in: [settlement.entryId, settlement.entry.transferPairId!] } } })).toBe(0)
    expect(await prismaAdmin.settlement.count({ where: { bankTransactionId: transaction.id } })).toBe(0)
    expect((await prismaAdmin.bankTransaction.findUniqueOrThrow({ where: { id: transaction.id } })).status).toBe("PENDING")
  })
})

describe("suggestMatchesForTransaction", () => {
  it("suggests an open receivable whose remaining amount matches an incoming transaction", async () => {
    const { entry } = await createReceivableEntry(7_500)
    const transaction = await createBankTransaction(7_500)

    const suggestions = await suggestMatchesForTransaction(org.id, transaction.id)
    expect(suggestions.map((s) => s.id)).toContain(entry.id)
  })
})

describe("getSettlementReceipt", () => {
  it("describes a manual settlement's entry, installment and note", async () => {
    const { entry } = await createReceivableEntry(10_000)
    await manualSettleEntry(org.id, {
      entryId: entry.id,
      settledAt: new Date(2026, 7, 12),
      settledAmount: 4_000,
      note: "PGTO PARCIAL",
    })
    const settlement = await prismaAdmin.settlement.findFirstOrThrow({ where: { entryId: entry.id } })

    const receipt = await getSettlementReceipt(org.id, settlement.id)

    expect(receipt.entryType).toBe("RECEIVABLE")
    expect(receipt.settledAmount).toBe(4_000)
    expect(receipt.note).toBe("PGTO PARCIAL")
    expect(receipt.installment).toBe("1/1")
    expect(receipt.contactName).toBeTruthy()
  })

  it("throws NotFound for a nonexistent settlement", async () => {
    await expect(getSettlementReceipt(org.id, "00000000-0000-0000-0000-000000000000")).rejects.toBeInstanceOf(
      NotFound,
    )
  })
})

describe("issueSettlementReceipt", () => {
  async function settledReceivable() {
    const { entry } = await createReceivableEntry(10_000)
    await manualSettleEntry(org.id, { entryId: entry.id, settledAt: new Date(2026, 7, 12), settledAmount: 10_000 })
    return prismaAdmin.settlement.findFirstOrThrow({ where: { entryId: entry.id } })
  }

  it("numbers receipts per year on first issue and keeps the number on reissue", async () => {
    const first = await settledReceivable()
    const second = await settledReceivable()
    const today = new Date(2031, 2, 10)

    expect((await getSettlementReceipt(org.id, first.id)).number).toBeNull()
    expect((await issueSettlementReceipt(org.id, first.id, today)).number).toBe("2031/0001")
    expect((await issueSettlementReceipt(org.id, second.id, today)).number).toBe("2031/0002")
    expect((await issueSettlementReceipt(org.id, first.id, today)).number).toBe("2031/0001")
    expect((await getSettlementReceipt(org.id, first.id)).number).toBe("2031/0001")

    // Ano novo, sequência nova.
    const third = await settledReceivable()
    expect((await issueSettlementReceipt(org.id, third.id, new Date(2032, 0, 2))).number).toBe("2032/0001")
  })

  it("never reuses the number of a receipt whose settlement was undone", async () => {
    const today = new Date(2033, 5, 1)
    const undone = await settledReceivable()
    expect((await issueSettlementReceipt(org.id, undone.id, today)).number).toBe("2033/0001")
    await undoSettlement(org.id, undone.id)

    const next = await settledReceivable()
    expect((await issueSettlementReceipt(org.id, next.id, today)).number).toBe("2033/0002")
  })
})
