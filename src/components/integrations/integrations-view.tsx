"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  CheckIcon,
  CopyIcon,
  EyeIcon,
  KeyRoundIcon,
  MessageSquareIcon,
  PlugZapIcon,
  ShieldCheckIcon,
  UnplugIcon,
  UserCheckIcon,
} from "lucide-react"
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

function CodeBlock({ code, label }: { code: string; label: string }) {
  const { copied, copy } = useCopy()
  return (
    <div className="relative rounded-lg border bg-muted/50">
      <pre className="overflow-x-auto p-3 pr-12 font-mono text-xs leading-relaxed">
        <code>{code}</code>
      </pre>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute top-1.5 right-1.5"
        aria-label={`Copiar ${label}`}
        onClick={() => copy(code)}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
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

function ClaudeGuide({ serverUrl }: { serverUrl: string }) {
  return (
    <Steps>
      <Step n={1} title="Abra os conectores do Claude">
        <p>
          Em <Kbd>claude.ai</Kbd> ou no app do Claude para computador, vá em <Kbd>Configurações › Conectores</Kbd> e
          clique em <Kbd>Adicionar conector personalizado</Kbd>.
        </p>
      </Step>
      <Step n={2} title="Informe o nome e o endereço do Capi">
        <p>
          Nome: <Kbd>Capi</Kbd>. Endereço (URL do servidor):
        </p>
        <CopyField value={serverUrl} label="Endereço do servidor MCP" />
        <p>Deixe as configurações avançadas em branco e clique em Adicionar.</p>
      </Step>
      <Step n={3} title="Conecte e autorize">
        <p>
          Clique em <Kbd>Conectar</Kbd>. O Claude abre a tela do Capi: entre com seu e-mail e senha, confira as
          empresas listadas e clique em <Kbd>Permitir</Kbd>.
        </p>
      </Step>
      <Step n={4} title="Use numa conversa">
        <p>
          Numa conversa nova, confirme que o Capi está ligado no menu de ferramentas (ícone de controles, abaixo da
          caixa de mensagem) e pergunte. O conector também aparece no app do Claude no celular.
        </p>
      </Step>
      <p className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Planos Team e Enterprise:</span> quem administra a organização
        no Claude adiciona o conector uma vez em <Kbd>Configurações da organização › Conectores</Kbd>; depois cada
        pessoa clica em Conectar e entra com a própria conta do Capi. Os nomes dos menus podem variar um pouco entre
        versões do Claude.
      </p>
    </Steps>
  )
}

function ClaudeCodeGuide({ serverUrl }: { serverUrl: string }) {
  return (
    <Steps>
      <Step n={1} title="Adicione o servidor no terminal">
        <CodeBlock label="comando" code={`claude mcp add --transport http --scope user capi ${serverUrl}`} />
        <p>
          <code className="font-mono text-xs">--scope user</code> deixa o Capi disponível em todos os seus projetos.
          Sem ele, vale só para a pasta atual.
        </p>
      </Step>
      <Step n={2} title="Autentique">
        <p>
          Dentro do Claude Code, digite <code className="font-mono text-xs">/mcp</code>, escolha <Kbd>capi</Kbd> e{" "}
          <Kbd>Authenticate</Kbd>. O navegador abre a tela do Capi para você entrar e clicar em Permitir.
        </p>
      </Step>
      <Step n={3} title="Pergunte">
        <p>
          Útil para cruzar dados do Capi com planilhas e arquivos locais, ou gerar relatórios em CSV e Markdown a
          partir das consultas.
        </p>
      </Step>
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
      <Step n={1} title="Ative o Modo desenvolvedor">
        <p>
          No ChatGPT, vá em <Kbd>Configurações › Apps e conectores › Configurações avançadas</Kbd> e ative o{" "}
          <Kbd>Modo desenvolvedor</Kbd>. Em contas de empresa, quem administra o workspace pode precisar liberá-lo.
        </p>
      </Step>
      <Step n={2} title="Crie o conector">
        <p>
          Em <Kbd>Apps e conectores</Kbd>, clique em <Kbd>Criar</Kbd>. Nome: <Kbd>Capi</Kbd>; autenticação:{" "}
          <Kbd>OAuth</Kbd>; URL do servidor:
        </p>
        <CopyField value={serverUrl} label="Endereço do servidor MCP" />
      </Step>
      <Step n={3} title="Autorize e use">
        <p>Entre no Capi na janela que abrir, clique em Permitir e escolha o Capi nas ferramentas da conversa.</p>
      </Step>
    </Steps>
  )
}

function OtherAppsGuide({ serverUrl }: { serverUrl: string }) {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-muted-foreground">
        Qualquer aplicativo compatível com MCP por HTTP (Streamable HTTP) e login OAuth pode usar o Capi. Na primeira
        consulta, o aplicativo abre o navegador para você autorizar.
      </p>
      <div className="flex flex-col gap-2">
        <p className="font-medium">Cursor</p>
        <p className="text-muted-foreground">
          Em <code className="font-mono text-xs">~/.cursor/mcp.json</code>:
        </p>
        <CodeBlock label="configuração do Cursor" code={JSON.stringify({ mcpServers: { capi: { url: serverUrl } } }, null, 2)} />
      </div>
      <div className="flex flex-col gap-2">
        <p className="font-medium">VS Code (GitHub Copilot)</p>
        <p className="text-muted-foreground">
          Em <code className="font-mono text-xs">.vscode/mcp.json</code>:
        </p>
        <CodeBlock
          label="configuração do VS Code"
          code={JSON.stringify({ servers: { capi: { type: "http", url: serverUrl } } }, null, 2)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <p className="font-medium">Gemini CLI</p>
        <p className="text-muted-foreground">
          Em <code className="font-mono text-xs">~/.gemini/settings.json</code>:
        </p>
        <CodeBlock
          label="configuração do Gemini CLI"
          code={JSON.stringify({ mcpServers: { capi: { httpUrl: serverUrl } } }, null, 2)}
        />
      </div>
      <p className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Experimental.</span> O login funciona quando o aplicativo
        recebe a autorização num endereço local (localhost). Alguns, como certas versões do Cursor, usam um endereço
        próprio que o Capi ainda não aceita — nesse caso a tela de autorização mostra “Endereço de retorno não
        permitido”.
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

const EXAMPLE_PROMPTS = [
  "Me dá um resumo financeiro da empresa hoje: saldos, vencidos e o que vence esta semana.",
  "Quais contas a receber estão vencidas? Agrupe por cliente e ordene pelo maior valor.",
  "Quanto tenho em custódia para repassar a cada favorecido?",
  "Mostre o extrato da conta principal em novembro e explique as cinco maiores saídas.",
  "Quais transações do extrato ainda não foram conciliadas? Sugira com quais lançamentos elas batem.",
  "Monte uma tabela do que vence nos próximos 15 dias, separando a receber e a pagar.",
]

function PromptCard({ prompt }: { prompt: string }) {
  const { copied, copy } = useCopy()
  return (
    <button
      type="button"
      onClick={() => copy(prompt, "Pergunta copiada. Cole no Claude.")}
      className="group flex items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors hover:bg-muted/50"
    >
      <MessageSquareIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className="flex-1">{prompt}</span>
      {copied ? (
        <CheckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      ) : (
        <CopyIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
      )}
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

const HOW_IT_WORKS = [
  {
    title: "Você adiciona o Capi",
    text: "No Claude (ou outro assistente), cole o endereço do servidor do Capi como conector.",
  },
  {
    title: "Você autoriza",
    text: "O Capi pede seu login e mostra o que será liberado. Nenhuma senha é entregue ao assistente.",
  },
  {
    title: "Você pergunta",
    text: "O assistente consulta o Capi na hora e responde com os mesmos números que você vê nas telas.",
  },
]

const SAFEGUARDS = [
  {
    icon: EyeIcon,
    title: "Somente leitura",
    text: "O assistente consulta lançamentos, extratos, saldos, contatos e repasses. Não cria, altera nem exclui nada.",
  },
  {
    icon: UserCheckIcon,
    title: "O mesmo acesso que você",
    text: "Ele só enxerga as empresas em que você participa. Se você sair de uma empresa, o acesso a ela é cortado na hora.",
  },
  {
    icon: KeyRoundIcon,
    title: "Login sem compartilhar senha",
    text: "A autorização usa OAuth: o assistente recebe uma chave temporária, renovada sozinha e cancelada após 30 dias sem uso.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Seus dados na conversa",
    text: "O que o assistente consulta passa a fazer parte da conversa e segue a política de privacidade do provedor de IA (no Claude, a da Anthropic).",
  },
]

const GUIDE_TABS = [
  { value: "claude", label: "Claude" },
  { value: "claude-code", label: "Claude Code" },
  { value: "chatgpt", label: "ChatGPT" },
  { value: "others", label: "Outros apps" },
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
      {/* Hero */}
      <Card>
        <CardContent className="flex flex-col gap-5 py-5">
          <div className="flex items-start gap-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <PlugZapIcon className="size-5" />
            </span>
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">Capi no Claude</h2>
                <Badge variant="secondary">MCP</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Pergunte ao Claude sobre o financeiro da empresa — contas a receber e a pagar, extratos, conciliação e
                repasses — e ele responde com os dados do Capi, na hora. A ligação usa o{" "}
                <span className="font-medium text-foreground">MCP (Model Context Protocol)</span>, o padrão aberto
                para conectar assistentes de IA a sistemas.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">Endereço do servidor MCP</p>
            <CopyField value={serverUrl} label="Endereço do servidor MCP" />
          </div>
        </CardContent>
      </Card>

      <Section title="Como funciona">
        <ol className="grid gap-3 sm:grid-cols-3">
          {HOW_IT_WORKS.map((step, index) => (
            <li key={step.title} className="flex flex-col gap-1.5 rounded-lg border p-3">
              <span className="text-xs font-semibold text-muted-foreground">Passo {index + 1}</span>
              <p className="text-sm font-medium">{step.title}</p>
              <p className="text-xs text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Instalar" description="Escolha onde você quer usar o Capi.">
        <Card>
          <CardContent className="py-4">
            <Tabs defaultValue="claude" className="gap-5">
              <TabsList className="w-full sm:w-fit">
                {GUIDE_TABS.map((tab) => (
                  <TabsTrigger key={tab.value} value={tab.value} className="sm:px-3">
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="claude">
                <ClaudeGuide serverUrl={serverUrl} />
              </TabsContent>
              <TabsContent value="claude-code">
                <ClaudeCodeGuide serverUrl={serverUrl} />
              </TabsContent>
              <TabsContent value="chatgpt">
                <ChatGptGuide serverUrl={serverUrl} enabled={chatGptEnabled} />
              </TabsContent>
              <TabsContent value="others">
                <OtherAppsGuide serverUrl={serverUrl} />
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

      <Section title="Experimente perguntar" description="Clique para copiar e cole numa conversa com o Capi ligado.">
        <div className="grid gap-2 sm:grid-cols-2">
          {EXAMPLE_PROMPTS.map((prompt) => (
            <PromptCard key={prompt} prompt={prompt} />
          ))}
        </div>
      </Section>

      <Section
        title="O que o assistente consegue consultar"
        description={`${tools.length} ferramentas. O assistente escolhe sozinho quais usar para responder.`}
      >
        <ToolList tools={tools} />
      </Section>

      <Section title="Segurança e privacidade">
        <div className="grid gap-3 sm:grid-cols-2">
          {SAFEGUARDS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-3 rounded-lg border p-3">
              <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="flex flex-col gap-1">
                <p className="text-sm font-medium">{title}</p>
                <p className="text-xs text-muted-foreground">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  )
}
