// A destinação de uma parcela (RN-04/RN-05): Allocation.amount é a cota do
// favorecido na venda inteira, então cada parcela mostra a fatia dela.
// Compartilhado pela ficha interna do lançamento e pelo portal do favorecido.
import type { AccountAllocation, AccountEntry } from "@/modules/accounts/types"
import { computeBeneficiaryShare, netSettledAmount } from "@/modules/settlements/domain"

/**
 * Antes de conciliada, a parcela mostra a cota prevista de cada favorecido.
 * Depois, o que de fato foi creditado — com juros e multa, menos desconto —
 * calculado como o extrato do favorecido calcula (payouts/service.ts
 * #loadCredits): só liquidação de extrato credita (RN-01/RN-01a), e a cota é
 * arredondada por recebimento. Lançamento sem venda devolve as linhas como
 * estão.
 */
export function installmentAllocations(
  entry: Pick<AccountEntry, "contract" | "allocations" | "settlements" | "amount">,
): AccountAllocation[] {
  const contract = entry.contract
  if (!contract) return entry.allocations

  const crediting = entry.settlements.filter((settlement) => settlement.origin === "STATEMENT")
  return entry.allocations.map((allocation) => ({
    ...allocation,
    amount:
      crediting.length > 0
        ? crediting.reduce(
            (sum, settlement) =>
              sum + computeBeneficiaryShare(netSettledAmount(settlement), contract.totalAmount, allocation.amount),
            0,
          )
        : computeBeneficiaryShare(entry.amount, contract.totalAmount, allocation.amount),
  }))
}

/** Se installmentAllocations já mostra o creditado (e não mais o previsto). */
export function allocationsAreCredited(entry: Pick<AccountEntry, "contract" | "settlements">): boolean {
  return entry.contract !== undefined && entry.settlements.some((settlement) => settlement.origin === "STATEMENT")
}
