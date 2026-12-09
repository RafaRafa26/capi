import "server-only"

import type { NextRequest } from "next/server"

import { buildAccountsReport, type AccountsReport } from "@/lib/accounts/report"
import { portalReportParams } from "@/lib/portal/params"
import { businessToday } from "@/lib/today"
import { getPortalData, resolvePortalToken } from "@/modules/portal/service"

/**
 * Compartilhado pelas rotas pdf/ e xlsx/ do portal: o mesmo relatório de
 * contas a receber da tela interna (lib/accounts/report.ts), com as contas do
 * favorecido do link e os filtros da tela dele — ou 404, igual à tela.
 */
export async function loadPortalReport(request: NextRequest, token: string): Promise<AccountsReport | Response> {
  const access = await resolvePortalToken(token)
  if (!access) return new Response("Não encontrado.", { status: 404 })

  const data = await getPortalData(access)
  return buildAccountsReport({
    entries: data.entries,
    kind: "rec",
    params: portalReportParams(request.nextUrl.searchParams, access.contactName),
    organizationName: access.organizationName,
    organizationDocument: access.organizationDocument || null,
    // O favorecido é o assunto do relatório, não um filtro escolhido.
    subject: { label: "Favorecido", value: access.contactName },
    hiddenFilters: ["contact"],
    today: businessToday(),
  })
}
