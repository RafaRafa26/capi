// O PDF do extrato da conta bancária, renderizado no servidor (react-pdf) pela
// rota reports/bank-statement/pdf — o mês e o filtro (Saldo, Entradas ou
// Saídas) que estão na tela Contas e Extratos, no padrão dos PDFs
// (components/pdf/). Linhas em ordem cronológica, mais antiga em cima, como
// num extrato de banco.
import { Text, View } from "@react-pdf/renderer"
import { format, isSameMonth } from "date-fns"
import { ptBR } from "date-fns/locale"

import { ReportDocument, ReportHeader, SubjectRow, SummaryPanel, TableHeader } from "@/components/pdf/report-parts"
import { pdfColor, pdfStyles } from "@/components/pdf/theme"
import { statementLineText, statementSeriesLabel, type BankStatementExport } from "@/lib/bank-accounts/statement"
import { formatBankAccountNumbers, formatBRL, formatDate } from "@/lib/format"
import { formatBusinessDateTime } from "@/lib/today"

const col = {
  date: { width: 62 },
  description: { flex: 1, paddingRight: 10 },
  amount: { width: 84, textAlign: "right" as const },
  balance: { width: 84, textAlign: "right" as const },
}

/** "1 a 31 de outubro de 2026" — o mês do extrato, como no extrato do favorecido. */
function periodText(from: Date, to: Date): string {
  const end = format(to, "d 'de' MMMM 'de' yyyy", { locale: ptBR })
  return isSameMonth(from, to) ? `${format(from, "d")} a ${end}` : `${formatDate(from)} a ${formatDate(to)}`
}

function signedBRL(amount: number): string {
  return `${amount < 0 ? "- " : amount > 0 ? "+ " : ""}${formatBRL(Math.abs(amount))}`
}

export function BankStatementPdf({
  organizationName,
  organizationDocument,
  bankAccount,
  month,
  series,
  view,
  generatedAt,
}: BankStatementExport) {
  const title = `Extrato - ${bankAccount.name}`
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1)
  const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  const numbers = formatBankAccountNumbers(bankAccount)

  return (
    <ReportDocument
      title={title}
      organizationName={organizationName}
      reportName={`Extrato da conta ${bankAccount.name}`}
    >
      <ReportHeader
        organizationName={organizationName}
        organizationDocument={organizationDocument}
        kind="Extrato da conta"
        details={[
          { label: "Período", value: periodText(monthStart, monthEnd) },
          ...(series !== "saldo" ? [{ label: "Mostrando", value: `somente ${statementSeriesLabel[series].toLowerCase()}` }] : []),
          { label: "Gerado em", value: formatBusinessDateTime(generatedAt) },
        ]}
      />

      <SubjectRow label="Conta" value={[bankAccount.name, bankAccount.bank, numbers].filter(Boolean).join(" · ")} />

      <SummaryPanel
        cells={[
          { label: "Saldo inicial", value: formatBRL(view.openingBalance) },
          { label: "Entradas", value: formatBRL(view.entradas), color: pdfColor.positive },
          { label: "Saídas", value: signedBRL(-view.saidas), color: pdfColor.negative },
          { label: "Saldo final", value: formatBRL(view.closingBalance), highlight: true },
        ]}
      />

      <View style={pdfStyles.table}>
        <TableHeader>
          <Text style={col.date}>Data</Text>
          <Text style={col.description}>Movimentação</Text>
          <Text style={col.amount}>Valor</Text>
          <Text style={col.balance}>Saldo</Text>
        </TableHeader>

        <View style={[pdfStyles.row, pdfStyles.mutedRow]} wrap={false}>
          <Text style={col.date}>{formatDate(view.openingDate)}</Text>
          <Text style={col.description}>Saldo anterior</Text>
          <Text style={col.amount} />
          <Text style={[col.balance, pdfStyles.bold, { color: pdfColor.ink }]}>{formatBRL(view.openingBalance)}</Text>
        </View>

        {view.lines.map((statementLine, index) => {
          const text = statementLineText(statementLine)
          const sub = [text.contacts, text.bankDescription && `Banco: ${text.bankDescription}`].filter(Boolean).join("  ·  ")
          return (
            <View key={statementLine.id} wrap={false} style={[pdfStyles.row, index % 2 === 1 ? pdfStyles.zebra : {}]}>
              <Text style={col.date}>{formatDate(statementLine.date)}</Text>
              <View style={col.description}>
                <Text style={pdfStyles.title}>{text.title}</Text>
                {sub ? <Text style={pdfStyles.sub}>{sub}</Text> : null}
              </View>
              <Text
                style={[
                  col.amount,
                  pdfStyles.bold,
                  { color: statementLine.amount >= 0 ? pdfColor.positive : pdfColor.negative },
                ]}
              >
                {signedBRL(statementLine.amount)}
              </Text>
              <Text style={col.balance}>{formatBRL(statementLine.runningBalance)}</Text>
            </View>
          )
        })}

        {view.lines.length === 0 ? (
          <Text style={pdfStyles.empty}>
            {series === "entradas"
              ? "Nenhuma entrada neste mês."
              : series === "saidas"
                ? "Nenhuma saída neste mês."
                : "Nenhuma movimentação neste mês."}
          </Text>
        ) : series === "saldo" ? (
          <View style={pdfStyles.totalRow} wrap={false}>
            <Text style={col.date} />
            <Text style={col.description}>Saldo em {formatDate(monthEnd)}</Text>
            <Text style={col.amount}>{signedBRL(view.closingBalance - view.openingBalance)}</Text>
            <Text style={col.balance}>{formatBRL(view.closingBalance)}</Text>
          </View>
        ) : null}
      </View>
    </ReportDocument>
  )
}
