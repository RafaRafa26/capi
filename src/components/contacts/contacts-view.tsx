"use client"

import * as React from "react"
import { SearchIcon } from "lucide-react"

import { EditContactDialog, NewContactDialog } from "@/components/contacts/new-contact-dialog"
import { PortalLinkCard, PortalLinkQuickAction, PortalLinkStatus } from "@/components/portal/portal-link-controls"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Contact, ContactType } from "@/modules/contacts/types"
import type { PortalLinkView, PortalPermissions } from "@/modules/portal/types"

const personTypeLabel = {
  INDIVIDUAL: "Pessoa física",
  COMPANY: "Pessoa jurídica",
} as const

const contactTypeLabel: Record<ContactType, string> = {
  CLIENT: "Cliente",
  SUPPLIER: "Fornecedor",
  BENEFICIARY: "Favorecido",
  EMPLOYEE: "Funcionário",
  PARTNER: "Sócio",
}

type TypeFilter = ContactType | "ALL"

// Portal do favorecido (RN-38): quem já tem link e quem ainda não recebeu.
type PortalFilter = "ALL" | "ACTIVE" | "NONE"

const portalFilterLabel: Record<PortalFilter, string> = {
  ALL: "Portal: todos",
  ACTIVE: "Portal ativo",
  NONE: "Favorecidos sem link",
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

  const visible = React.useMemo(() => {
    const term = search.trim().toLowerCase()
    return contacts.filter((contact) => {
      const matchesType = typeFilter === "ALL" || contact.contactType === typeFilter
      const matchesSearch = !term || contact.name.toLowerCase().includes(term)
      const hasLink = contact.id in portalLinks
      const matchesPortal =
        portalFilter === "ALL" ||
        (portalFilter === "ACTIVE" && hasLink) ||
        (portalFilter === "NONE" && contact.contactType === "BENEFICIARY" && !hasLink)
      return matchesType && matchesSearch && matchesPortal
    })
  }, [contacts, search, typeFilter, portalFilter, portalLinks])

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <div className="flex items-center justify-start">
        <NewContactDialog />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-64">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome"
            className="pl-8"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <Select
          value={typeFilter}
          onValueChange={(value) => value && setTypeFilter(value as TypeFilter)}
        >
          <SelectTrigger className="w-48">
            <SelectValue>
              {(value: TypeFilter) => (value === "ALL" ? "Todos os tipos" : contactTypeLabel[value])}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Todos os tipos</SelectItem>
            {(Object.keys(contactTypeLabel) as ContactType[]).map((type) => (
              <SelectItem key={type} value={type}>
                {contactTypeLabel[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={portalFilter}
          onValueChange={(value) => value && setPortalFilter(value as PortalFilter)}
        >
          <SelectTrigger className="w-52">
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
      </div>

      {visible.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {contacts.length === 0
              ? "Nenhum contato cadastrado ainda."
              : "Nenhum contato encontrado."}
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {visible.map((contact) => (
            <Card key={contact.id}>
              <CardContent className="flex items-center justify-between py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">{contact.name}</p>
                    <Badge variant="secondary">{contactTypeLabel[contact.contactType]}</Badge>
                    <EditContactDialog
                      contact={contact}
                      extra={
                        contact.contactType === "BENEFICIARY" ? (
                          <PortalLinkCard
                            contactId={contact.id}
                            contactName={contact.name}
                            link={portalLinks[contact.id]}
                            permissions={portalPermissions}
                          />
                        ) : undefined
                      }
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {contact.document ? `${contact.document} · ` : "Documento pendente · "}
                    {personTypeLabel[contact.personType]}
                    {contact.legalName && ` · ${contact.legalName}`}
                  </p>
                  {contact.contactType === "BENEFICIARY" && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <PortalLinkStatus link={portalLinks[contact.id]} />
                      <PortalLinkQuickAction
                        contactId={contact.id}
                        link={portalLinks[contact.id]}
                        permissions={portalPermissions}
                      />
                    </div>
                  )}
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  {contact.email && <p>{contact.email}</p>}
                  {contact.phone && <p>{contact.phone}</p>}
                  {contact.bankDetails && <p>PIX: {contact.bankDetails.pixKey}</p>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
