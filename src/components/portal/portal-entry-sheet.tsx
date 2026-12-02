"use client"

import * as React from "react"

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { allocationsAreCredited, installmentAllocations } from "@/lib/accounts/allocations"
import { deriveStatus, type AccountStatus } from "@/lib/accounts/filter"
import { statusBadgeStyle, statusLabel } from "@/lib/accounts/labels"
import { formatBRL, formatDate } from "@/lib/format"
import { markerBadgeStyle } from "@/lib/marker-colors"
import { cn } from "@/lib/utils"
import type { AccountEntry } from "@/modules/accounts/types"
import type { EntryPayout } from "@/modules/payouts/types"
import { netSettledAmount } from "@/modules/settlements/domain"

// O detalhe de uma conta a receber no portal do favorecido (RN-38): do
// recebimento ao repasse, só leitura. A ficha interna
// (components/accounts/entry-detail-sheet.tsx) tem ações de baixa, estorno e
// exclusão; esta não tem nenhuma.

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t pt-4">
      <h3 className="text-[11.5px] font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  )
}

function Value({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg bg-muted/60 px-2.5 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn("text-[13px] font-semibold tabular-nums", className)}>{value}</span>
    </div>
  )
}

function Line({ title, detail, value }: { title: React.ReactNode; detail?: React.ReactNode; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-dashed py-2 text-[13px] last:border-b-0">
      <div className="min-w-0">
        <p>{title}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </div>
      <div className="shrink-0 text-right">{value}</div>
    </div>
  )
}

function Badge({ tone, children }: { tone: "positive" | "warning"; children: React.ReactNode }) {
  return (
    <span
      className="inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium"
      style={{
        backgroundColor: `color-mix(in oklch, var(--${tone}) 15%, transparent)`,
        color: `var(--${tone})`,
      }}
    >
      {children}
    </span>
  )
}

function adjustments(parts: { interest: number; fine: number; discount: number }): string | null {
  const labels = [
    parts.interest > 0 && `${formatBRL(parts.interest)} de juros`,
    parts.fine > 0 && `${formatBRL(parts.fine)} de multa`,
    parts.discount > 0 && `${formatBRL(parts.discount)} de desconto`,
  ].filter(Boolean)
  return labels.length > 0 ? `inclui ${labels.join(", ")}` : null
}

export function PortalEntrySheet({
  entry: entryProp,
  entries,
  payouts,
  beneficiaryId,
  open,
  onOpenChange,
}: {
  entry: AccountEntry | null
  /** Todas as contas do portal — para a posição do contrato. */
  entries: AccountEntry[]
  payouts: EntryPayout[]
  beneficiaryId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const today = React.useMemo(() => new Date(), [])
  // Continua mostrando o último lançamento enquanto a Sheet fecha animada.
  const [lastEntry, setLastEntry] = React.useState<AccountEntry | null>(entryProp)
  const [lastPayouts, setLastPayouts] = React.useState<EntryPayout[]>(payouts)
  if (entryProp && entryProp !== lastEntry) {
    setLastEntry(entryProp)
    setLastPayouts(payouts)
  }
  const entry = entryProp ?? lastEntry
  const entryPayouts = entryProp ? payouts : lastPayouts

  if (!entry) return <Sheet open={open} onOpenChange={onOpenChange} />

  const status: AccountStatus = deriveStatus(entry, today)
  const total = entry.amount + entry.interest + entry.fine - entry.discount
  const received = entry.settlements.reduce((sum, settlement) => sum + netSettledAmount(settlement), 0)
  const openValue = Math.max(0, entry.amount - entry.settledAmount)
  const allocations = installmentAllocations(entry)
  const credited = allocationsAreCredited(entry)
  const onlyManual = entry.settlements.length > 0 && entry.settlements.every((settlement) => settlement.origin === "MANUAL")

  const siblings = entry.contract
    ? entries
        .filter((other) => other.contract?.saleId === entry.contract!.saleId)
        .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
    : []
  const receivedSiblings = siblings.filter((other) => deriveStatus(other, today) === "PAID").length
  const nextOpen = siblings.find((other) => deriveStatus(other, today) !== "PAID")

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="gap-1 pb-0">
          <p className="pr-8 text-xs text-muted-foreground">
            {entry.installment ? `Parcela ${entry.installment}` : "Parcela única"} · vencimento {formatDate(entry.dueDate)}
          </p>
          <SheetTitle className="pr-8 text-lg">{entry.contactName}</SheetTitle>
          <p className="text-sm text-muted-foreground">{entry.description}</p>
          <span
            className="mt-1 inline-flex h-5.5 w-fit items-center rounded-full bg-muted px-2 text-xs font-medium text-muted-foreground"
            style={statusBadgeStyle[status]}
          >
            {statusLabel(status, "rec")}
          </span>
        </SheetHeader>

        <div className="flex flex-col gap-4 px-4 pb-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Value label="Valor previsto" value={formatBRL(entry.amount)} />
            <Value label="Juros e multa" value={formatBRL(entry.interest + entry.fine)} />
            {entry.discount > 0 && <Value label="Desconto" value={formatBRL(entry.discount)} />}
            <Value label="Total" value={formatBRL(total)} />
            <Value label="Recebido" value={formatBRL(received)} className="text-positive" />
            <Value label="A receber" value={formatBRL(openValue)} className={cn(status === "OVERDUE" && "text-negative")} />
            <Value label="Forma de pagamento" value={entry.paymentMethod} />
            {entry.bankAccountName && <Value label="Conta de recebimento" value={entry.bankAccountName} />}
          </div>

          <Section title="Acompanhamento">
            {entry.marker || entry.notes ? (
              <div className="flex flex-col gap-2">
                {entry.marker && (
                  <span
                    className="inline-flex h-5.5 w-fit items-center rounded-full px-2 text-xs font-medium"
                    style={markerBadgeStyle(entry.marker.color)}
                  >
                    {entry.marker.name}
                  </span>
                )}
                {entry.notes && (
                  <p className="rounded-lg bg-muted/60 px-3 py-2 text-[13px] whitespace-pre-wrap">{entry.notes}</p>
                )}
                {entry.notesUpdatedAt && (
                  <p className="text-xs text-muted-foreground">Atualizado em {formatDate(entry.notesUpdatedAt)}</p>
                )}
              </div>
            ) : (
              <p className="text-[13px] text-muted-foreground">Sem marcador nem observação.</p>
            )}
          </Section>

          <Section title="Recebimentos">
            {entry.settlements.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">Nenhum recebimento registrado ainda.</p>
            ) : (
              <div>
                {entry.settlements.map((settlement) => (
                  <Line
                    key={settlement.id}
                    title={
                      settlement.origin === "MANUAL"
                        ? `${formatDate(settlement.settledAt)} · pago diretamente`
                        : `${formatDate(settlement.settledAt)}${settlement.bankAccountName ? ` · ${settlement.bankAccountName}` : ""}`
                    }
                    detail={[adjustments(settlement), settlement.note].filter(Boolean).join(" · ") || undefined}
                    value={<span className="font-semibold tabular-nums">{formatBRL(netSettledAmount(settlement))}</span>}
                  />
                ))}
              </div>
            )}
          </Section>

          {allocations.length > 0 && (
            <Section title={credited ? "Destinação (creditado)" : "Destinação (previsto)"}>
              <div>
                {allocations.map((allocation) => {
                  const isYou = allocation.beneficiaryId === beneficiaryId
                  return (
                    <Line
                      key={allocation.beneficiaryId}
                      title={
                        <span className="flex items-center gap-1.5">
                          {allocation.beneficiaryName}
                          {isYou && (
                            <span className="rounded-full bg-secondary px-1.5 text-[11px] font-medium text-secondary-foreground">
                              você
                            </span>
                          )}
                        </span>
                      }
                      detail={allocation.percentage !== null ? `${allocation.percentage}% do recebido` : "Valor fixo"}
                      value={<span className="font-semibold tabular-nums">{formatBRL(allocation.amount)}</span>}
                    />
                  )
                })}
              </div>
            </Section>
          )}

          <Section title="Seus repasses deste lançamento">
            {entryPayouts.length > 0 ? (
              <div>
                {entryPayouts.map((payout) => (
                  <Line
                    key={payout.payoutId}
                    title={payout.paidTo ? `Pago a ${payout.paidTo}` : "Repasse para você"}
                    detail={[
                      `${payout.status === "REALIZED" ? "Pago em" : "Previsto para"} ${formatDate(payout.date)}`,
                      payout.paidTo && "a seu pedido, descontado do repasse",
                      payout.payoutAmount > payout.amount && `parte de um repasse de ${formatBRL(payout.payoutAmount)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    value={
                      <span className="flex flex-col items-end gap-1">
                        <span className="font-semibold tabular-nums">{formatBRL(payout.amount)}</span>
                        <Badge tone={payout.status === "REALIZED" ? "positive" : "warning"}>
                          {payout.status === "REALIZED" ? "Realizado" : "Pendente"}
                        </Badge>
                      </span>
                    }
                  />
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-muted-foreground">
                {onlyManual
                  ? "Pago diretamente, sem passar pela conta da empresa — não há repasse."
                  : credited
                    ? "Recebido e ainda não repassado."
                    : "O repasse fica disponível depois que o valor entrar na conta da empresa."}
              </p>
            )}
          </Section>

          {entry.contract && siblings.length > 1 && (
            <Section title="Contrato">
              <p className="text-[13px]">
                {entry.description} · {entry.contract.installmentsCount} parcelas
              </p>
              <div className="flex gap-1" aria-hidden>
                {siblings.map((other) => {
                  const otherStatus = deriveStatus(other, today)
                  return (
                    <span
                      key={other.id}
                      className={cn("h-1.5 flex-1 rounded-full", other.id === entry.id && "ring-2 ring-ring ring-offset-1 ring-offset-popover")}
                      style={{
                        backgroundColor:
                          otherStatus === "PAID"
                            ? "var(--positive)"
                            : otherStatus === "OVERDUE"
                              ? "var(--negative)"
                              : otherStatus === "DUE_TODAY"
                                ? "var(--warning)"
                                : "var(--border)",
                      }}
                    />
                  )
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {receivedSiblings} de {siblings.length} recebidas
                {nextOpen &&
                  ` · próxima em aberto: ${formatDate(nextOpen.dueDate)}, ${formatBRL(Math.max(0, nextOpen.amount - nextOpen.settledAmount))} (${statusLabel(deriveStatus(nextOpen, today), "rec").toLowerCase()})`}
              </p>
            </Section>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
