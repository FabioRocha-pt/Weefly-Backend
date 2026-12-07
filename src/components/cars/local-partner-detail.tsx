/**
 * WeeFly Pro · CAR1-00 · a ficha de um pedido de parceiro local, igual para o
 * agente de país e para o Admin WeeFly: os dados, o estado, os documentos e o
 * registo de cada decisão, com data e autor.
 */

import { LocalPartnerDocs, LocalPartnerStatusPill } from "@/components/cars/local-partners"
import { getBoI18n } from "@/i18n/bo-server"
import { LOCALE_TAGS } from "@/i18n/config"
import { BO_DEFAULT_TIME_ZONE } from "@/lib/bo-timezone"
import { getStoredBoTimeZone } from "@/lib/bo-timezone-server"
import { countryName } from "@/lib/countries"
import { listLocalPartnerDocuments, listLocalPartnerLog, type LocalPartnerRequest } from "@/lib/cars/local-partners"

export async function boDateTime(): Promise<(iso: string) => string> {
  const [{ locale }, zone] = await Promise.all([getBoI18n(), getStoredBoTimeZone()])
  const fmt = new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "short", timeStyle: "short", timeZone: zone ?? BO_DEFAULT_TIME_ZONE })
  return (iso: string) => fmt.format(new Date(iso))
}

export async function LocalPartnerDetail({ request, showCreator }: { request: LocalPartnerRequest; showCreator: boolean }) {
  const [{ t, locale }, when, documents, log] = await Promise.all([
    getBoI18n(),
    boDateTime(),
    listLocalPartnerDocuments(request.id),
    listLocalPartnerLog({ requestId: request.id }),
  ])
  const rows: [string, string][] = [
    [t("bo.localPartners.form.commercialName"), request.commercialName],
    [t("bo.localPartners.form.legalName"), request.legalName],
    [t("bo.localPartners.form.nif"), request.nif],
    [t("bo.localPartners.form.country"), countryName(request.country, LOCALE_TAGS[locale])],
    [t("bo.localPartners.form.city"), request.city],
    [t("bo.localPartners.form.address"), request.address],
    [t("bo.localPartners.form.contactName"), request.contactName],
    [t("bo.localPartners.form.contactEmail"), request.contactEmail],
    [t("bo.localPartners.form.contactPhone"), request.contactPhone],
    [t("bo.localPartners.form.product"), request.products.map((p) => t(`bo.localPartners.product.${p}`)).join(", ")],
    ...(request.notes ? ([[t("bo.localPartners.form.notes"), request.notes]] as [string, string][]) : []),
  ]
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <LocalPartnerStatusPill status={request.status} />
          <p className="text-sm text-slate-600">
            {t("bo.localPartners.detail.created", { when: when(request.createdAt) })}
            {showCreator ? ` · ${request.registeredByPartnerName ?? t("bo.localPartners.detail.byAdmin")} (${request.registeredByEmail})` : ""}
          </p>
        </div>
        {request.status === "rejected" && request.decisionNote && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" data-decision-note>
            <span className="font-semibold">{t("bo.localPartners.detail.rejectedReason")}</span> {request.decisionNote}
          </p>
        )}
        {request.status === "more_data" && request.decisionNote && (
          <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900" data-decision-note>
            <span className="font-semibold">{t("bo.localPartners.detail.moreDataAsked")}</span> {request.decisionNote}
          </p>
        )}
        {request.status === "approved" && (
          <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
            {t("bo.localPartners.detail.approvedWith", { products: (request.approvedProducts ?? []).map((p) => t(`bo.localPartners.product.${p}`)).join(", ") })}
          </p>
        )}
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{k}</dt>
              <dd className="break-words text-slate-900">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.form.documents")}</h2>
        <LocalPartnerDocs documents={documents.map((d) => ({ id: d.id, kind: d.kind, fileName: d.fileName }))} />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.log.title")}</h2>
        <ul className="divide-y divide-slate-100 text-sm" data-log>
          {log.map((entry) => (
            <li key={entry.id} className="py-2">
              <p className="text-slate-900">
                <span className="font-semibold">{t(`bo.localPartners.log.${entry.action}`)}</span> · {entry.actorEmail} · {when(entry.createdAt)}
              </p>
              {entry.note && <p className="text-slate-600">{entry.note}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
