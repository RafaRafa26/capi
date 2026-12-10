"use client"

import { useOrgPathname } from "@/hooks/use-org-path"

const titles: Record<string, string> = {
  "/dashboard": "Visão geral",
  "/accounts": "Contas e Extratos",
  "/payout": "Repasses",
  "/payables": "Contas a pagar",
  "/receivables": "Contas a receber",
  "/contacts": "Contatos",
  "/bank-accounts": "Contas bancárias",
  "/categories": "Categorias",
  "/markers": "Marcadores",
  "/members": "Membros",
  "/integrations": "Integrações",
}

function resolveTitle(pathname: string): string | null {
  if (titles[pathname]) return titles[pathname]
  if (pathname.startsWith("/reconciliation/")) return "Conciliação"
  return null
}

export function PageTitle() {
  const pathname = useOrgPathname()
  const title = resolveTitle(pathname)

  if (!title) return null

  return <h1 className="text-lg font-semibold">{title}</h1>
}
