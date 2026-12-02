"use client"

import * as React from "react"
import { SearchIcon, UsersIcon } from "lucide-react"

import { EditContactDialog, NewContactDialog } from "@/components/contacts/new-contact-dialog"
import { EmptyState } from "@/components/empty-state"
import { Page, PageToolbar } from "@/components/page"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Contact, ContactType } from "@/modules/contacts/types"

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

export function ContactsView({ contacts }: { contacts: Contact[] }) {
  const [search, setSearch] = React.useState("")
  const [typeFilter, setTypeFilter] = React.useState<TypeFilter>("ALL")

  const visible = React.useMemo(() => {
    const term = search.trim().toLowerCase()
    return contacts.filter((contact) => {
      const matchesType = typeFilter === "ALL" || contact.contactType === typeFilter
      const matchesSearch = !term || contact.name.toLowerCase().includes(term)
      return matchesType && matchesSearch
    })
  }, [contacts, search, typeFilter])

  const filtering = search.trim() !== "" || typeFilter !== "ALL"

  return (
    <Page>
      <PageToolbar>
        <NewContactDialog />

        <div className="relative w-full sm:w-64">
          <SearchIcon
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Buscar contato por nome"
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
          <SelectTrigger className="w-full sm:w-48" aria-label="Tipo de contato">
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
      </PageToolbar>

      {visible.length === 0 ? (
        contacts.length === 0 ? (
          <EmptyState
            icon={<UsersIcon />}
            title="Nenhum contato cadastrado ainda"
            description="Clientes, fornecedores e favorecidos aparecem aqui. Cadastre o primeiro pelo botão Novo contato."
          />
        ) : (
          <EmptyState
            icon={<SearchIcon />}
            title="Nenhum contato encontrado"
            description="Confira a grafia do nome ou mostre todos os tipos."
            action={
              filtering && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch("")
                    setTypeFilter("ALL")
                  }}
                >
                  Limpar filtros
                </Button>
              )
            }
          />
        )
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {visible.length} {visible.length === 1 ? "contato" : "contatos"}
          </p>
          <Table className="min-w-180">
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead className="w-32">Tipo</TableHead>
                <TableHead className="w-44">Documento</TableHead>
                <TableHead>Contato</TableHead>
                <TableHead className="w-12 px-1">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((contact) => (
                <TableRow key={contact.id}>
                  <TableCell>
                    <p className="font-medium">{contact.name}</p>
                    {contact.legalName && contact.legalName !== contact.name && (
                      <p className="text-xs text-muted-foreground">{contact.legalName}</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{contactTypeLabel[contact.contactType]}</Badge>
                  </TableCell>
                  <TableCell>
                    {contact.document ? (
                      <p>{contact.document}</p>
                    ) : (
                      <p className="text-muted-foreground">Sem documento</p>
                    )}
                    <p className="text-xs text-muted-foreground">{personTypeLabel[contact.personType]}</p>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {contact.email || contact.phone || contact.bankDetails ? (
                      <>
                        {contact.email && <p className="truncate">{contact.email}</p>}
                        {contact.phone && <p>{contact.phone}</p>}
                        {contact.bankDetails && <p className="truncate">PIX: {contact.bankDetails.pixKey}</p>}
                      </>
                    ) : (
                      <span aria-label="Sem dados de contato">—</span>
                    )}
                  </TableCell>
                  <TableCell className="px-1 text-center">
                    <EditContactDialog contact={contact} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Page>
  )
}
