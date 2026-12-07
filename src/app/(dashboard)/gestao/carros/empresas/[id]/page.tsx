import Link from "next/link"
import { notFound } from "next/navigation"

import { boIdentity } from "@/lib/bo-access"
import { LOCALE_TAGS } from "@/i18n/config"
import { getBoI18n } from "@/i18n/bo-server"
import { getBoTimeZone } from "@/lib/bo-timezone-server"
import { carCompanyById, carCompanyUrl, listCarShops, listCarStaff } from "@/lib/cars/company"
import { isCarsMaster, listCarLog } from "@/lib/cars/requests"
import { CarCompanyAdminPanel } from "@/components/cars/admin"

/**
 * Cars A2/A13 · uma empresa no Admin: os dados do registo, o plano, a
 * suspensão, a equipa (para repor uma password) e o que foi acontecendo.
 */

export const dynamic = "force-dynamic"

export default async function AdminCarCompanyPage({ params }: { params: { id: string } }) {
  if (!isCarsMaster(await boIdentity())) notFound()
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound()
  const company = await carCompanyById(params.id)
  if (!company) notFound()

  const { t, locale } = await getBoI18n()
  const timeZone = await getBoTimeZone()
  const date = new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeStyle: "short", timeZone })
  const [staff, shops, log] = await Promise.all([listCarStaff(company.id), listCarShops(company.id), listCarLog({ companyId: company.id })])
  const url = carCompanyUrl(company.slug)
  const rows: [string, string | null][] = [
    [t("bo.cars.form.legalName"), company.legalName],
    [t("bo.cars.form.nif"), company.nif],
    [t("bo.cars.form.commercialRegistry"), company.commercialRegistry],
    [t("bo.cars.form.licenceNumber"), [company.licenceNumber, company.licenceValidUntil].filter(Boolean).join(" · ") || null],
    [t("bo.cars.form.address"), [company.address, company.city, company.region, company.country].filter(Boolean).join(", ") || null],
    [t("bo.cars.form.sectionContact"), [company.contactName, company.contactRole, company.contactEmail, company.contactPhone].filter(Boolean).join(" · ") || null],
    [t("bo.cars.common.shops"), shops.map((s) => s.name).join(", ") || null],
  ]

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <Link href="/gestao/carros" className="text-sm text-slate-500 hover:text-slate-800">
          ← {t("bo.cars.common.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">{company.commercialName}</h1>
        {url && (
          <p className="text-sm mt-1">
            <a className="text-orange-700 underline" href={url} target="_blank" rel="noopener noreferrer">
              {url.replace(/^https?:\/\//, "")}
            </a>
            <span className="text-slate-500"> · </span>
            <a className="text-orange-700 underline" href={`${url}/backoffice`} target="_blank" rel="noopener noreferrer">
              /backoffice
            </a>
          </p>
        )}
      </div>

      <dl className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-1 sm:grid-cols-[200px,1fr] gap-1 px-4 py-2">
            <dt className="text-slate-500">{label}</dt>
            <dd className="text-slate-900">{value ?? "—"}</dd>
          </div>
        ))}
      </dl>

      <CarCompanyAdminPanel
        company={{
          id: company.id,
          plan: company.plan,
          status: company.status,
          suspendReason: company.suspendReason,
          poweredByWeefly: company.poweredByWeefly,
        }}
        staff={staff}
      />

      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">{t("bo.cars.detail.history")}</h2>
        <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
          {log.map((entry) => (
            <li key={entry.id} className="px-4 py-2">
              <span className="font-medium text-slate-900">{t(`bo.cars.log.${entry.action}`)}</span>
              <span className="text-slate-500">
                {" "}· {entry.actorEmail} · {date.format(new Date(entry.createdAt))}
              </span>
              {entry.note && <p className="text-slate-600 whitespace-pre-line">{entry.note}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
