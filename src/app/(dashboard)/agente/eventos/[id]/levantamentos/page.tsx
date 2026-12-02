import Link from "next/link"
import { notFound } from "next/navigation"

import { getBoAccess } from "@/lib/bo-access"
import { getBoScope } from "@/lib/bo-scope"
import { getEventForScope, listEventTickets } from "@/lib/events"
import { getBoI18n } from "@/i18n/bo-server"
import { getBoTimeZone } from "@/lib/bo-timezone-server"
import { PickupDesk } from "@/components/events/pickup-desk"

/**
 * EVT-12 · Eventos VIP → evento → Levantamentos.
 *
 * Só as entradas emitidas e as já levantadas: uma entrada retida ou paga ainda
 * não tem QR (EVT-10 · primeiro o voo), e por isso ainda não se entrega.
 */

export const dynamic = "force-dynamic"

export default async function LevantamentosPage({ params }: { params: { id: string } }) {
  const access = await getBoAccess()
  if (!access.ok || !access.identity.tenant) notFound()
  const { t } = await getBoI18n()
  const scope = await getBoScope()
  const found = await getEventForScope(scope, params.id)
  if (!found || !scope) notFound()
  const { event } = found
  const tickets = await listEventTickets(scope, event.id, { statuses: ["issued", "collected"] })
  const timeZone = await getBoTimeZone()
  const exportBase = `/agente/eventos/${event.id}/levantamentos/export`
  const button =
    "inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <Link href={`/agente/eventos/${event.id}`} className="text-sm text-slate-500 hover:underline">
          ← {event.name}
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">{t("bo.events.desk.title")}</h1>
        <p className="text-slate-500 mt-1">{t("bo.events.desk.subtitle")}</p>
      </div>

      {/* "Exportar a lista de nomes (CSV e PDF) para o organizador conferir à porta." */}
      <div className="flex flex-wrap gap-2">
        <a href={`${exportBase}?format=csv`} className={button}>
          {t("bo.events.desk.exportCsv")}
        </a>
        <a href={`${exportBase}?format=pdf`} className={button}>
          {t("bo.events.desk.exportPdf")}
        </a>
      </div>

      <PickupDesk
        eventId={event.id}
        timeZone={timeZone}
        tickets={tickets.map((ticket) => ({
          id: ticket.id,
          code: ticket.code,
          status: ticket.status,
          typeName: ticket.typeName,
          holderName: ticket.holderName,
          clientName: ticket.clientName,
          reference: ticket.reference,
          collectedAt: ticket.collectedAt,
          collectedByEmail: ticket.collectedByEmail,
        }))}
      />
    </div>
  )
}
