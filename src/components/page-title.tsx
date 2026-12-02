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

  return <h1 className="truncate text-base font-semibold sm:text-lg">{title}</h1>
}
