import { renderToBuffer } from "@react-pdf/renderer"
import type { NextRequest } from "next/server"

import { AccountsReportPdf } from "@/components/accounts/accounts-report-pdf"
import { reportFileName } from "@/lib/accounts/report"

import { loadPortalReport } from "../load-report"

export async function GET(request: NextRequest, { params }: RouteContext<"/f/[token]/pdf">) {
  const report = await loadPortalReport(request, (await params).token)
  if (report instanceof Response) return report

  const pdf = await renderToBuffer(<AccountsReportPdf report={report} />)
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      // inline: abre no visualizador do navegador — no celular, inclusive o do WhatsApp.
      "Content-Disposition": `inline; filename="${reportFileName(report, "pdf")}"`,
      "Cache-Control": "no-store",
    },
  })
}
