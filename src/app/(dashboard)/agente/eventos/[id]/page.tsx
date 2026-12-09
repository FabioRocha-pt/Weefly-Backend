import Link from "next/link"
import { notFound } from "next/navigation"

import { getBoAccess } from "@/lib/bo-access"
import { getBoScope } from "@/lib/bo-scope"
import { canManageEvents, eventRevenue, getEventForScope, listEventPhotos, listEventTickets } from "@/lib/events"
import { eventDisplayStatus, todayIso } from "@/lib/events-shared"
import { CURRENCIES } from "@/lib/pc/catalog"
import { formatMoney } from "@/lib/proposal-math"
import { siteUrl } from "@/lib/site-url"
import { getBoI18n } from "@/i18n/bo-server"
import { CopyField } from "@/components/vip/vip-forms"
import {
  CoverForm,
  EventForm,
  EventStatusActions,
  EventStatusBadge,
  GalleryForm,
  PickupForm,
  PosterForm,
  TicketTypes,
} from "@/components/events/event-forms"

/**
 * EVT-01 a EVT-04 · EVT-13 · a página de um evento no back-office: o estado,
 * o link, os tipos de entrada com os contadores, o levantamento, a capa, os
 * dados e o valor bruto das entradas emitidas.
 */

export const dynamic = "force-dynamic"

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        {hint && <p className="text-sm text-slate-500 mt-0.5">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

export default async function EventoPage({ params }: { params: { id: string } }) {
  const access = await getBoAccess()
  if (!access.ok || !access.identity.tenant) notFound()
  const { t } = await getBoI18n()
  const scope = await getBoScope()
  const found = await getEventForScope(scope, params.id)
  if (!found || !scope) notFound()
  const { event, types } = found

  const canEdit = canManageEvents(access.identity) && event.partnerId === access.identity.tenant.partnerId
  const status = eventDisplayStatus(event, types)
  const closed = Boolean(event.endsOn && event.endsOn < todayIso())
  const tickets = await listEventTickets(scope, event.id, { statuses: ["issued", "collected"] })
  const revenue = eventRevenue(tickets)
  const photos = await listEventPhotos(scope.db, event.id)
  const collected = tickets.filter((ticket) => ticket.status === "collected").length
  const link = `${siteUrl()}/eventos/${event.slug}`

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <Link href="/agente/eventos" className="text-sm text-slate-500 hover:underline">
          ← {t("bo.events.list.title")}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-900 break-words">{event.name}</h1>
          <EventStatusBadge status={status} label={t(`bo.events.status.${status}`)} />
        </div>
        <p className="text-sm text-slate-500 mt-1">{t(`bo.events.statusHint.${status}`)}</p>
      </div>

      <Section title={t("bo.events.detail.status")}>
        {canEdit && <EventStatusActions id={event.id} status={event.status} closed={closed} />}
        {event.status === "draft" ? (
          <p className="text-sm text-slate-500">{t("bo.events.detail.linkDraft", { path: `/eventos/${event.slug}` })}</p>
        ) : (
          <CopyField value={link} label={t("bo.events.detail.link")} />
        )}
        <Link
          href={`/agente/eventos/${event.id}/levantamentos`}
          className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          {t("bo.events.detail.pickups", { collected, issued: tickets.length })}
        </Link>
      </Section>

      <Section title={t("bo.events.types.title")} hint={t("bo.events.types.hint")}>
        <TicketTypes eventId={event.id} types={types} currency={event.currency} canEdit={canEdit} />
      </Section>

      {/* EVT-13 · só informativo. */}
      <Section title={t("bo.events.revenue.title")} hint={t("bo.events.revenue.hint")}>
        {revenue.lines.length === 0 ? (
          <p className="text-sm text-slate-500">{t("bo.events.revenue.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">{t("bo.events.revenue.type")}</th>
                  <th className="py-2 pr-3 font-semibold text-right">{t("bo.events.revenue.count")}</th>
                  <th className="py-2 pr-3 font-semibold text-right">{t("bo.events.revenue.price")}</th>
                  <th className="py-2 font-semibold text-right">{t("bo.events.revenue.amount")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {revenue.lines.map((line) => (
                  <tr key={`${line.typeId}:${line.unitPrice}`}>
                    <td className="py-2 pr-3 text-slate-900">{line.name}</td>
                    <td className="py-2 pr-3 text-right">{line.count}</td>
                    <td className="py-2 pr-3 text-right whitespace-nowrap">{formatMoney(line.unitPrice, event.currency)}</td>
                    <td className="py-2 text-right whitespace-nowrap font-semibold">{formatMoney(line.amount, event.currency)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300">
                  <td className="py-2 pr-3 font-bold text-slate-900" colSpan={3}>
                    {t("bo.events.revenue.total")}
                  </td>
                  <td className="py-2 text-right whitespace-nowrap font-bold text-slate-900">
                    {formatMoney(revenue.total, event.currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Section>

      <Section title={t("bo.events.pickup.title")} hint={t("bo.events.pickup.hint")}>
        <PickupForm eventId={event.id} pickup={event.pickup} canEdit={canEdit} />
      </Section>

      <Section title={t("bo.events.cover.title")}>
        <CoverForm eventId={event.id} cover={event.coverLarge} canEdit={canEdit} />
      </Section>

      <Section title={t("bo.events.poster.title")} hint={t("bo.events.poster.intro")}>
        <PosterForm eventId={event.id} poster={event.posterUrl} canEdit={canEdit} />
      </Section>

      <Section title={t("bo.events.gallery.title")} hint={t("bo.events.gallery.intro")}>
        <GalleryForm eventId={event.id} photos={photos} canEdit={canEdit} />
      </Section>

      <Section title={t("bo.events.form.title")}>
        <EventForm event={event} currencies={CURRENCIES} canEdit={canEdit} />
      </Section>
    </div>
  )
}
