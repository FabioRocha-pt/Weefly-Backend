import { NextResponse, type NextRequest } from "next/server"

import { getBoAccess } from "@/lib/bo-access"
import { getBoScope } from "@/lib/bo-scope"
import { partnerHasChannel } from "@/lib/channel-gate"
import { getEventForScope, listEventTickets } from "@/lib/events"
import { eventDatesLabel } from "@/lib/events-shared"
import { LOCALE_TAGS } from "@/i18n/config"
import { getBoI18n } from "@/i18n/bo-server"

/**
 * EVT-12 · "Exportar a lista de nomes (CSV e PDF) para o organizador conferir
 * à porta." `?format=csv` ou `?format=pdf`.
 *
 * As mesmas entradas do balcão — emitidas e levantadas —, por nome. A mesma
 * fronteira das páginas: a sessão, a empresa dela e o canal Eventos VIP.
 */

export const dynamic = "force-dynamic"

function csvCell(value: string): string {
  /* Um nome que comece por =, +, - ou @ não vira fórmula numa folha de cálculo. */
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const access = await getBoAccess()
  const tenant = access.ok ? access.identity.tenant : null
  if (!access.ok || !tenant || !(await partnerHasChannel(tenant.partnerId, "EVT"))) {
    return new NextResponse("Not found", { status: 404 })
  }
  const scope = await getBoScope()
  const found = await getEventForScope(scope, params.id)
  if (!found || !scope) return new NextResponse("Not found", { status: 404 })
  const { event } = found
  const { t, locale } = await getBoI18n()

  const tickets = (await listEventTickets(scope, event.id, { statuses: ["issued", "collected"] })).sort((a, b) =>
    (a.holderName ?? a.clientName ?? "").localeCompare(b.holderName ?? b.clientName ?? "", LOCALE_TAGS[locale])
  )
  const headers = {
    name: t("bo.events.export.name"),
    type: t("bo.events.export.type"),
    code: t("bo.events.export.code"),
    reference: t("bo.events.export.reference"),
    status: t("bo.events.export.status"),
  }
  const fileStem = `levantamentos-${event.slug}`

  if (request.nextUrl.searchParams.get("format") === "pdf") {
    const { buildPickupListPdf } = await import("@/lib/events-pdf")
    const bytes = await buildPickupListPdf({
      eventName: event.name,
      subtitle: [
        eventDatesLabel(event.startsOn, event.endsOn, LOCALE_TAGS[locale]),
        event.venueName,
        t("bo.events.export.count", { count: tickets.length }),
      ]
        .filter(Boolean)
        .join(" · "),
      headers,
      rows: tickets.map((ticket) => ({
        holderName: ticket.holderName ?? ticket.clientName,
        typeName: ticket.typeName,
        code: ticket.code,
        reference: ticket.reference,
        status: ticket.status,
      })),
      footer: t("bo.events.export.footer", {
        when: new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeStyle: "short" }).format(new Date()),
      }),
    })
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileStem}.pdf"`,
        "Cache-Control": "no-store",
      },
    })
  }

  const lines = [
    [headers.name, headers.type, headers.code, headers.reference, headers.status, t("bo.events.export.collectedAt"), t("bo.events.export.collectedBy")],
    ...tickets.map((ticket) => [
      ticket.holderName ?? ticket.clientName ?? "",
      ticket.typeName,
      ticket.code,
      ticket.reference ?? "",
      t(`bo.events.ticketStatus.${ticket.status}`),
      ticket.collectedAt ?? "",
      ticket.collectedByEmail ?? "",
    ]),
  ]
  /* BOM + ponto e vírgula: abre no Excel português com os acentos certos. */
  const body = `﻿${lines.map((line) => line.map(csvCell).join(";")).join("\r\n")}\r\n`
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileStem}.csv"`,
      "Cache-Control": "no-store",
    },
  })
}
