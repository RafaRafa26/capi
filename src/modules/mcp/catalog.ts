import "server-only"

import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"

import { createCapiMcpServer } from "./server"

export interface McpToolInfo {
  name: string
  title: string
  description: string
  readOnly: boolean
}

/**
 * What the MCP offers, asked of the real server — the same `tools/list` the
 * Claude sees — so the Integrações screen can never drift from it. Listing
 * runs no tool, so the context is never read.
 */
export async function listMcpTools(): Promise<McpToolInfo[]> {
  const server = createCapiMcpServer({ userId: "", scopes: [] })
  const client = new Client({ name: "capi-catalog", version: "1" })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()

  await server.connect(serverTransport)
  await client.connect(clientTransport)
  try {
    const { tools } = await client.listTools()
    return tools.map((tool) => ({
      name: tool.name,
      title: tool.title ?? tool.annotations?.title ?? tool.name,
      description: tool.description ?? "",
      readOnly: tool.annotations?.readOnlyHint === true,
    }))
  } finally {
    await client.close()
    await server.close()
  }
}
