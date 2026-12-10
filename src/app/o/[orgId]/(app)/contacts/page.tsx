import { ContactsView } from "@/components/contacts/contacts-view"
import { requireSessionOrRedirect } from "@/modules/auth/session"
import { listContacts } from "@/modules/contacts/service"

import { loadPortalLinks } from "../portal-links"

export default async function ContactsPage() {
  const session = await requireSessionOrRedirect()
  const [contacts, portal] = await Promise.all([listContacts(session.organizationId), loadPortalLinks(session)])

  return <ContactsView contacts={contacts} portalLinks={portal.links} portalPermissions={portal.permissions} />
}
