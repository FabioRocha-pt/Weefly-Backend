import Link from "next/link"
import { notFound } from "next/navigation"

import { LocalPartnerStatusPill } from "@/components/cars/local-partners"
import { boDateTime } from "@/components/cars/local-partner-detail"
import { getBoI18n } from "@/i18n/bo-server"
import { LOCALE_TAGS } from "@/i18n/config"
import { weeflyAdmin } from "@/lib/cars/access"
import { listCountryCompanies, listLocalPartnerRequests, type CountryCompany, type LocalPartnerRequest } from "@/lib/cars/local-partners"
import { countryName } from "@/lib/countries"

export const dynamic = "force-dynamic"

/**
 * CAR1-00 · o lado do Admin WeeFly: os pedidos por aprovar, por país e com
 * quem os criou; e a vista por país, com o agente de país e os parceiros
 * locais dele, o estado e os produtos de cada um.
 */
export default async function AdminLocalPartnersPage() {
  if (!(await weeflyAdmin())) notFound()
  const [{ t, locale }, when, requests, companies] = await Promise.all([
    getBoI18n(),
    boDateTime(),
    listLocalPartnerRequests({ kind: "all" }),
    listCountryCompanies(),
  ])
  const tag = LOCALE_TAGS[locale]
  const name = (iso: string | null) => (iso ? countryName(iso, tag) : t("bo.localPartners.admin.noCountry"))
  const open = requests.filter((r) => r.status === "pending" || r.status === "more_data")
  const closed = requests.filter((r) => r.status === "approved" || r.status === "rejected")
  const group = <T,>(list: T[], key: (item: T) => string | null) => {
    const map = new Map<string, T[]>()
    for (const item of list) {
      const k = key(item) ?? ""
      map.set(k, [...(map.get(k) ?? []), item])
    }
    return Array.from(map.entries()).sort((a, b) => name(a[0] || null).localeCompare(name(b[0] || null), tag))
  }
  const row = (r: LocalPartnerRequest) => (
    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link href={`/gestao/parceiros-locais/${r.id}`} className="font-semibold text-slate-900 hover:underline break-words">{r.commercialName}</Link>
        <p className="text-sm text-slate-600 break-words">
          {r.city} · {r.products.map((p) => t(`bo.localPartners.product.${p}`)).join(", ")} · {t("bo.localPartners.admin.createdBy", { who: r.registeredByPartnerName ?? t("bo.localPartners.detail.byAdmin"), email: r.registeredByEmail })} · {when(r.createdAt)}
        </p>
      </div>
      <LocalPartnerStatusPill status={r.status} />
    </li>
  )
  const company = (c: CountryCompany, all: CountryCompany[]) => (
    <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link href={`/gestao/parceiros-locais/empresa/${c.id}`} className="font-semibold text-slate-900 hover:underline break-words">{c.name}</Link>
        <p className="text-sm text-slate-600 break-words">
          {c.isOperator ? t("bo.localPartners.admin.kind.operator") : c.local ? t("bo.localPartners.admin.kind.local") : t("bo.localPartners.admin.kind.agent")}
          {c.local ? ` · ${t("bo.localPartners.admin.createdBy", { who: all.find((p) => p.id === c.createdByPartner)?.name ?? t("bo.localPartners.detail.byAdmin"), email: c.createdByEmail ?? "" })}` : ""}
          {c.isTest ? ` · ${t("bo.localPartners.test.tag")}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {c.products.map((p) => (
          <span key={p} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{t(`bo.localPartners.product.${p}`)}</span>
        ))}
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${c.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
          {t(`bo.localPartners.admin.status.${c.status === "active" ? "active" : "suspended"}`)}
        </span>
      </div>
    </li>
  )
  const card = "rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t("bo.localPartners.title")}</h1>
          <p className="text-sm text-slate-600">{t("bo.localPartners.adminIntro")}</p>
        </div>
        <Link href="/gestao/parceiros-locais/novo" className="inline-flex min-h-[44px] items-center rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700">
          {t("bo.localPartners.create")}
        </Link>
      </header>

      <section className={card} id="por-aprovar">
        <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.admin.toApprove", { n: open.length })}</h2>
        {open.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">{t("bo.localPartners.admin.nothingToApprove")}</p>
        ) : (
          group(open, (r) => r.country).map(([iso, list]) => (
            <div key={iso} className="mt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{name(iso || null)}</h3>
              <ul className="divide-y divide-slate-100">{list.map(row)}</ul>
            </div>
          ))
        )}
      </section>

      <section className={card} id="por-pais">
        <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.admin.byCountry")}</h2>
        <p className="text-sm text-slate-600">{t("bo.localPartners.admin.byCountryHint")}</p>
        {group(companies, (c) => c.country).map(([iso, list]) => (
          <div key={iso} className="mt-3" data-country={iso}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{name(iso || null)}</h3>
            <ul className="divide-y divide-slate-100">
              {list
                .slice()
                .sort((a, b) => Number(a.local) - Number(b.local) || a.name.localeCompare(b.name, tag))
                .map((c) => company(c, companies))}
            </ul>
          </div>
        ))}
      </section>

      {closed.length > 0 && (
        <section className={card} id="decididos">
          <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.admin.decided")}</h2>
          <ul className="divide-y divide-slate-100">{closed.map(row)}</ul>
        </section>
      )}
    </div>
  )
}
