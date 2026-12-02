import Link from "next/link"
import { notFound } from "next/navigation"

import { getBoAccess } from "@/lib/bo-access"
import { getBoScope } from "@/lib/bo-scope"
import { canManageEvents, listEvents } from "@/lib/events"
import { eventDatesLabel, eventDisplayStatus } from "@/lib/events-shared"
import { LOCALE_TAGS } from "@/i18n/config"
import { getBoI18n } from "@/i18n/bo-server"
import { EventStatusBadge } from "@/components/events/event-forms"

/**
 * EVT-01 · o menu Eventos VIP: a lista dos eventos da empresa e "Novo evento".
 */

export const dynamic = "force-dynamic"

export default async function EventosPage() {
  const access = await getBoAccess()
  if (!access.ok || !access.identity.tenant) notFound()
  const { t, locale } = await getBoI18n()
  const scope = await getBoScope()
  const events = await listEvents(scope)
  const canEdit = canManageEvents(access.identity)
  const tag = LOCALE_TAGS[locale]

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t("bo.events.list.title")}</h1>
          <p className="text-slate-500 mt-1">{t("bo.events.list.subtitle")}</p>
        </div>
        {canEdit && (
          <Link
            href="/agente/eventos/novo"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700"
          >
            {t("bo.events.list.new")}
          </Link>
        )}
      </div>

      {events.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-slate-500">
          {t("bo.events.list.empty")}
        </p>
      ) : (
        <ul className="space-y-3">
          {events.map(({ event, types }) => {
            const status = eventDisplayStatus(event, types)
            const selling = types.filter((type) => type.active)
            const available = selling.reduce((sum, type) => sum + type.available, 0)
            const capacity = selling.reduce((sum, type) => sum + type.capacity, 0)
            return (
              <li key={event.id}>
                <Link
                  href={`/agente/eventos/${event.id}`}
                  className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4 hover:border-orange-300"
                >
                  {event.coverSmall ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={event.coverSmall} alt="" className="hidden h-20 w-36 shrink-0 rounded-lg object-cover sm:block" />
                  ) : null}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900 break-words">{event.name}</span>
                      <EventStatusBadge status={status} label={t(`bo.events.status.${status}`)} />
                    </div>
                    <div className="text-sm text-slate-600">
                      {[eventDatesLabel(event.startsOn, event.endsOn, tag), event.city, event.airport]
                        .filter(Boolean)
                        .join(" · ") || t("bo.events.list.noDates")}
                    </div>
                    <div className="text-sm text-slate-500">
                      {selling.length === 0
                        ? t("bo.events.list.noTypes")
                        : t("bo.events.list.availability", { available, capacity })}
                    </div>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
