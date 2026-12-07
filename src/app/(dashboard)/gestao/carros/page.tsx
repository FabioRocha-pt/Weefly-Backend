import Link from "next/link"
import { notFound } from "next/navigation"

import { boIdentity } from "@/lib/bo-access"
import { LOCALE_TAGS } from "@/i18n/config"
import { getBoI18n } from "@/i18n/bo-server"
import { getBoTimeZone } from "@/lib/bo-timezone-server"
import { carCompanyUrl } from "@/lib/cars/company"
import { isCarsMaster, listCarCompanies, listCarRegistrarPartners, listCarRequests } from "@/lib/cars/requests"
import { CarRegistrarToggles } from "@/components/cars/admin"
import { STATUS_TONE } from "@/components/cars/request-detail"

/**
 * Cars A1/A2/A13 · Admin → Carros: os registos por decidir, as empresas por
 * país com estado e plano, e a que parceiros de país se liga "Empresas de
 * carros". Só o Admin WeeFly.
 */

export const dynamic = "force-dynamic"

export default async function AdminCarsPage() {
  const identity = await boIdentity()
  if (!isCarsMaster(identity)) notFound()

  const { t, locale } = await getBoI18n()
  const timeZone = await getBoTimeZone()
  const date = new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeZone })
  const [requests, companies, partners] = await Promise.all([
    listCarRequests(null),
    listCarCompanies(null),
    listCarRegistrarPartners(),
  ])
  const open = requests.filter((r) => r.status === "pending" || r.status === "more_docs")
  const closed = requests.filter((r) => r.status === "approved" || r.status === "rejected")
  const byCountry = new Map<string, typeof companies>()
  for (const c of companies) {
    const key = c.country ?? "—"
    byCountry.set(key, [...(byCountry.get(key) ?? []), c])
  }
  const regions = new Intl.DisplayNames([LOCALE_TAGS[locale]], { type: "region" })
  const countryLabel = (iso: string) => {
    try {
      return iso.length === 2 ? regions.of(iso) ?? iso : iso
    } catch {
      return iso
    }
  }
  const h2 = "text-sm font-semibold uppercase tracking-wider text-slate-500"

  const requestList = (rows: typeof requests) => (
    <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={`/gestao/carros/pedidos/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50">
            <span>
              <span className="font-medium text-slate-900">{r.commercialName}</span>
              <span className="text-slate-500">
                {" "}· {countryLabel(r.country)} · {r.registeredByPartnerName ?? r.registeredByEmail} · {date.format(new Date(r.createdAt))}
              </span>
            </span>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[r.status]}`}>{t(`bo.cars.status.${r.status}`)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t("bo.cars.admin.title")}</h1>
          <p className="text-slate-500 mt-1">{t("bo.cars.admin.subtitle")}</p>
        </div>
        <Link
          href="/gestao/carros/novo"
          className="inline-flex min-h-[44px] items-center rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700"
        >
          {t("bo.cars.partner.register")}
        </Link>
      </div>

      <section className="space-y-2">
        <h2 className={h2}>{t("bo.cars.admin.pending", { count: open.length })}</h2>
        {open.length === 0 ? <p className="text-sm text-slate-500">{t("bo.cars.admin.noPending")}</p> : requestList(open)}
      </section>

      <section className="space-y-3">
        <h2 className={h2}>{t("bo.cars.admin.companies", { count: companies.length })}</h2>
        {companies.length === 0 && <p className="text-sm text-slate-500">{t("bo.cars.admin.noCompanies")}</p>}
        {Array.from(byCountry.entries()).map(([country, rows]) => (
          <div key={country} className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-700">
              {countryLabel(country)} · {rows.length}
            </h3>
            <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
              {rows.map((c) => (
                <li key={c.id}>
                  <Link href={`/gestao/carros/empresas/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50">
                    <span>
                      <span className="font-medium text-slate-900">{c.commercialName}</span>
                      <span className="text-slate-500">
                        {" "}· {carCompanyUrl(c.slug).replace(/^https?:\/\//, "") || c.slug} · {t(`bo.cars.plan.${c.plan ?? "none"}`)} ·{" "}
                        {t("bo.cars.common.shopsCount", { count: c.shops })} · {t("bo.cars.common.staffCount", { count: c.staff })}
                      </span>
                    </span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${c.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>
                      {t(`bo.cars.companyStatus.${c.status}`)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className={h2}>{t("bo.cars.registrar.title")}</h2>
        <p className="text-sm text-slate-500">{t("bo.cars.registrar.hint")}</p>
        <CarRegistrarToggles partners={partners} />
      </section>

      {closed.length > 0 && (
        <section className="space-y-2">
          <h2 className={h2}>{t("bo.cars.admin.decided")}</h2>
          {requestList(closed)}
        </section>
      )}
    </div>
  )
}
