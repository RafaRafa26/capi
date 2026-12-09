import { describe, expect, it } from "vitest"

import { assignPayoutPortions } from "./portions"

const asObject = (portions: Map<string, Map<string, number>>) =>
  Object.fromEntries([...portions].map(([payout, byCredit]) => [payout, Object.fromEntries(byCredit)]))

describe("assignPayoutPortions", () => {
  it("honors the receipts chosen for each payout", () => {
    const portions = assignPayoutPortions(
      [
        { id: "a", amount: 100 },
        { id: "b", amount: 200 },
      ],
      [{ id: "p1", amount: 200, items: [{ creditId: "b", amount: 200 }] }],
    )
    expect(asObject(portions)).toEqual({ p1: { b: 200 } })
  })

  it("takes the oldest free receipts for the unlinked part, after every explicit link", () => {
    const portions = assignPayoutPortions(
      [
        { id: "a", amount: 100 },
        { id: "b", amount: 200 },
        { id: "c", amount: 300 },
      ],
      [
        // Older payout without links (from before receipts could be chosen).
        { id: "p1", amount: 150, items: [] },
        // A newer payout that explicitly took all of "a".
        { id: "p2", amount: 100, items: [{ creditId: "a", amount: 100 }] },
      ],
    )
    // "a" is already spoken for by p2, so p1 starts at "b".
    expect(asObject(portions)).toEqual({ p1: { b: 150 }, p2: { a: 100 } })
  })

  it("splits one payout across receipts and one receipt across payouts", () => {
    const portions = assignPayoutPortions(
      [
        { id: "a", amount: 100 },
        { id: "b", amount: 100 },
      ],
      [
        { id: "p1", amount: 150, items: [] },
        { id: "p2", amount: 50, items: [] },
      ],
    )
    expect(asObject(portions)).toEqual({ p1: { a: 100, b: 50 }, p2: { b: 50 } })
  })

  it("ignores links to receipts that no longer exist and leaves that amount unassigned", () => {
    const portions = assignPayoutPortions(
      [{ id: "a", amount: 100 }],
      [{ id: "p1", amount: 80, items: [{ creditId: "gone", amount: 80 }] }],
    )
    // The link counts as consumed, so nothing is taken from "a".
    expect(asObject(portions)).toEqual({})
  })

  it("never assigns more than a receipt has", () => {
    const portions = assignPayoutPortions([{ id: "a", amount: 100 }], [{ id: "p1", amount: 500, items: [] }])
    expect(asObject(portions)).toEqual({ p1: { a: 100 } })
  })
})
