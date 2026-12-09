// O padrão visual de todos os PDFs do Capi, tirado do extrato do favorecido:
// faixa roxa no topo, cabeçalho em duas pontas, linha de assunto, painel lilás
// de resumo, tabela com cabeçalho lilás e linhas zebradas, rodapé fixo. Os
// relatórios montam a página com os componentes desta pasta; mudar algo aqui
// muda todos de uma vez. O Excel não segue este padrão.
import { Font, StyleSheet } from "@react-pdf/renderer"

import { capiHex, markerPrintHex, printNeutral } from "@/lib/print-palette"

// Sem hifenização: o react-pdf quebra em inglês e partia nomes próprios no meio.
Font.registerHyphenationCallback((word) => [word])

export const pdfColor = {
  ink: capiHex.black,
  purple: capiHex.purple,
  purpleDark: capiHex.purpleDark,
  lilac: capiHex.lilacLight,
  soft: printNeutral.soft,
  line: printNeutral.line,
  zebra: printNeutral.zebra,
  positive: "#15803d",
  negative: capiHex.red,
  warning: markerPrintHex.amber.text,
} as const

export const pdfFont = { regular: "Helvetica", bold: "Helvetica-Bold" } as const

/** Margem lateral da folha — a faixa e o rodapé usam a mesma. */
export const PAGE_MARGIN = 40

export const pdfStyles = StyleSheet.create({
  page: {
    paddingTop: 0,
    paddingBottom: 44,
    paddingHorizontal: PAGE_MARGIN,
    fontFamily: pdfFont.regular,
    fontSize: 9,
    color: pdfColor.ink,
  },
  accent: { height: 5, backgroundColor: pdfColor.purpleDark, marginHorizontal: -PAGE_MARGIN, marginBottom: 26 },

  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  headerLeft: { flex: 1, paddingRight: 16 },
  headerRight: { maxWidth: 260, alignItems: "flex-end" },
  orgName: { fontSize: 13, fontFamily: pdfFont.bold },
  orgLine: { fontSize: 8.5, color: pdfColor.soft, marginTop: 3 },
  label: { fontFamily: pdfFont.bold, color: pdfColor.purple },
  kind: {
    fontSize: 12,
    color: pdfColor.purple,
    fontFamily: pdfFont.bold,
    textTransform: "uppercase",
    letterSpacing: 2,
    textAlign: "right",
  },
  kindSub: { fontSize: 9, color: pdfColor.soft, marginTop: 3, textAlign: "right" },

  subjectRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 20,
    paddingVertical: 8,
    borderTopWidth: 0.75,
    borderTopColor: pdfColor.line,
    borderBottomWidth: 0.75,
    borderBottomColor: pdfColor.line,
    fontSize: 8.5,
  },
  subjectLabel: { fontFamily: pdfFont.bold, color: pdfColor.purple, width: 62, paddingTop: 3 },
  subjectValue: { flex: 1, fontSize: 12, fontFamily: pdfFont.bold },
  subjectDetail: { flex: 1, fontSize: 9, color: pdfColor.soft, paddingTop: 2 },

  panel: {
    flexDirection: "row",
    marginTop: 14,
    backgroundColor: pdfColor.lilac,
    borderLeftWidth: 3,
    borderLeftColor: pdfColor.purple,
  },
  panelCell: { flex: 1, paddingVertical: 11, paddingHorizontal: 14 },
  panelLabel: { fontSize: 7.5, color: pdfColor.soft, textTransform: "uppercase", letterSpacing: 0.8 },
  panelValue: { fontSize: 12, fontFamily: pdfFont.bold, marginTop: 4 },
  panelFinal: { fontSize: 15, fontFamily: pdfFont.bold, marginTop: 3, color: pdfColor.purpleDark },

  table: { marginTop: 18 },
  columns: {
    flexDirection: "row",
    paddingVertical: 7,
    paddingHorizontal: 8,
    backgroundColor: pdfColor.lilac,
    fontSize: 7.5,
    fontFamily: pdfFont.bold,
    color: pdfColor.purple,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderBottomWidth: 0.5,
    borderBottomColor: pdfColor.line,
  },
  zebra: { backgroundColor: pdfColor.zebra },
  mutedRow: { color: pdfColor.soft },
  totalRow: {
    flexDirection: "row",
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderTopColor: pdfColor.ink,
    backgroundColor: pdfColor.lilac,
    fontFamily: pdfFont.bold,
  },
  titleLine: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  title: { fontFamily: pdfFont.bold, fontSize: 9 },
  tag: {
    fontSize: 6.5,
    color: pdfColor.soft,
    borderWidth: 0.5,
    borderColor: pdfColor.line,
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 1,
    marginLeft: 5,
  },
  sub: { fontSize: 7.5, color: pdfColor.soft, marginTop: 2 },
  bold: { fontFamily: pdfFont.bold },
  empty: { marginTop: 24, textAlign: "center", color: pdfColor.soft },

  footer: {
    position: "absolute",
    bottom: 20,
    left: PAGE_MARGIN,
    right: PAGE_MARGIN,
    paddingTop: 6,
    borderTopWidth: 0.5,
    borderTopColor: pdfColor.line,
    fontSize: 7.5,
    color: pdfColor.soft,
    flexDirection: "row",
    justifyContent: "space-between",
  },
})
