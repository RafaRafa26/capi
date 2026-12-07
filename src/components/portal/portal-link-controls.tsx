"use client"

import * as React from "react"
import { CopyIcon, LinkIcon } from "lucide-react"
import { toast } from "sonner"

import { generatePortalLinkAction, revokePortalLinkAction } from "@/app/o/[orgId]/(app)/contacts/actions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { formatDate } from "@/lib/format"
import type { PortalLinkView, PortalPermissions } from "@/modules/portal/types"

// Gestão do link do portal do favorecido (RN-38) dentro do Capi: a seção na
// ficha do contato, o status na lista de contatos e o atalho de Repasses.
// O link é fixo — "Copiar" devolve sempre o mesmo endereço; só muda se um
// administrador revogar e gerar outro.

function absolute(path: string) {
  return `${window.location.origin}${path}`
}

export async function copyPortalLink(path: string) {
  try {
    await navigator.clipboard.writeText(absolute(path))
    toast.success("Link do portal copiado.")
  } catch {
    toast.error("Não foi possível copiar. Abra a ficha do contato e copie o link de lá.")
  }
}

export function formatAccess(date: Date) {
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
  return date.toDateString() === new Date().toDateString() ? `hoje, ${time}` : `${formatDate(date)}, ${time}`
}

/** "Ativo · último acesso hoje, 09:14" / "Sem link" — para listas. */
export function PortalLinkStatus({ link }: { link: PortalLinkView | undefined }) {
  if (!link) return <span className="text-xs text-muted-foreground">Portal: sem link</span>
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span
        className="inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium"
        style={{ backgroundColor: "color-mix(in oklch, var(--positive) 15%, transparent)", color: "var(--positive)" }}
      >
        Portal ativo
      </span>
      {link.lastAccessedAt ? `último acesso ${formatAccess(link.lastAccessedAt)}` : "nunca acessado"}
    </span>
  )
}

/**
 * A ação rápida das listas (Contatos e Repasses): "Copiar link" com link
 * ativo, para quem pode copiar; "Gerar link" sem link, para o administrador —
 * que já sai copiado para colar no WhatsApp.
 */
export function PortalLinkQuickAction({
  contactId,
  link,
  permissions,
}: {
  contactId: string
  link: PortalLinkView | undefined
  permissions: PortalPermissions
}) {
  const [pending, setPending] = React.useState(false)

  if (link?.path && permissions.canCopy) {
    const path = link.path
    return (
      <Button variant="outline" size="sm" onClick={() => copyPortalLink(path)}>
        <LinkIcon />
        Copiar link
      </Button>
    )
  }
  if (link || !permissions.canManage || !permissions.configured) return null

  async function generate() {
    setPending(true)
    const result = await generatePortalLinkAction(contactId)
    setPending(false)
    if (!result.ok) toast.error(result.error)
    else await copyPortalLink(result.data.path)
  }

  return (
    <Button variant="outline" size="sm" onClick={generate} disabled={pending}>
      <LinkIcon />
      Gerar link
    </Button>
  )
}

function RevokeDialog({
  contactName,
  open,
  onOpenChange,
  onConfirm,
  pending,
}: {
  contactName: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  pending: boolean
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Revogar o link do portal?</DialogTitle>
          <DialogDescription>
            {contactName} deixa de acessar na hora. Para devolver o acesso, gere um novo link e envie de novo — o
            endereço atual não volta a funcionar.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            Revogar link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** A seção "Portal do favorecido" da ficha do contato. */
export function PortalLinkCard({
  contactId,
  contactName,
  link,
  permissions,
  variant = "card",
}: {
  contactId: string
  contactName: string
  link: PortalLinkView | undefined
  permissions: PortalPermissions
  /** "plain": sem moldura, para a aba Portal da ficha do contato. */
  variant?: "card" | "plain"
}) {
  const [pending, setPending] = React.useState(false)
  const [confirmRevoke, setConfirmRevoke] = React.useState(false)

  async function generate() {
    setPending(true)
    const result = await generatePortalLinkAction(contactId)
    setPending(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    await copyPortalLink(result.data.path)
  }

  async function revoke() {
    setPending(true)
    const result = await revokePortalLinkAction(contactId)
    setPending(false)
    setConfirmRevoke(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success("Link revogado.")
  }

  return (
    <section className={variant === "card" ? "flex flex-col gap-3 rounded-lg border p-3" : "flex flex-col gap-4"}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Portal do favorecido</p>
          <p className="text-xs text-muted-foreground">Link fixo, sem login, só para visualizar as contas a receber dele.</p>
        </div>
        {link && variant === "card" && (
          <span
            className="inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] font-medium"
            style={{ backgroundColor: "color-mix(in oklch, var(--positive) 15%, transparent)", color: "var(--positive)" }}
          >
            Ativo
          </span>
        )}
      </div>

      {/* Configuração é assunto de quem administra; para os demais, o link só não aparece. */}
      {!permissions.configured && permissions.canManage && (
        <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          O portal ainda não foi ativado neste servidor: falta configurar a chave dos links (variável PORTAL_LINK_SECRET
          na hospedagem). Até lá, nenhum link é gerado nem abre.
        </p>
      )}

      {link ? (
        <>
          {link.path && permissions.canCopy && (
            <div className="flex gap-2">
              <Input readOnly value={absolute(link.path)} onFocus={(event) => event.currentTarget.select()} />
              <Button type="button" variant="outline" onClick={() => copyPortalLink(link.path!)}>
                <CopyIcon />
                Copiar
              </Button>
            </div>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
            <dt className="text-muted-foreground">Criado em</dt>
            <dd className="text-right">
              {formatDate(link.createdAt)}
              {link.createdByName && ` por ${link.createdByName}`}
            </dd>
            <dt className="text-muted-foreground">Último acesso</dt>
            <dd className="text-right">{link.lastAccessedAt ? formatAccess(link.lastAccessedAt) : "nunca acessado"}</dd>
            <dt className="text-muted-foreground">Acessos</dt>
            <dd className="text-right">{link.accessCount}</dd>
          </dl>
          {permissions.canManage && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit text-destructive"
              onClick={() => setConfirmRevoke(true)}
            >
              Revogar link
            </Button>
          )}
        </>
      ) : permissions.canManage ? (
        <Button type="button" size="sm" className="w-fit" onClick={generate} disabled={pending || !permissions.configured}>
          <LinkIcon />
          Gerar link
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">Sem link. Só administradores geram e revogam o link do portal.</p>
      )}

      <RevokeDialog
        contactName={contactName}
        open={confirmRevoke}
        onOpenChange={setConfirmRevoke}
        onConfirm={revoke}
        pending={pending}
      />
    </section>
  )
}
