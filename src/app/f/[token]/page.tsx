import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { after } from "next/server"
import { Suspense } from "react"

import { PortalView } from "@/components/portal/portal-view"
import { getPortalData, recordPortalAccess, resolvePortalToken } from "@/modules/portal/service"

// O portal do favorecido (RN-38): fora de /o/, sem login, sem menu. Quem abre
// é o link; o token é verificado aqui, e tudo que se lê depois passa por
// withOrganization na organização do link, com o favorecido do link — nunca
// por algo vindo da URL além do próprio token.

export const metadata: Metadata = {
  title: "Contas a receber",
  // Ninguém deve achar isto num buscador, nem por engano.
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
}

export default async function PortalPage({ params }: PageProps<"/f/[token]">) {
  const { token } = await params
  const access = await resolvePortalToken(token)
  if (!access) notFound()

  const data = await getPortalData(access)
  // Conta o acesso depois de responder: a tela não espera por isso.
  after(() => recordPortalAccess(access).catch((error) => console.error("[portal] access count:", error)))

  return (
    <Suspense>
      <PortalView data={data} />
    </Suspense>
  )
}
