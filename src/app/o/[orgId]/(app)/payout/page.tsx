import { PayoutView } from "@/components/payout/payout-view"
import { requireSessionOrRedirect } from "@/modules/auth/session"
import { listContacts } from "@/modules/contacts/service"
import { getPayoutSummary } from "@/modules/payouts/service"

import { loadPortalLinks } from "../portal-links"

export default async function PayoutPage({ searchParams }: PageProps<"/o/[orgId]/payout">) {
  const session = await requireSessionOrRedirect()
  const [summary, contacts, portal, { saldo }] = await Promise.all([
    getPayoutSummary(session.organizationId),
    listContacts(session.organizationId),
    loadPortalLinks(session),
    searchParams,
  ])

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <PayoutView
        summary={summary}
        contacts={contacts}
        portalLinks={portal.links}
        portalPermissions={portal.permissions}
        initialFilter={saldo === "com-saldo" || saldo === "sem-saldo" ? saldo : "todos"}
      />
    </div>
  )
}
