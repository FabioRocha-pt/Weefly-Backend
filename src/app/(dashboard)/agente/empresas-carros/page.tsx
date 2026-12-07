import Link from "next/link"
import { notFound } from "next/navigation"

import { boIdentity } from "@/lib/bo-access"
import { LOCALE_TAGS } from "@/i18n/config"
import { getBoI18n } from "@/i18n/bo-server"
import { getBoTimeZone } from "@/lib/bo-timezone-server"
import { carCompanyUrl } from "@/lib/cars/company"
import { listCarCompanies, listCarRequests, partnerMayRegisterCars } from "@/lib/cars/requests"
import { STATUS_TONE } from "@/components/cars/request-detail"

/**
 * Cars A1/A13 · "Empresas de carros" do parceiro de país: registar, e ver o
 * estado das que registou. Só existe para o parceiro a quem o Admin WeeFly
 * ligou a permissão; para os outros é 404 (A-T1).
 */

export const dynamic = "force-dynamic"

export default async function PartnerCarCompaniesPage() {
  const identity = await boIdentity()
  if (!identity?.tenant || !(await partnerMayRegisterCars(identity))) notFound()
  const partnerId = identity.tenant.partnerId

  const { t, locale } = await getBoI18n()
  const timeZone = await getBoTimeZone()
  const date = new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeZone })
  const [requests, companies] = await Promise.all([listCarRequests(partnerId), listCarCompanies(partnerId)])

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t("bo.cars.partner.title")}</h1>
          <p className="text-slate-500 mt-1">{t("bo.cars.partner.subtitle")}</p>
        </div>
        <Link
          href="/agente/empresas-carros/novo"
          className="inline-flex min-h-[44px] items-center rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700"
        >
          {t("bo.cars.partner.register")}
        </Link>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">{t("bo.cars.partner.requests")}</h2>
        {requests.length === 0 ? (
          <p className="text-sm text-slate-500">{t("bo.cars.partner.noRequests")}</p>
        ) : (
          <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
            {requests.map((r) => (
              <li key={r.id}>
                <Link href={`/agente/empresas-carros/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50">
                  <span>
                    <span className="font-medium text-slate-900">{r.commercialName}</span>
                    <span className="text-slate-500"> · {r.city} · {date.format(new Date(r.createdAt))}</span>
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[r.status]}`}>
                    {t(`bo.cars.status.${r.status}`)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {companies.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">{t("bo.cars.partner.companies")}</h2>
          <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
            {companies.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span>
                  <span className="font-medium text-slate-900">{c.commercialName}</span>
                  <span className="text-slate-500">
                    {" "}· {carCompanyUrl(c.slug).replace(/^https?:\/\//, "") || c.slug} · {t("bo.cars.common.shopsCount", { count: c.shops })}
                  </span>
                </span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${c.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>
                  {t(`bo.cars.companyStatus.${c.status}`)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
