"use client"

import * as React from "react"
import { format } from "date-fns"
import { CalendarIcon, PencilIcon, PlusIcon } from "lucide-react"

import { createBankAccountAction, updateBankAccountAction } from "@/app/o/[orgId]/(app)/bank-accounts/actions"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatBRLInput, formatDate, parseBRLInput } from "@/lib/format"
import type { BankAccount } from "@/modules/bank-accounts/types"

type Kind = "CHECKING" | "SAVINGS_POCKET"
type HolderType = "INDIVIDUAL" | "COMPANY"

const kindLabel: Record<Kind, string> = { CHECKING: "Corrente", SAVINGS_POCKET: "Caixinha" }
const holderTypeLabel: Record<HolderType, string> = { INDIVIDUAL: "Pessoa física", COMPANY: "Pessoa jurídica" }

export function NewBankAccountDialog({
  onCreated,
}: {
  /** Called with the created account — used by pickers that quick-add. */
  onCreated?: (account: BankAccount) => void
} = {}) {
  const [open, setOpen] = React.useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <PlusIcon />
        Nova conta
      </DialogTrigger>
      <DialogContent>
        <BankAccountForm
          onSaved={(account) => {
            setOpen(false)
            onCreated?.(account)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

export function EditBankAccountDialog({ bankAccount }: { bankAccount: BankAccount }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Editar ${bankAccount.name}`} />}>
        <PencilIcon />
      </DialogTrigger>
      <DialogContent>
        <BankAccountForm bankAccount={bankAccount} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

// Mounted only while the dialog is open, so each opening starts from the
// account's current values (or blank, for a new one).
function BankAccountForm({
  bankAccount: initialBankAccount,
  onSaved,
}: {
  bankAccount?: BankAccount
  onSaved: (account: BankAccount) => void
}) {
  // Frozen at mount: saving revalidates the list, and the fresh account
  // arrives while the dialog is still animating closed — Base UI warns when
  // an uncontrolled input's defaultValue changes after it was initialized.
  const [bankAccount] = React.useState(initialBankAccount)
  const [kind, setKind] = React.useState<Kind>(bankAccount?.kind ?? "CHECKING")
  const [holderType, setHolderType] = React.useState<HolderType>(bankAccount?.holderType ?? "COMPANY")
  const [controlStartDate, setControlStartDate] = React.useState<Date>(bankAccount?.controlStartDate ?? new Date())
  const [initialBalance, setInitialBalance] = React.useState(formatBRLInput(bankAccount?.initialBalance ?? 0))
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)

    const form = new FormData(event.currentTarget)
    form.set("kind", kind)
    form.set("holderType", holderType)
    // Só a data, no dia local — toISOString() viraria o dia seguinte depois das 21h.
    form.set("controlStartDate", format(controlStartDate, "yyyy-MM-dd"))
    form.set("initialBalance", String(parseBRLInput(initialBalance)))

    const result = bankAccount
      ? await updateBankAccountAction(bankAccount.id, form)
      : await createBankAccountAction(form)

    setPending(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onSaved(result.data)
  }

  return (
    <form onSubmit={handleSubmit}>
      <DialogHeader>
        <DialogTitle>{bankAccount ? "Editar conta bancária" : "Nova conta bancária"}</DialogTitle>
      </DialogHeader>

      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto py-2">
        <div className="space-y-1.5">
          <Label htmlFor="name">Nome da conta</Label>
          <Input id="name" name="name" defaultValue={bankAccount?.name} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bank">Banco</Label>
          <Input id="bank" name="bank" defaultValue={bankAccount?.bank} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="branchNumber">Agência</Label>
            <Input id="branchNumber" name="branchNumber" defaultValue={bankAccount?.branchNumber} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="accountNumber">Número da conta</Label>
            <Input id="accountNumber" name="accountNumber" defaultValue={bankAccount?.accountNumber} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Tipo de conta</Label>
            <Select value={kind} onValueChange={(value) => value && setKind(value as Kind)}>
              <SelectTrigger className="w-full">
                <SelectValue>{(value: Kind) => kindLabel[value]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CHECKING">Corrente</SelectItem>
                <SelectItem value="SAVINGS_POCKET">Caixinha</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Conta PJ ou PF</Label>
            <Select
              value={holderType}
              onValueChange={(value) => value && setHolderType(value as HolderType)}
            >
              <SelectTrigger className="w-full">
                <SelectValue>{(value: HolderType) => holderTypeLabel[value]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="INDIVIDUAL">Pessoa física</SelectItem>
                <SelectItem value="COMPANY">Pessoa jurídica</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Data de início do controle</Label>
          <Popover>
            <PopoverTrigger
              render={
                <Button variant="outline" className="w-full justify-start font-normal" />
              }
            >
              <CalendarIcon />
              {formatDate(controlStartDate)}
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={controlStartDate}
                onSelect={(date) => date && setControlStartDate(date)}
              />
            </PopoverContent>
          </Popover>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="initialBalance">Saldo inicial</Label>
          <Input
            id="initialBalance"
            value={initialBalance}
            onChange={(event) => setInitialBalance(event.target.value)}
            onBlur={() => setInitialBalance(formatBRLInput(parseBRLInput(initialBalance)))}
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>

      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando..." : "Salvar"}
        </Button>
      </DialogFooter>
    </form>
  )
}
