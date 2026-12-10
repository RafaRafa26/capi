// Pure: which receipts (credits) each payout consumed, and how much of each —
// no I/O, see ARQUITETURA.md §8.2. Shared by the payout's own breakdown
// (service.ts#listPayoutCredits) and the favorecido portal, which shows, per
// conta a receber, the repasses that paid it out.

export interface PortionCredit {
  /** settlementId:allocationId — see service.ts#creditKey. */
  id: string
  amount: number
}

export interface PortionPayout {
  id: string
  amount: number
  /** Receipts chosen explicitly when the payout was generated (PayoutItem). */
  items: { creditId: string; amount: number }[]
}

/**
 * `credits` oldest first, `payouts` in creation order. Explicit links
 * (PayoutItem) are honored first, for every payout; what a payout has left
 * unlinked — payouts from before receipts could be chosen, or whose receipt
 * was undone later — takes the oldest receipts still free, payout by payout.
 * This is the same consumption order as service.ts#loadRemainingCredits, so a
 * receipt is never counted as paid out twice.
 */
export function assignPayoutPortions(
  credits: PortionCredit[],
  payouts: PortionPayout[],
): Map<string, Map<string, number>> {
  const known = new Set(credits.map((credit) => credit.id))
  const free = new Map(credits.map((credit) => [credit.id, credit.amount]))
  const portions = new Map<string, Map<string, number>>()

  function add(payoutId: string, creditId: string, amount: number) {
    const byCredit = portions.get(payoutId) ?? new Map<string, number>()
    byCredit.set(creditId, (byCredit.get(creditId) ?? 0) + amount)
    portions.set(payoutId, byCredit)
  }

  for (const payout of payouts) {
    for (const item of payout.items) {
      if (!known.has(item.creditId)) continue
      free.set(item.creditId, (free.get(item.creditId) ?? 0) - item.amount)
      add(payout.id, item.creditId, item.amount)
    }
  }

  for (const payout of payouts) {
    let unlinked = payout.amount - payout.items.reduce((sum, item) => sum + item.amount, 0)
    for (const credit of credits) {
      if (unlinked <= 0) break
      const available = Math.max(free.get(credit.id) ?? 0, 0)
      if (available === 0) continue
      const taken = Math.min(available, unlinked)
      free.set(credit.id, available - taken)
      unlinked -= taken
      add(payout.id, credit.id, taken)
    }
  }

  return portions
}
