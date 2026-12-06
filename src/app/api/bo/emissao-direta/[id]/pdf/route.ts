import { NextResponse, type NextRequest } from "next/server"

import { directIssueActor, loadDirectIssue, logDirectIssue, previewTicketData } from "@/lib/direct-issue"

/**
 * EMD-03 · EMD-05 · o PDF de uma emissão direta.
 *
 * Rascunho: a pré-visualização, composta pelo mesmo modelo da emissão normal
 * (`renderTicketPdf`) a partir do que está no formulário. Não fica guardada.
 *
 * Emitida: o documento que o cliente recebe, o que foi gerado e guardado ao
 * emitir (se faltar, gera-se agora a partir do pedido). Com `?download=1` sai
 * como anexo e fica registado que foi descarregado.
 */

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const actor = await directIssueActor()
  if (!actor) return NextResponse.json({ ok: false }, { status: 403 })
  const issue = await loadDirectIssue(actor, params.id)
  if (!issue) return NextResponse.json({ ok: false }, { status: 404 })

  const download = request.nextUrl.searchParams.get("download") === "1"
  let bytes: Uint8Array
  let fileName: string

  if (issue.status === "issued" && issue.caseId) {
    const { loadTicketDocument } = await import("@/lib/tickets/store")
    let stored = await loadTicketDocument(issue.caseId, null)
    if (!stored) {
      const { generateTicketDocuments } = await import("@/lib/tickets/generate")
      const generated = await generateTicketDocuments({ caseId: issue.caseId, generatedBy: actor.identity.userId })
      if (!generated.ok) {
        console.error("[direct-issue] PDF não gerado:", issue.reference, generated.reason)
        return NextResponse.json({ ok: false, reason: generated.reason }, { status: 500 })
      }
      stored = await loadTicketDocument(issue.caseId, null)
    }
    if (!stored) return NextResponse.json({ ok: false }, { status: 500 })
    bytes = new Uint8Array(stored.bytes)
    fileName = stored.fileName
    if (download) await logDirectIssue(actor, { issueId: issue.id, action: "downloaded", detail: stored.documentNumber })
  } else {
    /* Rascunho (ou anulada, para consulta): composto na hora, nunca guardado. */
    if (!issue.payload.pnr || issue.payload.passengers.length === 0 || issue.payload.segments.length === 0) {
      return NextResponse.json({ ok: false, reason: "incomplete" }, { status: 422 })
    }
    try {
      const { renderTicketPdf } = await import("@/lib/tickets/pdf")
      bytes = await renderTicketPdf(await previewTicketData(issue))
    } catch (err) {
      console.error("[direct-issue] pré-visualização falhou:", err)
      return NextResponse.json({ ok: false }, { status: 500 })
    }
    fileName = `previa-${issue.payload.pnr}.pdf`
  }

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${fileName.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
      "cache-control": "private, no-store",
    },
  })
}
