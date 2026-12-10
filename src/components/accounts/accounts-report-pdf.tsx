// O PDF do relatório de contas, renderizado no servidor (react-pdf) pelas rotas
// reports/accounts/pdf e f/<token>/pdf (portal do favorecido). As contas que a
// tela mostra com os filtros do momento (situação, período, chips, busca), uma
// linha por conta, com o marcador e a observação. No padrão dos PDFs
// (components/pdf/), em paisagem: a tabela tem colunas demais para o retrato.
import { StyleSheet, Text, View } from "@react-pdf/renderer"

import { ReportDocument, ReportHeader, SubjectRow, SummaryPanel, TableHeader } from "@/components/pdf/report-parts"
import { pdfColor, pdfFont, pdfStyles } from "@/components/pdf/theme"
import { kindConfig } from "@/lib/accounts/labels"
import type { AccountsReport, ReportEntry } from "@/lib/accounts/report"
import { formatBRL, formatDate } from "@/lib/format"
import { markerPrintColor } from "@/lib/marker-colors"
import { formatBusinessDateTime } from "@/lib/today"

const styles = StyleSheet.create({
  marker: {
    alignSelf: "flex-start",
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    fontSize: 7,
    fontFamily: pdfFont.bold,
  },
})

const col = {
  due: { width: 72 },
  paidAt: { width: 72 },
  contact: { flex: 1.3, paddingRight: 8 },
  description: { flex: 2, paddingRight: 8 },
  marker: { width: 112, paddingRight: 6 },
  status: { width: 62 },
  amount: { width: 80, textAlign: "right" as const },
  value: { width: 84, textAlign: "right" as const },
}

const statusColor: Record<ReportEntry["status"], string> = {
  OVERDUE: pdfColor.negative,
  DUE_TODAY: pdfColor.warning,
  UPCOMING: pdfColor.soft,
  PAID: pdfColor.positive,
}

// Com o card Recebidos/Pagos, a última coluna é o que foi quitado; nos demais,
// o que ainda falta receber/pagar.
function showsSettled(report: AccountsReport): boolean {
  return report.status === "PAID" || report.view === "received"
}

function rowValue(item: ReportEntry, report: AccountsReport): number {
  if (showsSettled(report)) return Math.min(item.entry.settledAmount, item.entry.amount)
  return item.openAmount
}

function plural(count: number) {
  return count === 1 ? "1 conta" : `${count} contas`
}

function EntryRow({ item, index, report }: { item: ReportEntry; index: number; report: AccountsReport }) {
  const { entry } = item
  const showPaidAt = showsSettled(report)
  const marker = entry.marker ? markerPrintColor(entry.marker.color) : null
  const value = rowValue(item, report)
  return (
    <View wrap={false} style={[pdfStyles.row, index % 2 === 1 ? pdfStyles.zebra : {}]}>
      <Text style={col.due}>{formatDate(entry.dueDate)}</Text>
      {showPaidAt && <Text style={col.paidAt}>{entry.paidAt ? formatDate(entry.paidAt) : "—"}</Text>}
      <Text style={[col.contact, pdfStyles.title]}>{entry.contactName}</Text>
      <View style={col.description}>
        <View style={pdfStyles.titleLine}>
          <Text>{entry.description}</Text>
          {entry.installment ? <Text style={pdfStyles.tag}>Parcela {entry.installment}</Text> : null}
        </View>
        {entry.notes && (
          <Text style={pdfStyles.sub}>
            Obs.{entry.notesUpdatedAt ? ` ${formatDate(entry.notesUpdatedAt)}` : ""}: {entry.notes}
          </Text>
        )}
      </View>
      <View style={col.marker}>
        {entry.marker && marker && (
          <Text style={[styles.marker, { color: marker.text, backgroundColor: marker.background }]}>{entry.marker.name}</Text>
        )}
      </View>
      {report.status === null && (
        <Text style={[col.status, pdfStyles.bold, { color: statusColor[item.status] }]}>{item.statusLabel}</Text>
      )}
      <Text style={col.amount}>{formatBRL(entry.amount)}</Text>
      <Text style={[col.value, pdfStyles.bold]}>{value > 0 ? formatBRL(value) : "—"}</Text>
    </View>
  )
}

export function AccountsReportPdf({ report, generatedAt = new Date() }: { report: AccountsReport; generatedAt?: Date }) {
  const config = kindConfig[report.kind]
  const isPaid = showsSettled(report)
  const valueLabel = isPaid ? config.paidLabel : config.amountColumnLabel
  const count = report.entries.length
  const anySituation = report.status === null && report.statuses.length === 0
  const filters = [report.filtersLabel || null, anySituation ? "Situação: todas" : null].filter(Boolean).join(" · ")
  const totalValue = report.entries.reduce((sum, item) => sum + rowValue(item, report), 0)
  const totalAmount = report.entries.reduce((sum, item) => sum + item.entry.amount, 0)

  return (
    <ReportDocument
      title={`${report.title} — ${report.organizationName}`}
      organizationName={report.organizationName}
      reportName={report.subject ? `${report.title} de ${report.subject.value}` : report.title}
      orientation="landscape"
    >
      <ReportHeader
        organizationName={report.organizationName}
        organizationDocument={report.organizationDocument}
        kind={report.title}
        details={[
          { label: "Período", value: report.periodLabel },
          { label: "Gerado em", value: formatBusinessDateTime(generatedAt) },
        ]}
      />

      {report.subject ? <SubjectRow label={report.subject.label} value={report.subject.value} /> : null}
      {/* No portal o favorecido já é o assunto; os filtros entram só se houver outros. */}
      {!report.subject || filters !== "Situação: todas" ? (
        <SubjectRow label="Filtros" value={`${filters} · ${plural(count)}`} detail />
      ) : null}

      <SummaryPanel
        cells={[
          { label: "Vencidos", value: formatBRL(report.summary.overdue), color: pdfColor.negative },
          { label: "A vencer", value: formatBRL(report.summary.upcoming) },
          { label: config.summaryPaidLabel, value: formatBRL(report.summary.settled), color: pdfColor.positive },
          { label: "Em aberto", value: formatBRL(report.summary.open), highlight: true },
        ]}
      />

      <View style={pdfStyles.table}>
        <TableHeader>
          <Text style={col.due}>Vencimento</Text>
          {isPaid && <Text style={col.paidAt}>{config.paymentColumnLabel}</Text>}
          <Text style={col.contact}>{config.contactLabel}</Text>
          <Text style={col.description}>Descrição</Text>
          <Text style={col.marker}>Marcador</Text>
          {report.status === null && <Text style={col.status}>Situação</Text>}
          <Text style={col.amount}>Valor</Text>
          <Text style={col.value}>{valueLabel}</Text>
        </TableHeader>

        {count === 0 && <Text style={pdfStyles.empty}>Nenhuma conta com esses filtros.</Text>}

        {report.entries.map((item, index) => (
          <EntryRow key={item.entry.id} item={item} index={index} report={report} />
        ))}

        {count > 0 && (
          <View style={pdfStyles.totalRow} wrap={false}>
            <Text style={{ flex: 1 }}>Total · {plural(count)}</Text>
            <Text style={col.amount}>{formatBRL(totalAmount)}</Text>
            <Text style={col.value}>{formatBRL(totalValue)}</Text>
          </View>
        )}
      </View>
    </ReportDocument>
  )
}
