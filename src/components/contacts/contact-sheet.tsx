"use client"

import * as React from "react"
import { CheckIcon } from "lucide-react"
import { toast } from "sonner"

import { createContactAction, updateContactAction } from "@/app/o/[orgId]/(app)/contacts/actions"
import { ContactAvatar, contactTypeLabel, contactTypesLabel } from "@/components/contacts/contact-labels"
import { PortalLinkCard } from "@/components/portal/portal-link-controls"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { CONTACT_TYPES, sortContactTypes, type Contact, type ContactType, type PersonType } from "@/modules/contacts/types"
import type { PortalLinkView, PortalPermissions } from "@/modules/portal/types"

// A ficha do contato: um painel lateral com abas, como o detalhe do lançamento
// em Contas a receber. Dados e Dados bancários são um só formulário, com o
// Salvar fixo no rodapé; Portal (só favorecido já salvo) são ações que valem
// na hora — copiar, gerar, revogar — e por isso essa aba não tem rodapé.

type Tab = "data" | "bank" | "portal"

/**
 * Os papéis do contato, como chips que ligam e desligam: um contato pode ser
 * Cliente e Favorecido ao mesmo tempo. Sempre fica ao menos um marcado — o
 * último não desliga (para trocar, marque o novo antes).
 */
function ContactTypesPicker({ value, onChange }: { value: ContactType[]; onChange: (value: ContactType[]) => void }) {
  return (
    <div role="group" aria-label="Tipos de contato" className="flex flex-wrap gap-1.5">
      {CONTACT_TYPES.map((type) => {
        const selected = value.includes(type)
        const onlyOne = selected && value.length === 1
        return (
          <button
            key={type}
            type="button"
            aria-pressed={selected}
            aria-disabled={onlyOne}
            title={onlyOne ? "O contato precisa de ao menos um tipo." : undefined}
            onClick={() => {
              if (onlyOne) return
              onChange(sortContactTypes(selected ? value.filter((item) => item !== type) : [...value, type]))
            }}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              selected
                ? "border-primary bg-primary/10 text-foreground"
                : "border-input text-muted-foreground hover:bg-muted hover:text-foreground",
              onlyOne && "cursor-default",
            )}
          >
            {selected && <CheckIcon className="size-3.5" />}
            {contactTypeLabel[type]}
          </button>
        )
      })}
    </div>
  )
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  )
}

export function ContactSheet({
  contact,
  open,
  onOpenChange,
  portalLink,
  portalPermissions,
}: {
  /** null abre o cadastro de um contato novo. */
  contact: Contact | null
  open: boolean
  onOpenChange: (open: boolean) => void
  portalLink: PortalLinkView | undefined
  portalPermissions: PortalPermissions
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        {/* Montado só enquanto aberto: cada abertura começa dos valores atuais. */}
        {open && (
          <ContactForm
            key={contact?.id ?? "new"}
            contact={contact}
            portalLink={portalLink}
            portalPermissions={portalPermissions}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function ContactForm({
  contact: initialContact,
  portalLink,
  portalPermissions,
  onClose,
}: {
  contact: Contact | null
  portalLink: PortalLinkView | undefined
  portalPermissions: PortalPermissions
  onClose: () => void
}) {
  // Congelado na montagem: salvar revalida a lista e o contato novo chega
  // enquanto o painel fecha — o Base UI reclama se o defaultValue de um campo
  // não controlado muda depois de iniciado.
  const [contact] = React.useState(initialContact)
  const [tab, setTab] = React.useState<Tab>("data")
  const [contactTypes, setContactTypes] = React.useState<ContactType[]>(contact?.contactTypes ?? ["CLIENT"])
  const [personType, setPersonType] = React.useState<PersonType>(contact?.personType ?? "INDIVIDUAL")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  const isBeneficiary = contactTypes.includes("BENEFICIARY")
  // O portal é do favorecido já cadastrado como tal — não de um rascunho.
  const hasPortal = contact !== null && contact.contactTypes.includes("BENEFICIARY")
  // Cada tipo de pessoa só começa preenchido quando é o do contato.
  const individual = contact?.personType === "INDIVIDUAL" ? contact : undefined
  const company = contact?.personType === "COMPANY" ? contact : undefined
  const bankDetails = contact?.bankDetails
  const activeTab: Tab = (tab === "bank" && !isBeneficiary) || (tab === "portal" && !hasPortal) ? "data" : tab

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)

    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    const payload = {
      name: personType === "COMPANY" ? values.tradeName : values.name,
      legalName: personType === "COMPANY" ? values.legalName : undefined,
      document: personType === "COMPANY" ? values.cnpj : values.cpf,
      personType,
      contactTypes,
      phone: values.phone,
      email: values.email,
      city: values.city,
      state: values.state,
      bankDetails: isBeneficiary
        ? {
            pixKey: values.pixKey,
            bank: values.bank,
            branchNumber: values.branchNumber,
            accountNumber: values.accountNumber,
            accountType: values.accountType,
            accountHolder: values.accountHolder,
          }
        : undefined,
    }

    const form = new FormData()
    form.set("payload", JSON.stringify(payload))
    const result = contact ? await updateContactAction(contact.id, form) : await createContactAction(form)

    setPending(false)
    if (!result.ok) {
      setError(result.error)
      // O campo com problema pode estar na outra aba.
      setTab(result.field && ["pixKey", "bank", "branchNumber", "accountNumber", "accountType", "accountHolder"].includes(result.field) ? "bank" : "data")
      return
    }
    toast.success(contact ? "Contato salvo." : "Contato cadastrado.")
    onClose()
  }

  const title = contact?.name ?? "Novo contato"
  const subtitle = contact
    ? [contactTypesLabel(contact.contactTypes), contact.document].filter(Boolean).join(" · ")
    : "Comece pelos tipos de contato: eles decidem quais dados pedir."

  return (
    <form
      onSubmit={handleSubmit}
      // Um campo obrigatório vazio na aba escondida não deixa o navegador
      // mostrar o aviso — volta para a aba dele antes.
      onInvalidCapture={(event) => {
        const field = (event.target as HTMLElement).closest("[data-tab]")?.getAttribute("data-tab") as Tab | null
        if (field && field !== activeTab) setTab(field)
      }}
      className="flex h-full min-h-0 flex-col"
    >
      <SheetHeader className="gap-1 border-b-0 px-5 pt-5 pb-0">
        <div className="flex items-center gap-3 pr-8">
          {contact && <ContactAvatar name={contact.name} type={contact.contactTypes[0]} size="lg" />}
          <div className="min-w-0">
            <SheetTitle className="truncate text-lg">{title}</SheetTitle>
            <SheetDescription className="truncate">{subtitle}</SheetDescription>
          </div>
        </div>
      </SheetHeader>

      <Tabs value={activeTab} onValueChange={(value) => setTab(value as Tab)} className="flex min-h-0 flex-1 flex-col gap-0">
        {/* Só com mais de uma aba: um contato novo que não é favorecido tem só Dados. */}
        <TabsList
          variant="line"
          className={cn("mx-5 mt-3 h-9 w-auto justify-start gap-4 border-b px-0", !isBeneficiary && !hasPortal && "hidden")}
        >
          <TabsTrigger value="data" className="flex-none px-0">
            Dados
          </TabsTrigger>
          {isBeneficiary && (
            <TabsTrigger value="bank" className="flex-none px-0">
              Dados bancários
            </TabsTrigger>
          )}
          {hasPortal && (
            <TabsTrigger value="portal" className="flex-none px-0">
              Portal
              {portalLink && (
                <span
                  className="ml-1 inline-flex h-4.5 items-center rounded-full px-1.5 text-[10.5px] font-semibold"
                  style={{ backgroundColor: "color-mix(in oklch, var(--positive) 15%, transparent)", color: "var(--positive)" }}
                >
                  Ativo
                </span>
              )}
            </TabsTrigger>
          )}
        </TabsList>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {/* keepMounted: os campos das abas escondidas continuam no formulário e entram no Salvar. */}
          <TabsContent value="data" keepMounted className="flex flex-col gap-4" data-tab="data">
            <div className="flex flex-col gap-1.5">
              <Label>Tipos de contato</Label>
              <ContactTypesPicker value={contactTypes} onChange={setContactTypes} />
              <p className="text-xs text-muted-foreground">Marque todos que valem — por exemplo, Cliente e Favorecido.</p>
            </div>

            <Tabs value={personType} onValueChange={(value) => setPersonType(value as PersonType)} className="gap-3">
              <TabsList className="w-full">
                <TabsTrigger value="INDIVIDUAL">Pessoa física</TabsTrigger>
                <TabsTrigger value="COMPANY">Pessoa jurídica</TabsTrigger>
              </TabsList>
              <TabsContent value="INDIVIDUAL" className="flex flex-col gap-4">
                <Field label="Nome" htmlFor="name">
                  <Input
                    id="name"
                    name="name"
                    autoComplete="off"
                    defaultValue={individual?.name}
                    required={personType === "INDIVIDUAL"}
                  />
                </Field>
                <Field label="CPF" htmlFor="cpf">
                  <Input id="cpf" name="cpf" inputMode="numeric" autoComplete="off" defaultValue={individual?.document ?? ""} />
                </Field>
              </TabsContent>
              <TabsContent value="COMPANY" className="flex flex-col gap-4">
                <Field label="Nome fantasia" htmlFor="tradeName">
                  <Input
                    id="tradeName"
                    name="tradeName"
                    autoComplete="off"
                    defaultValue={company?.name}
                    required={personType === "COMPANY"}
                  />
                </Field>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="CNPJ" htmlFor="cnpj">
                    <Input id="cnpj" name="cnpj" inputMode="numeric" autoComplete="off" defaultValue={company?.document ?? ""} />
                  </Field>
                  <Field label="Razão social" htmlFor="legalName">
                    <Input id="legalName" name="legalName" autoComplete="off" defaultValue={company?.legalName ?? ""} />
                  </Field>
                </div>
              </TabsContent>
            </Tabs>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Telefone" htmlFor="phone">
                <Input id="phone" name="phone" type="tel" defaultValue={contact?.phone ?? ""} />
              </Field>
              <Field label="E-mail" htmlFor="email">
                <Input id="email" name="email" type="email" defaultValue={contact?.email ?? ""} />
              </Field>
            </div>
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4">
              <Field label="Cidade" htmlFor="city">
                <Input id="city" name="city" defaultValue={contact?.city ?? ""} />
              </Field>
              <Field label="UF" htmlFor="state">
                <Input id="state" name="state" maxLength={2} defaultValue={contact?.state ?? ""} />
              </Field>
            </div>
            {isBeneficiary && (
              <p className="text-xs text-muted-foreground">
                A chave PIX e a conta para os repasses ficam na aba Dados bancários.
              </p>
            )}
          </TabsContent>

          {isBeneficiary && (
            <TabsContent value="bank" keepMounted className="flex flex-col gap-4" data-tab="bank">
              <p className="text-xs text-muted-foreground">Para onde vão os repasses deste favorecido.</p>
              <Field label="Chave PIX" htmlFor="pixKey">
                <Input id="pixKey" name="pixKey" autoComplete="off" defaultValue={bankDetails?.pixKey} />
              </Field>
              <Field label="Banco" htmlFor="bank">
                <Input id="bank" name="bank" autoComplete="off" defaultValue={bankDetails?.bank} />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Agência" htmlFor="branchNumber">
                  <Input id="branchNumber" name="branchNumber" autoComplete="off" defaultValue={bankDetails?.branchNumber} />
                </Field>
                <Field label="Conta" htmlFor="accountNumber">
                  <Input id="accountNumber" name="accountNumber" autoComplete="off" defaultValue={bankDetails?.accountNumber} />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Tipo de conta" htmlFor="accountType">
                  <Input id="accountType" name="accountType" autoComplete="off" defaultValue={bankDetails?.accountType} />
                </Field>
                <Field label="Titular" htmlFor="accountHolder">
                  <Input id="accountHolder" name="accountHolder" autoComplete="off" defaultValue={bankDetails?.accountHolder} />
                </Field>
              </div>
            </TabsContent>
          )}

          {hasPortal && (
            <TabsContent value="portal" className="flex flex-col gap-4">
              <PortalLinkCard
                contactId={contact.id}
                contactName={contact.name}
                link={portalLink}
                permissions={portalPermissions}
                variant="plain"
              />
            </TabsContent>
          )}
        </div>
      </Tabs>

      {activeTab !== "portal" && (
        <div className="flex flex-col gap-2 border-t px-5 py-3">
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Salvando..." : contact ? "Salvar alterações" : "Cadastrar contato"}
            </Button>
          </div>
        </div>
      )}
    </form>
  )
}
