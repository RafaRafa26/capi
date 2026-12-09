// As peças do padrão de PDF (theme.ts), na ordem em que aparecem na folha:
// página com faixa e rodapé, cabeçalho, linha de assunto, painel de resumo e
// cabeçalho de tabela. Cada relatório monta o próprio miolo com elas.
import type { ComponentProps, ReactNode } from "react"
import { Document, Page, Text, View } from "@react-pdf/renderer"

import { formatDocument, onlyDigits } from "@/lib/document"
import { pdfStyles } from "./theme"

/**
 * A folha A4 do padrão: faixa roxa no topo e rodapé "Empresa · Relatório ·
 * gerado pelo Capi | pág. x/y", os dois repetidos em toda página.
 */
export function ReportDocument({
  title,
  organizationName,
  reportName,
  orientation = "portrait",
  children,
}: {
  /** Título do arquivo, que o leitor de PDF mostra na aba. */
  title: string
  organizationName: string
  /** O que vai no meio do rodapé: "Extrato de Fulano", "Contas a receber". */
  reportName: string
  orientation?: "portrait" | "landscape"
  children: ReactNode
}) {
  return (
    <Document title={title} language="pt-BR">
      <Page size="A4" orientation={orientation} style={pdfStyles.page}>
        <View style={pdfStyles.accent} fixed />
        {children}
        <View style={pdfStyles.footer} fixed>
          <Text>
            {organizationName} · {reportName} · gerado pelo Capi
          </Text>
          <Text render={({ pageNumber, totalPages }) => `pág. ${pageNumber}/${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
}

export interface HeaderDetail {
  label: string
  value: string
}

/** "CNPJ 12.345.678/0001-90" ou "CPF 123.456.789-09", com o rótulo em roxo. */
export function DocumentLine({ document }: { document: string }) {
  return (
    <Text style={pdfStyles.orgLine}>
      <Text style={pdfStyles.label}>{onlyDigits(document).length === 14 ? "CNPJ " : "CPF "}</Text>
      {formatDocument(document)}
    </Text>
  )
}

/**
 * Empresa e documento à esquerda; à direita o tipo do relatório em roxo,
 * caixa alta e espaçado, e embaixo os detalhes (Período, Gerado em, Nº).
 */
export function ReportHeader({
  organizationName,
  organizationDocument,
  kind,
  details,
}: {
  organizationName: string
  organizationDocument: string | null
  kind: string
  details: HeaderDetail[]
}) {
  return (
    <View style={pdfStyles.header}>
      <View style={pdfStyles.headerLeft}>
        <Text style={pdfStyles.orgName}>{organizationName}</Text>
        {organizationDocument ? <DocumentLine document={organizationDocument} /> : null}
      </View>
      <View style={pdfStyles.headerRight}>
        <Text style={pdfStyles.kind}>{kind}</Text>
        {details.map((detail) => (
          <Text key={detail.label} style={pdfStyles.kindSub}>
            <Text style={pdfStyles.label}>{detail.label} </Text>
            {detail.value}
          </Text>
        ))}
      </View>
    </View>
  )
}

/**
 * De quem ou do quê é o relatório, entre dois fios: "Favorecido Fulano",
 * "Conta Asaas". Com `detail`, o valor sai menor e em cinza — para uma lista
 * de filtros, que não é um nome.
 */
export function SubjectRow({ label, value, detail = false }: { label: string; value: string; detail?: boolean }) {
  return (
    <View style={pdfStyles.subjectRow}>
      <Text style={pdfStyles.subjectLabel}>{label}</Text>
      <Text style={detail ? pdfStyles.subjectDetail : pdfStyles.subjectValue}>{value}</Text>
    </View>
  )
}

export interface SummaryCell {
  label: string
  value: string
  color?: string
  /** O número que importa: maior e em roxo escuro. Em geral o último. */
  highlight?: boolean
}

/** O painel lilás com barra roxa à esquerda, de dois a quatro números. */
export function SummaryPanel({ cells, style }: { cells: SummaryCell[]; style?: ComponentProps<typeof View>["style"] }) {
  return (
    <View style={style ? [pdfStyles.panel, ...(Array.isArray(style) ? style : [style])] : pdfStyles.panel}>
      {cells.map((cell) => (
        <View key={cell.label} style={pdfStyles.panelCell}>
          <Text style={pdfStyles.panelLabel}>{cell.label}</Text>
          <Text
            style={
              cell.highlight
                ? pdfStyles.panelFinal
                : cell.color
                  ? [pdfStyles.panelValue, { color: cell.color }]
                  : pdfStyles.panelValue
            }
          >
            {cell.value}
          </Text>
        </View>
      ))}
    </View>
  )
}

/** O cabeçalho lilás da tabela, repetido no topo de cada página. */
export function TableHeader({ children }: { children: ReactNode }) {
  return (
    <View style={pdfStyles.columns} fixed>
      {children}
    </View>
  )
}
