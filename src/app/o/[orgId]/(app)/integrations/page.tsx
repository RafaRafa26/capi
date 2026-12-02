import { formatDistanceToNowStrict } from "date-fns"
import { ptBR } from "date-fns/locale"
import { headers } from "next/headers"

import { IntegrationsView, type ConnectionRow } from "@/components/integrations/integrations-view"
import { formatDate } from "@/lib/format"
import { requireSessionOrRedirect } from "@/modules/auth/session"
import { listMcpTools } from "@/modules/mcp/catalog"
import { parseAllowedHosts } from "@/modules/oauth/domain"
import { mcpResourceUrl, originFromHeaders } from "@/modules/oauth/http"
import { listUserConnections } from "@/modules/oauth/service"

// Everything about connecting the Capi to an AI assistant over MCP. Open to
// every role: a connection only ever sees what its owner already sees.

export default async function IntegrationsPage() {
  const session = await requireSessionOrRedirect()
  const [requestHeaders, connections, tools] = await Promise.all([
    headers(),
    listUserConnections(session.userId),
    listMcpTools(),
  ])

  const serverUrl = mcpResourceUrl(originFromHeaders(requestHeaders))
  // ChatGPT só consegue concluir o login se o Capi aceitar devolvê-lo ao chatgpt.com.
  const chatGptEnabled = parseAllowedHosts(process.env.OAUTH_REDIRECT_HOSTS).includes("chatgpt.com")

  // Labels are built here so server and browser render the same text.
  const rows: ConnectionRow[] = connections.map((connection) => ({
    id: connection.id,
    clientName: connection.clientName,
    readOnly: !connection.scope.split(" ").includes("write"),
    connectedOn: formatDate(connection.createdAt),
    lastUsed: connection.lastUsedAt
      ? `há ${formatDistanceToNowStrict(connection.lastUsedAt, { locale: ptBR })}`
      : "nunca usado",
    expiresOn: formatDate(connection.expiresAt),
  }))

  return <IntegrationsView serverUrl={serverUrl} connections={rows} tools={tools} chatGptEnabled={chatGptEnabled} />
}
