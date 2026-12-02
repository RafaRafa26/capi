// O portal do favorecido (RN-38) lê os mesmos query params da tela interna de
// contas a receber (lib/accounts/params.ts), com dois ajustes: abre em "Todo o
// período", porque ele quer a posição inteira, e não no mês corrente; e só
// oferece os filtros que fazem sentido para quem está de fora.
import type { FilterChipKey } from "@/lib/accounts/filter"

/** Favorecido é fixo (é ele) e a conta bancária é da empresa. */
export const PORTAL_CHIP_KEYS: FilterChipKey[] = ["client", "category", "paymentMethod", "marker"]

/** Os params da tela com "Todo o período" quando nenhum período foi escolhido. */
export function withPortalDefaults(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params.toString())
  if (!next.has("period")) next.set("period", "all")
  return next
}

/**
 * Os params do arquivo exportado: os da tela, sem filtro que a tela não
 * oferece, e com o próprio favorecido no chip Favorecido — o relatório sai
 * com "Favorecido: <nome>" no cabeçalho e o Excel só abre a seção dele,
 * mesmo nas vendas divididas.
 */
export function portalReportParams(params: URLSearchParams, beneficiaryName: string): URLSearchParams {
  const next = withPortalDefaults(params)
  next.delete("f_bankAccount")
  next.set("f_contact", encodeURIComponent(beneficiaryName))
  return next
}
