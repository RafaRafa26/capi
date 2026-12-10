"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckIcon, CopyIcon, PlugZapIcon, UnplugIcon } from "lucide-react"
import { toast } from "sonner"

import { revokeConnectionAction } from "@/app/o/[orgId]/(app)/integrations/actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { McpToolInfo } from "@/modules/mcp/catalog"

export interface ConnectionRow {
  id: string
  clientName: string
  readOnly: boolean
  connectedOn: string
  lastUsed: string
  expiresOn: string
}

// ------------------------------------------------------------------ helpers

function useCopy() {
  const [copied, setCopied] = React.useState(false)
  async function copy(text: string, message = "Copiado.") {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success(message)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto e copie manualmente.")
    }
  }
  return { copied, copy }
}

function CopyField({ value, label }: { value: string; label: string }) {
  const { copied, copy } = useCopy()
  return (
    <div className="flex gap-2">
      <Input
        readOnly
        value={value}
        aria-label={label}
        className="font-mono text-xs"
        onFocus={(event) => event.currentTarget.select()}
      />
      <Button type="button" variant="outline" onClick={() => copy(value, "Endereço copiado.")}>
        {copied ? <CheckIcon /> : <CopyIcon />}
        Copiar
      </Button>
    </div>
  )
}

function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="flex flex-col gap-4">{children}</ol>
}

function Step({ n, title, children }: { n: number; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
        <p className="font-medium">{title}</p>
        {children && <div className="flex flex-col gap-2 text-muted-foreground">{children}</div>}
      </div>
    </li>
  )
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <span className="font-medium text-foreground">{children}</span>
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}

// ------------------------------------------------------------ install guides

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="font-medium text-foreground underline underline-offset-4"
    >
      {children}
    </a>
  )
}

function ClaudeGuide({ serverUrl }: { serverUrl: string }) {
  return (
    <Steps>
      <Step n={1} title="Abra os conectores do Claude">
        <p>
          Acesse{" "}
          <ExternalLink href="https://claude.ai/customize/connectors">claude.ai/customize/connectors</ExternalLink>{" "}
          (ou, no Claude, <Kbd>Personalizar › Conectores</Kbd>), clique em <Kbd>+ Adicionar</Kbd> e depois em{" "}
          <Kbd>Adicionar conector personalizado</Kbd>.
        </p>
      </Step>
      <Step n={2} title="Cole o endereço do Capi">
        <p>Cole a URL do servidor e clique em <Kbd>Continuar</Kbd>:</p>
        <CopyField value={serverUrl} label="Endereço do servidor MCP" />
      </Step>
      <Step n={3} title="Confira o nome e o login">
        <p>
          Deixe o nome como <Kbd>Capi</Kbd>. Em <Kbd>Método de login</Kbd>, use <Kbd>OAuth</Kbd> com{" "}
          <Kbd>Registro automático (DCR)</Kbd> — não precisa de ID nem de segredo de cliente. Clique em{" "}
          <Kbd>Adicionar</Kbd>.
        </p>
      </Step>
      <Step n={4} title="Conecte e autorize">
        <p>
          Clique em <Kbd>Conectar</Kbd> no Capi (ou faça a primeira pergunta, e o Claude pede para conectar). A tela do
          Capi abre: entre com seu e-mail e senha, confira as empresas listadas e clique em <Kbd>Permitir</Kbd>.
        </p>
      </Step>
      <Step n={5} title="Use numa conversa">
        <p>
          Numa conversa nova, clique no <Kbd>+</Kbd> no canto inferior esquerdo, abra <Kbd>Conectores</Kbd> e deixe o
          Capi ligado. Depois de conectado, ele também funciona no Claude para computador e no celular.
        </p>
      </Step>
      <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
        <p>
          <span className="font-medium text-foreground">Planos Team e Enterprise:</span> quem administra a
          organização adiciona o Capi uma vez em{" "}
          <ExternalLink href="https://claude.ai/admin-settings/connectors">
            Configurações da organização › Conectores
          </ExternalLink>{" "}
          (<Kbd>Adicionar › Personalizado › Web</Kbd>). Depois, cada pessoa abre <Kbd>Personalizar › Conectores</Kbd>,
          clica em <Kbd>Conectar</Kbd> no Capi e entra com a própria conta do Capi.
        </p>
        <p>
          <span className="font-medium text-foreground">Plano Free:</span> permite um conector personalizado. Os nomes
          dos menus podem variar um pouco entre versões do Claude.
        </p>
      </div>
    </Steps>
  )
}

function ChatGptGuide({ serverUrl, enabled }: { serverUrl: string; enabled: boolean }) {
  if (!enabled) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-dashed p-4 text-muted-foreground">
        <p className="font-medium text-foreground">Ainda não disponível</p>
        <p>
          O ChatGPT aceita servidores MCP pelo Modo desenvolvedor, mas o login dele volta para o endereço do
          chatgpt.com, que o Capi ainda não libera. Por segurança, o Capi só devolve autorizações para aplicativos
          conhecidos. Assim que o ChatGPT for liberado, o passo a passo aparece aqui.
        </p>
      </div>
    )
  }
  return (
    <Steps>
      <Step n={1} title="Abra os Plug-ins do ChatGPT">
        <p>
          Acesse{" "}
          <ExternalLink href="https://chatgpt.com/plugins">chatgpt.com/plugins</ExternalLink>, clique no botão <Kbd>+</Kbd> e depois em <Kbd>Adicionar servidor MCP personalizado</Kbd>.
        </p>
      </Step>
      <Step n={2} title="Informe o nome e o endereço do Capi">
        <p>
          Nome: <Kbd>Capi</Kbd>. Descrição: <Kbd>Financeiro da empresa no Capi</Kbd>. Em <Kbd>Conexão</Kbd>, cole
          a URL do servidor:
        </p>
        <CopyField value={serverUrl} label="Endereço do servidor MCP" />
      </Step>
      <Step n={3} title="Configure a autenticação e crie o plugin">
        <p>
          Escolha autenticação por <Kbd>OAuth</Kbd>, leia o aviso e selecione <Kbd>Entendo e quero continuar</Kbd>.
          Depois, clique em <Kbd>Criar como plugin</Kbd> e confira as ferramentas que o ChatGPT encontrou.
        </p>
      </Step>
      <Step n={4} title="Instale, autorize e use">
        <p>
          Instale o plugin e comece uma conversa nova. Digite <Kbd>@</Kbd> na caixa de mensagem e escolha o{" "}
          <Kbd>Capi</Kbd>. Na primeira consulta, o ChatGPT abre a tela do Capi: entre com seu e-mail e senha e clique
          em <Kbd>Permitir</Kbd>.
        </p>
      </Step>
      <p className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
        O que dá para adicionar depende das políticas da sua conta e do seu workspace no ChatGPT. Os nomes dos menus
        podem variar um pouco entre versões.
      </p>
    </Steps>
  )
}

function ComingSoonGuide({ name }: { name: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed p-4 text-muted-foreground">
      <p className="font-medium text-foreground">Em breve</p>
      <p>
        Estamos preparando a conexão do Capi com o {name}. Quando estiver disponível, o passo a passo aparece aqui.
        Enquanto isso, você pode usar o Capi pelo Claude ou pelo ChatGPT.
      </p>
    </div>
  )
}

// -------------------------------------------------------------- connections

function RevokeDialog({ connection }: { connection: ConnectionRow }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [pending, setPending] = React.useState(false)

  async function handleRevoke() {
    setPending(true)
    const result = await revokeConnectionAction(connection.id)
    setPending(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(`${connection.clientName} foi desconectado.`)
    setOpen(false)
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <UnplugIcon />
        Desconectar
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Desconectar {connection.clientName}?</DialogTitle>
          <DialogDescription>
            O aplicativo perde o acesso ao Capi na próxima consulta, em todas as suas empresas. Para voltar a usar, é
            só conectar de novo por ele.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button variant="destructive" onClick={handleRevoke} disabled={pending}>
            {pending ? "Desconectando..." : "Desconectar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Connections({ connections }: { connections: ConnectionRow[] }) {
  if (connections.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center">
        <PlugZapIcon className="size-5 text-muted-foreground" />
        <p className="text-sm font-medium">Nenhum aplicativo conectado</p>
        <p className="max-w-sm text-xs text-muted-foreground">
          Siga o passo a passo acima. Assim que você autorizar, a conexão aparece aqui.
        </p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {connections.map((connection) => (
        <Card key={connection.id}>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-medium">{connection.clientName}</p>
                <Badge variant="secondary">{connection.readOnly ? "Somente leitura" : "Leitura e escrita"}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Conectado em {connection.connectedOn} · Último uso {connection.lastUsed} · Expira em{" "}
                {connection.expiresOn} se não for usado
              </p>
            </div>
            <RevokeDialog connection={connection} />
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// ------------------------------------------------------------- what to ask

// Each one shows off a different way of using the MCP — a kind of question,
// a filter, a follow-up — so trying them teaches what the tools can do.
const EXAMPLE_PROMPTS = [
  {
    label: "Visão geral",
    prompt: "Como está o financeiro da empresa hoje? Quero o saldo de cada conta, o total vencido e o que vence esta semana.",
  },
  {
    label: "Cobrança",
    prompt: "Liste as contas a receber vencidas há mais de 30 dias, agrupadas por cliente, com o total de cada um.",
  },
  {
    label: "Filtros",
    prompt: "Quais contas a pagar acima de R$ 5.000 vencem até o fim do mês? Mostre em uma tabela com data, fornecedor e valor.",
  },
  {
    label: "Detalhe de um lançamento",
    prompt:
      "Encontre a última parcela paga por [nome do cliente] e me diga como ela foi liquidada: data, conta, juros, multa e desconto.",
  },
  {
    label: "Repasses",
    prompt:
      "Quanto cada favorecido tem a receber de repasse hoje? Depois mostre o extrato de quem tem o maior saldo nos últimos 60 dias.",
  },
  {
    label: "Extrato bancário",
    prompt:
      "Mostre o extrato da conta [nome da conta] no mês passado: entradas, saídas, saldo final e as cinco maiores saídas.",
  },
  {
    label: "Conciliação",
    prompt:
      "Quais transações do extrato ainda não foram conciliadas? Para cada uma, procure lançamentos em aberto com valor e data parecidos.",
  },
  {
    label: "Análise por categoria",
    prompt:
      "Quanto foi pago em cada categoria de despesa nos últimos 3 meses? Monte um gráfico comparando mês a mês e aponte o que mais cresceu.",
  },
]

function PromptCard({ label, prompt }: { label: string; prompt: string }) {
  const { copied, copy } = useCopy()
  return (
    <button
      type="button"
      onClick={() => copy(prompt, "Pergunta copiada. Cole no seu assistente.")}
      className="group flex flex-col gap-1.5 rounded-lg border p-3 text-left text-sm transition-colors hover:bg-muted/50"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {copied ? (
          <CheckIcon className="size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <CopyIcon className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
        )}
      </span>
      <span>{prompt}</span>
    </button>
  )
}

function ToolList({ tools }: { tools: McpToolInfo[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {tools.map((tool) => (
        <div key={tool.name} className="flex flex-col gap-1 rounded-lg border p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{tool.title}</p>
            {/* Today every tool reads; the badge marks the ones that will change data. */}
            {!tool.readOnly && <Badge variant="outline">Altera dados</Badge>}
          </div>
          <p className="line-clamp-3 text-xs text-muted-foreground">{tool.description}</p>
          <code className="mt-auto pt-1 font-mono text-[11px] text-muted-foreground/80">{tool.name}</code>
        </div>
      ))}
    </div>
  )
}

// --------------------------------------------------------------------- page

const GUIDE_TABS = [
  { value: "claude", label: "Claude", soon: false },
  { value: "chatgpt", label: "ChatGPT", soon: false },
  { value: "gemini", label: "Gemini", soon: true },
  { value: "grok", label: "Grok", soon: true },
] as const

export function IntegrationsView({
  serverUrl,
  connections,
  tools,
  chatGptEnabled,
}: {
  serverUrl: string
  connections: ConnectionRow[]
  tools: McpToolInfo[]
  chatGptEnabled: boolean
}) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-10 p-4 pb-16">
      <Card>
        <CardContent className="flex items-start gap-4 py-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <PlugZapIcon className="size-5" />
          </span>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">Capi no seu assistente de IA</h2>
              <Badge variant="secondary">MCP</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Converse com o Claude ou o ChatGPT sobre o financeiro da empresa — contas a receber e a pagar, extratos,
              conciliação e repasses — e ele responde com os dados do Capi, na hora. A ligação usa o{" "}
              <span className="font-medium text-foreground">MCP (Model Context Protocol)</span>, o padrão aberto para
              conectar assistentes a sistemas.
            </p>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Como funciona:</span> você adiciona o Capi como conector no
              assistente, entra com seu login do Capi para autorizar e pergunta em português. O assistente só consulta
              — não altera nada — e enxerga apenas as empresas e os dados que você já vê aqui.
            </p>
          </div>
        </CardContent>
      </Card>

      <Section title="Instalar" description="Escolha onde você quer usar o Capi.">
        <Card>
          <CardContent className="py-4">
            <Tabs defaultValue="claude" className="gap-5">
              <TabsList className="w-full sm:w-fit">
                {GUIDE_TABS.map((tab) => (
                  <TabsTrigger key={tab.value} value={tab.value} className="sm:px-3">
                    {tab.label}
                    {tab.soon && <span className="text-[10px] font-normal text-muted-foreground">em breve</span>}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="claude">
                <ClaudeGuide serverUrl={serverUrl} />
              </TabsContent>
              <TabsContent value="chatgpt">
                <ChatGptGuide serverUrl={serverUrl} enabled={chatGptEnabled} />
              </TabsContent>
              <TabsContent value="gemini">
                <ComingSoonGuide name="Gemini" />
              </TabsContent>
              <TabsContent value="grok">
                <ComingSoonGuide name="Grok" />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </Section>

      <Section
        title="Suas conexões"
        description="Aplicativos que você autorizou a consultar o Capi. Valem para todas as suas empresas."
      >
        <Connections connections={connections} />
      </Section>

      <Section title="Experimente perguntar" description="Cada pergunta mostra um jeito diferente de usar o Capi. Clique para copiar, troque o que estiver entre colchetes e cole na conversa.">
        <div className="grid gap-2 sm:grid-cols-2">
          {EXAMPLE_PROMPTS.map((example) => (
            <PromptCard key={example.label} {...example} />
          ))}
        </div>
      </Section>

      <Section
        title="O que o assistente consegue consultar"
        description={`${tools.length} ferramentas. O assistente escolhe sozinho quais usar para responder.`}
      >
        <ToolList tools={tools} />
      </Section>

    </div>
  )
}
