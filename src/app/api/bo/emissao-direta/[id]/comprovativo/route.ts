import { NextResponse } from "next/server"

import { DIRECT_PROOF_BUCKET, directIssueActor, loadDirectIssue } from "@/lib/direct-issue"

/**
 * EMD-07 · o comprovativo de pagamento de uma emissão direta, para quem tem a
 * permissão. O ficheiro vive num bucket privado: só sai por aqui.
 */

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const TYPES: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg" }

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const actor = await directIssueActor()
  if (!actor) return NextResponse.json({ ok: false }, { status: 403 })
  const issue = await loadDirectIssue(actor, params.id)
  /* Emitida: o do registo. Rascunho: o que o formulário já carregou. */
  const path = issue?.paymentProofPath ?? issue?.payload.payment.proofPath ?? ""
  /* Só o que esta emissão guardou: o caminho vem da base, mas não se confia. */
  if (!issue || !path || !path.startsWith(`direct/${issue.id}/`)) {
    return NextResponse.json({ ok: false }, { status: 404 })
  }

  const file = await actor.admin.storage.from(DIRECT_PROOF_BUCKET).download(path)
  if (file.error || !file.data) return NextResponse.json({ ok: false }, { status: 404 })

  const ext = path.split(".").pop() ?? ""
  return new NextResponse(new Uint8Array(await file.data.arrayBuffer()), {
    headers: {
      "content-type": TYPES[ext] ?? "application/octet-stream",
      "content-disposition": `inline; filename="comprovativo-${issue.reference ?? issue.id}.${ext}"`,
      "cache-control": "private, no-store",
    },
  })
}
