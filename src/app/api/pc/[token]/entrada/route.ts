import { NextResponse } from "next/server"

import { createAdminClient } from "@/utils/supabase/admin"
import { getCaseEvent } from "@/lib/events"
import { buildEventTicketsPdf } from "@/lib/events-pdf"
import { caseClientLocale } from "@/lib/tickets/data"
import { DEFAULT_LOCALE, LOCALE_TAGS, isLocale } from "@/i18n/config"
import { getTranslator } from "@/i18n/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * AJ-3 · o PDF da entrada, na página do pedido.
 *
 *   GET /api/pc/<token>/entrada?ticket=<id>   uma entrada
 *   GET /api/pc/<token>/entrada               todas, num só PDF
 *
 * A credencial é o token do pedido, como no bilhete (`../ticket`): o caso
 * nunca vem do endereço, e um pedido cancelado ou de uma empresa suspensa não
 * resolve. "Antes da emissão, os botões não existem" — e o documento também
 * não: sem entradas emitidas (com código) a resposta é 404.
 *
 * `?lang=` escolhe a língua do PDF (a da app de quem descarrega); sem ele, a
 * do pedido.
 */
export async function GET(request: Request, { params }: { params: { token: string } }) {
  const url = new URL(request.url)
  const admin = createAdminClient()
  if (!admin) return NextResponse.json({ error: "serviço indisponível" }, { status: 503 })

  const { data } = await admin
    .from("booking_cases")
    .select("id, stage, organisation_id, partner:partners(status), trip_request:trip_requests(reference)")
    .eq("token", params.token)
    .maybeSingle()
  if (!data) return NextResponse.json({ error: "link inválido" }, { status: 404 })

  const row = data as unknown as {
    id: string
    stage: string
    organisation_id: string | null
    partner: { status: string } | { status: string }[] | null
    trip_request: { reference: string | null } | { reference: string | null }[] | null
  }
  const partner = Array.isArray(row.partner) ? row.partner[0] : row.partner
  const trip = Array.isArray(row.trip_request) ? row.trip_request[0] : row.trip_request
  if (row.stage === "cancelado" || partner?.status === "suspended" || row.organisation_id) {
    return NextResponse.json({ error: "link inválido" }, { status: 404 })
  }

  const ticketId = url.searchParams.get("ticket")
  if (ticketId && !/^[0-9a-f-]{36}$/i.test(ticketId)) {
    return NextResponse.json({ error: "entrada inválida" }, { status: 404 })
  }

  const event = await getCaseEvent(row.id, { withCodes: true })
  if (!event) return NextResponse.json({ error: "sem entradas" }, { status: 404 })

  const asked = url.searchParams.get("lang")
  const stored = await caseClientLocale(row.id)
  const locale = isLocale(asked) ? asked : isLocale(stored) ? stored : DEFAULT_LOCALE

  const file = await buildEventTicketsPdf({
    event,
    t: getTranslator(locale),
    localeTag: LOCALE_TAGS[locale] ?? LOCALE_TAGS[DEFAULT_LOCALE],
    reference: trip?.reference ?? null,
    ticketId,
  })
  if (!file) return NextResponse.json({ error: "sem entradas emitidas" }, { status: 404 })

  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${file.fileName}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  })
}
