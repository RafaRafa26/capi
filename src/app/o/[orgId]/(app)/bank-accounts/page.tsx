import { LandmarkIcon } from "lucide-react"

import { EditBankAccountDialog, NewBankAccountDialog } from "@/components/bank-accounts/new-bank-account-dialog"
import { EmptyState } from "@/components/empty-state"
import { Page, PageToolbar } from "@/components/page"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatBankAccountNumbers, formatBRL, formatDate } from "@/lib/format"
import { requireSessionOrRedirect } from "@/modules/auth/session"
import { listBankAccounts } from "@/modules/bank-accounts/service"

const kindLabel = { CHECKING: "Corrente", SAVINGS_POCKET: "Caixinha" } as const
const holderTypeLabel = { INDIVIDUAL: "Pessoa física", COMPANY: "Pessoa jurídica" } as const

export default async function BankAccountsPage() {
  const session = await requireSessionOrRedirect()
  const accounts = await listBankAccounts(session.organizationId)

  return (
    <Page>
      <PageToolbar>
        <NewBankAccountDialog />
      </PageToolbar>

      {accounts.length === 0 ? (
        <EmptyState
          icon={<LandmarkIcon />}
          title="Nenhuma conta cadastrada ainda"
          description="Cadastre as contas da empresa para importar extratos e conciliar os lançamentos."
        />
      ) : (
        <Table className="min-w-180">
          <TableHeader>
            <TableRow>
              <TableHead>Conta</TableHead>
              <TableHead className="w-36">Tipo</TableHead>
              <TableHead className="w-36">Controle desde</TableHead>
              <TableHead className="w-40 text-right">Saldo inicial</TableHead>
              <TableHead className="w-12 px-1">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts.map((account) => (
              <TableRow key={account.id}>
                <TableCell>
                  <p className="font-medium">{account.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {[account.bank, formatBankAccountNumbers(account)].filter(Boolean).join(" · ")}
                  </p>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col items-start gap-1">
                    <Badge variant="secondary">{kindLabel[account.kind]}</Badge>
                    <span className="text-xs text-muted-foreground">{holderTypeLabel[account.holderType]}</span>
                  </div>
                </TableCell>
                <TableCell>{formatDate(account.controlStartDate)}</TableCell>
                <TableCell className="text-right font-medium">{formatBRL(account.initialBalance)}</TableCell>
                <TableCell className="px-1 text-center">
                  <EditBankAccountDialog bankAccount={account} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Page>
  )
}
