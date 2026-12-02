import "server-only"

import { can } from "@/modules/auth/permissions"
import type { ActiveSession } from "@/modules/auth/session"
import { listPortalLinkViews } from "@/modules/portal/service"
import { isPortalConfigured } from "@/modules/portal/token"
import type { PortalLinkView, PortalPermissions } from "@/modules/portal/types"

/**
 * Os links do portal do favorecido (RN-38) para as telas de Contatos e
 * Repasses, já recortados pelo papel: o caminho do link só sai do servidor
 * para quem pode copiá-lo (administrador e operador).
 */
export async function loadPortalLinks(
  session: ActiveSession,
): Promise<{ links: Record<string, PortalLinkView>; permissions: PortalPermissions }> {
  const canCopy = can(session.role, "write")
  const links = await listPortalLinkViews(session.organizationId, canCopy)
  return {
    links,
    permissions: { configured: isPortalConfigured(), canCopy, canManage: can(session.role, "managePortal") },
  }
}
