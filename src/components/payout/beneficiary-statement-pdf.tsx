// O PDF do extrato do favorecido, renderizado no servidor (react-pdf) pela
// rota reports/beneficiary-statement/pdf — a prestação de contas que se manda
// para ele. É o modelo do padrão de PDFs (components/pdf/): os demais
// relatórios seguem o desenho deste. As linhas saem em ordem cronológica
// (mais antiga em cima), como num extrato bancário.
import { StyleSheet, Text, View } from "@react-pdf/renderer"
import { addDays, format, isSameMonth, isSameYear } from "date-fns"
import { ptBR } from "date-fns/locale"

import { ReportDocument, ReportHeader, SubjectRow, SummaryPanel, TableHeader } from "@/components/pdf/report-parts"
import { pdfColor, pdfStyles } from "@/components/pdf/theme"
import { formatBRL, formatDate } from "@/lib/format"
import { markerPrintHex } from "@/lib/print-palette"
import { formatBusinessDateTime } from "@/lib/today"
import type { StatementSlice } from "@/modules/payouts/statement"
import type { BeneficiaryStatement, BeneficiaryStatementLine } from "@/modules/payouts/types"

const scheduled = markerPrintHex.amber

// O que só este relatório tem: o repasse agendado, destacado em âmbar.
const styles = StyleSheet.create({
  tagScheduled: { color: scheduled.text, borderColor: scheduled.text },
})

const col = {
  date: { width: 62 },
  description: { flex: 1, paddingRight: 10 },
  amount: { width: 84, textAlign: "right" as const },
  balance: { width: 84, textAlign: "right" as const },
}

function signedBRL(amount: number): string {
  return `${amount < 0 ? "- " : "+ "}${formatBRL(Math.abs(amount))}`
}

/** "1 a 30 de novembro de 2026" no mesmo mês; "15/10/2026 a 14/11/2026" quando atravessa meses. */
function periodText(from: Date, to: Date): string {
  if (isSameMonth(from, to)) return `${format(from, "d")} a ${format(to, "d 'de' MMMM 'de' yyyy", { locale: ptBR })}`
  if (isSameYear(from, to)) {
    return `${format(from, "d 'de' MMMM", { locale: ptBR })} a ${format(to, "d 'de' MMMM 'de' yyyy", { locale: ptBR })}`
  }
  return `${formatDate(from)} a ${formatDate(to)}`
}

function isScheduled(entry: BeneficiaryStatementLine): boolean {
  return entry.kind === "DEBIT" && entry.status === "PENDING"
}

export function BeneficiaryStatementPdf({
  organizationName,
  organizationDocument,
  statement,
  slice,
  from,
  to,
  generatedAt,
}: {
  organizationName: string
  organizationDocument: string | null
  statement: BeneficiaryStatement
  slice: StatementSlice
  from: Date | null
  to: Date | null
  generatedAt: Date
}) {
  const { lines } = slice
  const title = `Extrato de ${statement.name}`

  // "Todo o período" não tem datas: usa as do primeiro e do último movimento,
  // para o cabeçalho e os rótulos dos saldos sempre dizerem de quando são.
  const periodFrom = from ?? lines[0]?.date ?? generatedAt
  const periodTo = to ?? lines.at(-1)?.date ?? generatedAt
  const openingDate = from ? addDays(from, -1) : null
  const openingLabel = openingDate ? `Saldo em ${format(openingDate, "dd/MM")}` : "Saldo inicial"

  return (
    <ReportDocument title={title} organizationName={organizationName} reportName={title}>
      <ReportHeader
        organizationName={organizationName}
        organizationDocument={organizationDocument}
        kind="Extrato do favorecido"
        details={[
          { label: "Período", value: periodText(periodFrom, periodTo) },
          { label: "Gerado em", value: formatBusinessDateTime(generatedAt) },
        ]}
      />

      {/* Linha só do favorecido: nome longo quebra em mais linhas sem cobrir nada. */}
      <SubjectRow label="Favorecido" value={statement.name} />

      <SummaryPanel
        cells={[
          { label: openingLabel, value: formatBRL(slice.openingBalance) },
          { label: "Recebimentos", value: formatBRL(slice.credits) },
          { label: "Repasses", value: formatBRL(slice.debits) },
          { label: "Saldo", value: formatBRL(slice.closingBalance), highlight: true },
        ]}
      />

      <View style={pdfStyles.table}>
        <TableHeader>
          <Text style={col.date}>Data</Text>
          <Text style={col.description}>Movimentação</Text>
          <Text style={col.amount}>Valor</Text>
          <Text style={col.balance}>Saldo</Text>
        </TableHeader>

        {/* Sem data inicial o extrato começa do zero: a linha não diria nada. */}
        {openingDate ? (
          <View style={[pdfStyles.row, pdfStyles.mutedRow]} wrap={false}>
            <Text style={col.date}>{formatDate(openingDate)}</Text>
            <Text style={col.description}>Saldo anterior</Text>
            <Text style={col.amount} />
            <Text style={[col.balance, pdfStyles.bold, { color: pdfColor.ink }]}>{formatBRL(slice.openingBalance)}</Text>
          </View>
        ) : null}

        {lines.map((entry, index) => {
          const pending = isScheduled(entry)
          const tag = entry.kind === "CREDIT" ? entry.installmentLabel : pending ? "Agendado" : null
          const sub =
            entry.kind === "CREDIT"
              ? [entry.description, `vencimento ${format(entry.dueDate, "dd/MM")}`].filter(Boolean).join(" · ")
              : entry.description
          return (
            <View
              key={entry.id}
              wrap={false}
              style={[
                pdfStyles.row,
                pending ? { backgroundColor: scheduled.background } : index % 2 === 1 ? pdfStyles.zebra : {},
              ]}
            >
              <Text style={col.date}>{formatDate(entry.date)}</Text>
              <View style={col.description}>
                <View style={pdfStyles.titleLine}>
                  <Text style={pdfStyles.title}>{entry.title}</Text>
                  {tag ? <Text style={[pdfStyles.tag, pending ? styles.tagScheduled : {}]}>{tag}</Text> : null}
                </View>
                {sub ? <Text style={pdfStyles.sub}>{sub}</Text> : null}
              </View>
              <Text
                style={[col.amount, pdfStyles.bold, { color: entry.amount >= 0 ? pdfColor.positive : pdfColor.negative }]}
              >
                {signedBRL(entry.amount)}
              </Text>
              <Text style={col.balance}>{formatBRL(entry.balance)}</Text>
            </View>
          )
        })}

        {lines.length === 0 ? (
          <Text style={pdfStyles.empty}>Nenhum movimento neste período.</Text>
        ) : (
          <View style={pdfStyles.totalRow} wrap={false}>
            <Text style={col.date} />
            <Text style={col.description}>Saldo em {formatDate(periodTo)}</Text>
            <Text style={col.amount}>{signedBRL(slice.closingBalance - slice.openingBalance)}</Text>
            <Text style={col.balance}>{formatBRL(slice.closingBalance)}</Text>
          </View>
        )}
      </View>
    </ReportDocument>
  )
}
