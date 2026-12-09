import { describe, expect, it } from "vitest"

import type { AccountEntry, AccountSettlement } from "@/modules/accounts/types"
import { allocationsAreCredited, installmentAllocations } from "./allocations"

const contract: NonNullable<AccountEntry["contract"]> = {
  saleId: "sale",
  modality: "INSTALLMENTS",
  totalAmount: 96_000,
  installmentsCount: 2,
  billingFrequency: "MONTHLY",
  firstDueDate: new Date(2026, 7, 10),
}

const allocations = [
  { beneficiaryId: "me", beneficiaryName: "Eu", percentage: 60, amount: 57_600 },
  { beneficiaryId: "partner", beneficiaryName: "Sócio", percentage: 40, amount: 38_400 },
]

function settlement(partial: Partial<AccountSettlement>): AccountSettlement {
  return {
    id: "s",
    settledAt: new Date(2026, 7, 14),
    settledAmount: 0,
    interest: 0,
    fine: 0,
    discount: 0,
    note: null,
    origin: "STATEMENT",
    bankAccountName: null,
    bankTransaction: null,
    ...partial,
  }
}

describe("installmentAllocations", () => {
  it("shows each favorecido's expected slice of an open installment", () => {
    const entry = { contract, allocations, settlements: [], amount: 48_000 }
    expect(installmentAllocations(entry).map((allocation) => allocation.amount)).toEqual([28_800, 19_200])
    expect(allocationsAreCredited(entry)).toBe(false)
  })

  it("shows what was credited once reconciled, interest included", () => {
    const entry = { contract, allocations, settlements: [settlement({ settledAmount: 48_000, interest: 480 })], amount: 48_000 }
    expect(installmentAllocations(entry).map((allocation) => allocation.amount)).toEqual([29_088, 19_392])
    expect(allocationsAreCredited(entry)).toBe(true)
  })

  it("ignores a manual write-off, which credits nobody (RN-01a)", () => {
    const entry = {
      contract,
      allocations,
      settlements: [settlement({ settledAmount: 48_000, origin: "MANUAL" })],
      amount: 48_000,
    }
    expect(installmentAllocations(entry).map((allocation) => allocation.amount)).toEqual([28_800, 19_200])
    expect(allocationsAreCredited(entry)).toBe(false)
  })
})
