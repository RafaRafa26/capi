import type { AccountEntry } from "@/modules/accounts/types"
import type { EntryPayout } from "@/modules/payouts/types"

/** O link ativo de um favorecido, como a ficha e a lista de contatos mostram. */
export interface PortalLinkStatus {
  id: string
  contactId: string
  createdAt: Date
  createdByName: string | null
  lastAccessedAt: Date | null
  accessCount: number
}

/** Quem um token autêntico e não revogado abre. */
export interface PortalAccess {
  linkId: string
  organizationId: string
  organizationName: string
  organizationDocument: string
  contactId: string
  contactName: string
}

/** Tudo que a tela do portal recebe: as contas a receber e os repasses de cada uma. */
export interface PortalData {
  organizationName: string
  beneficiaryId: string
  beneficiaryName: string
  entries: AccountEntry[]
  payoutsByEntry: Record<string, EntryPayout[]>
}
