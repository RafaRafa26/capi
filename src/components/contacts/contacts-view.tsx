"use client"

import * as React from "react"
import { PlusIcon, SearchIcon } from "lucide-react"

import { ContactAvatar, contactTypeLabel, contactTypePlural, personTypeLabel } from "@/components/contacts/contact-labels"
import { ContactSheet } from "@/components/contacts/contact-sheet"
import { formatAccess, PortalLinkQuickAction } from "@/components/portal/portal-link-controls"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { Contact, ContactType } from "@/modules/contacts/types"
import type { PortalLinkView, PortalPermissions } from "@/modules/portal/types"

// Contatos em tabela, no mesmo padrão de Contas a receber: uma linha por
// contato, a linha inteira abre a ficha (painel lateral com abas, em
// contact-sheet.tsx). O tipo vira abas com contagem, e a coluna Portal só tem
// conteúdo para favorecidos (RN-38).

type TypeFilter = ContactType | "ALL"
type PortalFilter = "ALL" | "ACTIVE" | "NONE"

const portalFilterLabel: Record<PortalFilter, string> = {
  ALL: "Portal: todos",
  ACTIVE: "Portal ativo",
  NONE: "Favorecidos sem link",
}

const TYPE_ORDER: ContactType[] = ["CLIENT", "BENEFICIARY", "SUPPLIER", "EMPLOYEE", "PARTNER"]

/** Sem acento e em minúsculas — "antonio" acha "Antônio". */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}

function matches(contact: Contact, query: string): boolean {
  const term = normalize(query.trim())
  if (!term) return true
  const digits = query.replace(/\D/g, "")
  const text = [contact.name, contact.legalName, contact.email, contact.city, contact.bankDetails?.pixKey]
    .filter(Boolean)
    .map((value) => normalize(value!))
  if (text.some((value) => value.includes(term))) return true
  // Documento e telefone pelos dígitos: "12345678" acha "123.456.78...".
  return digits.length >= 3 && [contact.document, contact.phone].some((value) => value?.replace(/\D/g, "").includes(digits))
}

function location(contact: Contact): string | null {
  return [contact.city, contact.state].filter(Boolean).join("/") || null
}

function PortalCell({ contact, link }: { contact: Contact; link: PortalLinkView | undefined }) {
  if (contact.contactType !== "BENEFICIARY") return <span className="text-muted-foreground">—</span>
  if (!link) return <span className="text-xs text-muted-foreground">Sem link</span>
  return (
    <span className="flex flex-col gap-0.5">
      <span
        className="inline-flex h-5 w-fit items-center gap-1 rounded-full px-2 text-[11px] font-semibold"
        style={{ backgroundColor: "color-mix(in oklch, var(--positive) 15%, transparent)", color: "var(--positive)" }}
      >
        Ativo
      </span>
      <span className="text-xs text-muted-foreground">
        {link.lastAccessedAt ? `acesso ${formatAccess(link.lastAccessedAt)}` : "nunca acessado"}
      </span>
    </span>
  )
}

function TypeBadge({ type }: { type: ContactType }) {
  return (
    <span className="inline-flex h-5.5 items-center rounded-full border bg-muted/50 px-2 text-xs font-medium whitespace-nowrap text-muted-foreground">
      {contactTypeLabel[type]}
    </span>
  )
}

export function ContactsView({
  contacts,
  portalLinks,
  portalPermissions,
}: {
  contacts: Contact[]
  /** Link ativo do portal, por contato. */
  portalLinks: Record<string, PortalLinkView>
  portalPermissions: PortalPermissions
}) {
  const [search, setSearch] = React.useState("")
  const [typeFilter, setTypeFilter] = React.useState<TypeFilter>("ALL")
  const [portalFilter, setPortalFilter] = React.useState<PortalFilter>("ALL")
  // O contato aberto no painel: um id, "new" para cadastrar, ou nada.
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = React.useState(false)

  const counts = React.useMemo(() => {
    const byType = new Map<ContactType, number>()
    for (const contact of contacts) byType.set(contact.contactType, (byType.get(contact.contactType) ?? 0) + 1)
    return byType
  }, [contacts])
  const typeTabs = TYPE_ORDER.filter((type) => (counts.get(type) ?? 0) > 0 || type === typeFilter)
  const hasBeneficiaries = (counts.get("BENEFICIARY") ?? 0) > 0

  const visible = React.useMemo(
    () =>
      contacts.filter((contact) => {
        const hasLink = contact.id in portalLinks
        const matchesPortal =
          portalFilter === "ALL" ||
          (portalFilter === "ACTIVE" && hasLink) ||
          (portalFilter === "NONE" && contact.contactType === "BENEFICIARY" && !hasLink)
        return (typeFilter === "ALL" || contact.contactType === typeFilter) && matchesPortal && matches(contact, search)
      }),
    [contacts, search, typeFilter, portalFilter, portalLinks],
  )

  // Derivado da lista (não guardado), para o painel mostrar a versão revalidada.
  const openContact = openId && openId !== "new" ? (contacts.find((contact) => contact.id === openId) ?? null) : null

  function open(id: string) {
    setOpenId(id)
    setSheetOpen(true)
  }

  function openOnKey(event: React.KeyboardEvent, id: string) {
    if (event.key !== "Enter" && event.key !== " ") return
    event.preventDefault()
    open(id)
  }

  // As ações do portal na linha não abrem a ficha.
  const stop = {
    onClick: (event: React.MouseEvent) => event.stopPropagation(),
    onKeyDown: (event: React.KeyboardEvent) => event.stopPropagation(),
  }

  return (
    <div className="mx-auto flex w-full max-w-290 flex-col gap-4 px-4 pt-6 pb-10 sm:px-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:w-72">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar nome, documento, PIX ou e-mail"
            className="h-8.5 pl-8"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        {hasBeneficiaries && (
          <Select value={portalFilter} onValueChange={(value) => value && setPortalFilter(value as PortalFilter)}>
            <SelectTrigger className="h-8.5 w-52">
              <SelectValue>{(value: PortalFilter) => portalFilterLabel[value]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(portalFilterLabel) as PortalFilter[]).map((value) => (
                <SelectItem key={value} value={value}>
                  {portalFilterLabel[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button className="h-8.5 sm:ml-auto" onClick={() => open("new")}>
          <PlusIcon />
          Novo contato
        </Button>
      </div>

      <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-muted p-1" role="tablist" aria-label="Tipo de contato">
        {(["ALL", ...typeTabs] as TypeFilter[]).map((type) => {
          const active = typeFilter === type
          return (
            <button
              key={type}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTypeFilter(type)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all",
                active ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {type === "ALL" ? "Todos" : contactTypePlural[type]}
              <span className="text-xs text-muted-foreground tabular-nums">
                {type === "ALL" ? contacts.length : (counts.get(type) ?? 0)}
              </span>
            </button>
          )
        })}
      </div>

      <p className="text-[12.5px] text-muted-foreground">
        {visible.length === 1 ? "1 contato" : `${visible.length} contatos`}
      </p>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border py-14 text-center text-sm text-muted-foreground">
          {contacts.length === 0 ? "Nenhum contato cadastrado ainda." : "Nenhum contato encontrado com esses filtros."}
          {contacts.length === 0 && (
            <Button size="sm" onClick={() => open("new")}>
              <PlusIcon />
              Cadastrar o primeiro
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop: a tabela. */}
          <div className="hidden rounded-xl border md:block">
            <table className="w-full table-fixed border-collapse text-sm">
              <thead>
                <tr className="h-10 border-b text-left text-xs text-muted-foreground">
                  <th className="px-3 font-medium">Nome</th>
                  <th className="w-28 px-3 font-medium">Tipo</th>
                  <th className="w-44 px-3 font-medium">Documento</th>
                  <th className="w-60 px-3 font-medium">Telefone e e-mail</th>
                  <th className="w-36 px-3 font-medium">Portal</th>
                  <th className="w-34 px-3">
                    <span className="sr-only">Ações do portal</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((contact) => (
                  <tr
                    key={contact.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Abrir ${contact.name}`}
                    onClick={() => open(contact.id)}
                    onKeyDown={(event) => openOnKey(event, contact.id)}
                    className={cn(
                      "cursor-pointer border-b text-[13px] last:border-b-0 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none",
                      !contact.active && "opacity-60",
                    )}
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <ContactAvatar name={contact.name} type={contact.contactType} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{contact.name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {[location(contact), !contact.active && "Inativo"].filter(Boolean).join(" · ") ||
                              personTypeLabel[contact.personType]}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <TypeBadge type={contact.contactType} />
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">
                      {contact.document ?? <span className="text-xs text-muted-foreground">pendente</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      {contact.phone || contact.email ? (
                        <div className="min-w-0">
                          {contact.phone && <p className="truncate tabular-nums">{contact.phone}</p>}
                          {contact.email && <p className="truncate text-xs text-muted-foreground">{contact.email}</p>}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <PortalCell contact={contact} link={portalLinks[contact.id]} />
                    </td>
                    <td className="px-3 py-2.5 text-right" {...stop}>
                      {contact.contactType === "BENEFICIARY" && (
                        <PortalLinkQuickAction
                          contactId={contact.id}
                          link={portalLinks[contact.id]}
                          permissions={portalPermissions}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular: um cartão por contato. */}
          <div className="flex flex-col gap-2 md:hidden">
            {visible.map((contact) => (
              <div
                key={contact.id}
                role="button"
                tabIndex={0}
                aria-label={`Abrir ${contact.name}`}
                onClick={() => open(contact.id)}
                onKeyDown={(event) => openOnKey(event, contact.id)}
                className={cn(
                  "flex flex-col gap-2 rounded-xl border p-3 text-[13px] hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none",
                  !contact.active && "opacity-60",
                )}
              >
                <div className="flex items-center gap-3">
                  <ContactAvatar name={contact.name} type={contact.contactType} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{contact.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[contact.document ?? "Documento pendente", contact.phone].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <TypeBadge type={contact.contactType} />
                </div>
                {contact.contactType === "BENEFICIARY" && (
                  <div className="flex items-center justify-between gap-2" {...stop}>
                    <PortalCell contact={contact} link={portalLinks[contact.id]} />
                    <PortalLinkQuickAction
                      contactId={contact.id}
                      link={portalLinks[contact.id]}
                      permissions={portalPermissions}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      <ContactSheet
        contact={openContact}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        portalLink={openContact ? portalLinks[openContact.id] : undefined}
        portalPermissions={portalPermissions}
      />
    </div>
  )
}
