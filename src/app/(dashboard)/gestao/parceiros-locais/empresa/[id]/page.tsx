import Link from "next/link"
import { notFound } from "next/navigation"

import { PartnerProducts } from "@/components/cars/local-partners"
import { boDateTime } from "@/components/cars/local-partner-detail"
import { getBoI18n } from "@/i18n/bo-server"
import { LOCALE_TAGS } from "@/i18n/config"
import { weeflyAdmin } from "@/lib/cars/access"
import { listLocalPartnerLog, loadCountryCompany } from "@/lib/cars/local-partners"
import { countryName } from "@/lib/countries"
import { partnerHostPreview } from "@/lib/site-url"

export const dynamic = "force-dynamic"

/**
 * CAR1-01 · a ficha de uma empresa no Admin: os produtos que pode vender,
 * ligar e desligar. Só o Admin WeeFly, e cada mudança fica registada.
 */
export default async function AdminCompanyProductsPage({ params }: { params: { id: string } }) {
  if (!(await weeflyAdmin())) notFound()
  const company = await loadCountryCompany(params.id)
  if (!company) notFound()
  const [{ t, locale }, when, log] = await Promise.all([getBoI18n(), boDateTime(), listLocalPartnerLog({ partnerId: company.id })])
  const names = (list: unknown) => (Array.isArray(list) && list.length ? list.map((p) => t(`bo.localPartners.product.${p}`)).join(", ") : "—")
  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header>
        <Link href="/gestao/parceiros-locais" className="text-sm font-semibold text-orange-700">← {t("bo.localPartners.title")}</Link>
        <h1 className="text-2xl font-bold text-slate-900 break-words">{company.name}</h1>
        <p className="text-sm text-slate-600 break-words">
          {company.country ? countryName(company.country, LOCALE_TAGS[locale]) : t("bo.localPartners.admin.noCountry")} ·{" "}
          {company.isOperator ? t("bo.localPartners.admin.kind.operator") : company.local ? t("bo.localPartners.admin.kind.local") : t("bo.localPartners.admin.kind.agent")} ·{" "}
          <span className="font-mono">{partnerHostPreview(company.slug) ?? company.slug}</span>
        </p>
      </header>
      <PartnerProducts partnerId={company.id} products={company.products} isTest={company.isTest} locked={company.isOperator} />
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.log.title")}</h2>
        {log.length === 0 ? (
          <p className="text-sm text-slate-500">{t("bo.localPartners.log.empty")}</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm" data-log>
            {log.map((entry) => (
              <li key={entry.id} className="py-2">
                <p className="text-slate-900">
                  <span className="font-semibold">{t(`bo.localPartners.log.${entry.action}`)}</span> · {entry.actorEmail} · {when(entry.createdAt)}
                </p>
                {entry.action === "products_changed" && entry.detail && (
                  <p className="text-slate-600">{names(entry.detail.before)} → {names(entry.detail.after)}</p>
                )}
                {entry.note && <p className="text-slate-600">{entry.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
