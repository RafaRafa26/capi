// O recibo de um recebimento/pagamento (uma Settlement), renderizado no
// servidor (react-pdf) pela rota receipts/[id] — como o extrato do
// favorecido. O valor é o efetivamente movimentado (com juros e multa, menos
// desconto); o vínculo com o extrato bancário não sai aqui, é informação
// interna.
import { StyleSheet, Text, View } from "@react-pdf/renderer"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"

import { ReportDocument, ReportHeader, SubjectRow } from "@/components/pdf/report-parts"
import { pdfColor, pdfFont, pdfStyles } from "@/components/pdf/theme"
import { amountInWords } from "@/lib/amount-in-words"
import { formatDocument, onlyDigits } from "@/lib/document"
import { formatBRL, formatDate } from "@/lib/format"
import { formatBusinessDateTime } from "@/lib/today"
import { netSettledAmount } from "@/modules/settlements/domain"
import type { SettlementReceipt } from "@/modules/settlements/types"

// O recibo é um documento, não uma lista: a moldura é a do padrão de PDFs
// (components/pdf/), o miolo é texto corrido com o valor em destaque e a
// assinatura.
const styles = StyleSheet.create({
  amountPanel: {
    marginTop: 18,
    paddingVertical: 14,
    paddingHorizontal: 18,
    backgroundColor: pdfColor.lilac,
    borderLeftWidth: 3,
    borderLeftColor: pdfColor.purple,
  },
  amount: { fontSize: 26, fontFamily: pdfFont.bold, color: pdfColor.purpleDark, marginTop: 4 },
  body: { marginTop: 24, fontSize: 10.5, lineHeight: 1.6 },
  breakdown: { marginTop: 20, borderTopWidth: 0.75, borderTopColor: pdfColor.line, fontSize: 9.5 },
  breakdownTitle: { marginTop: 10, marginBottom: 4 },
  breakdownRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  breakdownTotal: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 5,
    marginTop: 3,
    borderTopWidth: 0.75,
    borderTopColor: pdfColor.line,
    fontFamily: pdfFont.bold,
  },
  place: { marginTop: 36, fontSize: 10.5 },
  signature: { marginTop: 56, width: 260 },
  signatureLine: { borderTopWidth: 0.75, borderTopColor: pdfColor.ink, marginBottom: 6 },
  signatureName: { fontFamily: pdfFont.bold, fontSize: 10 },
  signatureDocument: { fontSize: 9, color: pdfColor.soft, marginTop: 2 },
})

interface Party {
  name: string
  document: string | null
}

function documentLabel(document: string): string {
  return onlyDigits(document).length === 14 ? "CNPJ" : "CPF"
}

/** "CPF 000.000.000-00" — ou um espaço para preencher à mão, se não houver documento cadastrado. */
function documentText(party: Party): string {
  return party.document ? `${documentLabel(party.document)} ${formatDocument(party.document)}` : "CPF/CNPJ ____________________"
}

function longDate(date: Date): string {
  return format(date, "d 'de' MMMM 'de' yyyy", { locale: ptBR })
}

export function SettlementReceiptPdf({
  receipt,
  organization,
  generatedAt,
}: {
  receipt: SettlementReceipt
  organization: Party
  generatedAt: Date
}) {
  const isReceivable = receipt.entryType === "RECEIVABLE"
  const contact: Party = { name: receipt.contactName, document: receipt.contactDocument }
  // Num a receber a organização recebe do cliente e assina; num a pagar, quem
  // recebe — e assina — é o fornecedor.
  const payer = isReceivable ? contact : organization
  const payee = isReceivable ? organization : contact

  const total = netSettledAmount(receipt)
  const hasAdjustments = receipt.interest > 0 || receipt.fine > 0 || receipt.discount > 0
  // A rota sempre emite antes de renderizar, então o número já existe.
  const number = receipt.number ?? "—"

  return (
    <ReportDocument
      title={`Recibo ${number} - ${payer.name}`}
      organizationName={payee.name}
      reportName={`Recibo nº ${number}`}
    >
      <ReportHeader
        organizationName={payee.name}
        organizationDocument={payee.document}
        kind="Recibo"
        details={[
          { label: "Nº", value: number },
          { label: "Emitido em", value: formatBusinessDateTime(generatedAt) },
        ]}
      />

      <SubjectRow label="Pagador" value={payer.name} />

      <View style={styles.amountPanel}>
        <Text style={pdfStyles.panelLabel}>{isReceivable ? "Valor recebido" : "Valor pago"}</Text>
        <Text style={styles.amount}>{formatBRL(total)}</Text>
      </View>

      <Text style={styles.body}>
        Recebemos de <Text style={pdfStyles.bold}>{payer.name}</Text>, {documentText(payer)}, a quantia de{" "}
        <Text style={pdfStyles.bold}>{formatBRL(total)}</Text>
        {/* Um texto só: pedaços separados deixam o react-pdf quebrar a linha entre "(" e a palavra, com hífen. */}
        {` (${amountInWords(total)}), referente a `}
        <Text style={pdfStyles.bold}>{receipt.entryDescription}</Text>
        {receipt.installment && (
          <>
            , parcela <Text style={pdfStyles.bold}>{receipt.installment}</Text>
          </>
        )}
        , com vencimento em <Text style={pdfStyles.bold}>{formatDate(receipt.entryDueDate)}</Text>, pago em{" "}
        <Text style={pdfStyles.bold}>{formatDate(receipt.settledAt)}</Text>. Pelo que damos plena quitação deste valor.
      </Text>

      {hasAdjustments && (
        <View style={styles.breakdown} wrap={false}>
          <Text style={[pdfStyles.panelLabel, styles.breakdownTitle]}>Composição do valor</Text>
          <View style={styles.breakdownRow}>
            <Text>Valor original</Text>
            <Text>{formatBRL(receipt.settledAmount)}</Text>
          </View>
          {receipt.interest + receipt.fine > 0 && (
            <View style={styles.breakdownRow}>
              <Text>Juros e Multa</Text>
              <Text>+ {formatBRL(receipt.interest + receipt.fine)}</Text>
            </View>
          )}
          {receipt.discount > 0 && (
            <View style={styles.breakdownRow}>
              <Text>Desconto</Text>
              <Text>- {formatBRL(receipt.discount)}</Text>
            </View>
          )}
          <View style={styles.breakdownTotal}>
            <Text>Total</Text>
            <Text>{formatBRL(total)}</Text>
          </View>
        </View>
      )}

      <Text style={styles.place}>____________________________, {longDate(receipt.settledAt)}.</Text>

      <View style={styles.signature} wrap={false}>
        <View style={styles.signatureLine} />
        <Text style={styles.signatureName}>{payee.name}</Text>
        <Text style={styles.signatureDocument}>{documentText(payee)}</Text>
      </View>
    </ReportDocument>
  )
}
