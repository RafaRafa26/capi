import "server-only"

import { prismaAdmin, withOrganization, type Tx } from "@/db/client"
import { listReceivablesForBeneficiary } from "@/modules/accounts/service"
import type { AccountEntry } from "@/modules/accounts/types"
import { listBeneficiaryPayoutsByEntry } from "@/modules/payouts/service"
import { BusinessError, NotFound } from "@/shared/errors"
import { isPortalConfigured, portalPath, verifyPortalToken } from "./token"
import type { PortalAccess, PortalData, PortalLinkStatus, PortalLinkView } from "./types"

// Portal do favorecido (RN-38): um link fixo por favorecido, sem login, que
// mostra só leitura das contas a receber que o envolvem. Gerar e revogar são
// do administrador; a borda (server actions) confere o papel — este serviço,
// como os demais, não sabe de papéis.

/**
 * Trava a linha do contato até o fim da transação, para que dois cliques
 * simultâneos em "Gerar link" não deixem dois links ativos.
 */
async function lockBeneficiary(tx: Tx, contactId: string) {
  const rows = await tx.$queryRaw<{ is_beneficiary: boolean }[]>`
    SELECT 'BENEFICIARY' = ANY(contact_types) AS is_beneficiary
    FROM contacts WHERE id = ${contactId}::uuid FOR UPDATE`
  if (rows.length === 0) throw new NotFound("Contato")
  if (!rows[0].is_beneficiary) {
    throw new BusinessError("Só contatos do tipo Favorecido têm portal.")
  }
}

function toStatus(link: {
  id: string
  contactId: string
  createdAt: Date
  lastAccessedAt: Date | null
  accessCount: number
  createdBy: { name: string } | null
}): PortalLinkStatus {
  return {
    id: link.id,
    contactId: link.contactId,
    createdAt: link.createdAt,
    createdByName: link.createdBy?.name ?? null,
    lastAccessedAt: link.lastAccessedAt,
    accessCount: link.accessCount,
  }
}

const STATUS_INCLUDE = { createdBy: { select: { name: true } } } as const

/** Os links ativos da organização, um por favorecido. */
export async function listActivePortalLinks(organizationId: string): Promise<PortalLinkStatus[]> {
  return withOrganization(organizationId, async (tx) => {
    const links = await tx.portalLink.findMany({
      where: { revokedAt: null },
      include: STATUS_INCLUDE,
      orderBy: { createdAt: "asc" },
    })
    return links.map(toStatus)
  })
}

/**
 * Os links ativos por contato, para as telas internas. Com `withPaths`, cada
 * um leva o caminho /f/<token>, remontado agora — é o que torna o link fixo.
 */
export async function listPortalLinkViews(
  organizationId: string,
  withPaths: boolean,
): Promise<Record<string, PortalLinkView>> {
  const links = await listActivePortalLinks(organizationId)
  const paths = withPaths && isPortalConfigured()
  return Object.fromEntries(links.map((link) => [link.contactId, { ...link, path: paths ? portalPath(link.id) : null }]))
}

/** Cria o link do favorecido. Recusa se ele já tiver um ativo — revogue antes. */
export async function createPortalLink(
  organizationId: string,
  contactId: string,
  createdById: string,
): Promise<PortalLinkStatus> {
  return withOrganization(organizationId, async (tx) => {
    await lockBeneficiary(tx, contactId)
    const active = await tx.portalLink.findFirst({ where: { contactId, revokedAt: null } })
    if (active) throw new BusinessError("Este favorecido já tem um link ativo.")

    const link = await tx.portalLink.create({
      data: { organizationId, contactId, createdById },
      include: STATUS_INCLUDE,
    })
    return toStatus(link)
  })
}

/** Revoga o link ativo do favorecido: ele deixa de abrir na hora. */
export async function revokePortalLink(organizationId: string, contactId: string, revokedById: string): Promise<void> {
  await withOrganization(organizationId, async (tx) => {
    await lockBeneficiary(tx, contactId)
    const { count } = await tx.portalLink.updateMany({
      where: { contactId, revokedAt: null },
      data: { revokedAt: new Date(), revokedById },
    })
    if (count === 0) throw new NotFound("Link do portal")
  })
}

/**
 * Quem o token abre, ou null — token adulterado, link revogado ou favorecido
 * que deixou de ser favorecido dão todos o mesmo 404. Ainda não há organização
 * ativa neste ponto (é ela que o link responde), então a busca é pelo papel
 * dono, como a do convite; tudo depois disso passa por withOrganization.
 */
export async function resolvePortalToken(token: string): Promise<PortalAccess | null> {
  const linkId = verifyPortalToken(token)
  if (!linkId) return null

  const link = await prismaAdmin.portalLink.findUnique({
    where: { id: linkId },
    include: {
      organization: { select: { name: true, document: true } },
      contact: { select: { name: true, contactTypes: true } },
    },
  })
  if (!link || link.revokedAt || !link.contact.contactTypes.includes("BENEFICIARY")) return null

  return {
    linkId: link.id,
    organizationId: link.organizationId,
    organizationName: link.organization.name,
    organizationDocument: link.organization.document,
    contactId: link.contactId,
    contactName: link.contact.name,
  }
}

/** Conta uma abertura da tela — a ficha do contato mostra o último acesso. */
export async function recordPortalAccess(access: PortalAccess): Promise<void> {
  await withOrganization(access.organizationId, (tx) =>
    tx.portalLink.update({
      where: { id: access.linkId },
      data: { lastAccessedAt: new Date(), accessCount: { increment: 1 } },
    }),
  )
}

/**
 * O que sai do servidor para o navegador do favorecido: o lançamento como a
 * tela interna o vê, menos a linha do extrato bancário com que cada
 * recebimento foi conciliado — o texto do banco, que não é do lançamento.
 */
function forPortal(entry: AccountEntry): AccountEntry {
  return {
    ...entry,
    settlements: entry.settlements.map((settlement) => ({ ...settlement, bankTransaction: null })),
  }
}

/** As contas a receber do favorecido e os repasses que saíram de cada uma. */
export async function getPortalData(access: PortalAccess): Promise<PortalData> {
  const [entries, payoutsByEntry] = await Promise.all([
    listReceivablesForBeneficiary(access.organizationId, access.contactId),
    listBeneficiaryPayoutsByEntry(access.organizationId, access.contactId),
  ])
  return {
    organizationName: access.organizationName,
    beneficiaryId: access.contactId,
    beneficiaryName: access.contactName,
    entries: entries.map(forPortal),
    payoutsByEntry,
  }
}
