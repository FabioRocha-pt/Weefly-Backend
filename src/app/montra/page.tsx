import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { hostCarCompany, listCarShops } from "@/lib/cars/company"
import { getCarI18n } from "@/lib/cars/i18n"
import { readableOn } from "@/lib/cars/shared"

/**
 * WeeFly Pro Cars · A3 · a página pública de `<nome>.weefly.africa`.
 *
 * Nesta parte (A1 a A6) mostra só o que a secção Marca define: logótipo, capa,
 * cores, "Sobre nós", lojas, contactos e horário. É o que permite ver a marca
 * a mudar (A-T5). A lista de carros, os filtros e os botões por carro chegam
 * com a frota, na parte 2 (A9). Não é indexada.
 */

export const dynamic = "force-dynamic"

export async function generateMetadata(): Promise<Metadata> {
  const company = await hostCarCompany()
  if (!company) return { robots: { index: false, follow: false } }
  return {
    title: company.commercialName,
    description: company.about?.slice(0, 160) ?? undefined,
    robots: { index: false, follow: false },
    icons: company.iconUrl ? { icon: company.iconUrl } : undefined,
    openGraph: { title: company.commercialName, images: company.coverUrl ? [company.coverUrl] : undefined },
  }
}

export default async function CarStorefrontPage() {
  const company = await hostCarCompany()
  if (!company || company.status !== "active") notFound()
  const { t } = getCarI18n(company)
  const shops = (await listCarShops(company.id)).filter((s) => s.active)
  const onPrimary = readableOn(company.colorPrimary)
  const onSecondary = readableOn(company.colorSecondary)
  const whatsapp = company.publicWhatsapp?.replace(/\D/g, "")
  const socials = Object.entries(company.socials)

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {company.isDemo && (
        <p className="bg-amber-100 px-3 py-2 text-center text-xs font-semibold text-amber-900">{t("bo.cars.common.demo")}</p>
      )}
      <header className="px-4 py-3" style={{ background: company.colorPrimary, color: onPrimary }}>
        <div className="mx-auto flex max-w-4xl items-center gap-3">
          {company.logoUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={company.logoUrl} alt="" className="h-10 w-auto max-w-[140px] rounded bg-white/90 object-contain p-1" />
          )}
          <span className="text-lg font-bold">{company.commercialName}</span>
        </div>
      </header>

      {company.coverUrl && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={company.coverUrl} alt="" className="h-44 w-full object-cover sm:h-72" />
      )}

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-8">
        <section className="space-y-3">
          <h1 className="text-2xl font-bold" style={{ color: company.colorPrimary }}>
            {t("bo.cars.storefront.title", { company: company.commercialName })}
          </h1>
          {company.about && <p className="whitespace-pre-line text-slate-700">{company.about}</p>}
          <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">{t("bo.cars.storefront.fleetSoon")}</p>
          <div className="flex flex-wrap gap-2">
            {whatsapp && (
              <a
                href={`https://wa.me/${whatsapp}`}
                className="inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-semibold"
                style={{ background: company.colorSecondary, color: onSecondary }}
              >
                WhatsApp
              </a>
            )}
            {company.publicPhone && (
              <a
                href={`tel:${company.publicPhone}`}
                className="inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-semibold"
                style={{ background: company.colorPrimary, color: onPrimary }}
              >
                {t("bo.cars.storefront.call")}
              </a>
            )}
            {company.publicEmail && (
              <a href={`mailto:${company.publicEmail}`} className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold">
                {company.publicEmail}
              </a>
            )}
          </div>
        </section>

        {shops.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold">{t("bo.cars.nav.shops")}</h2>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {shops.map((shop) => (
                <li key={shop.id} className="rounded-xl border border-slate-200 p-4 text-sm">
                  <p className="font-semibold">{shop.name}</p>
                  <p className="text-slate-600">{[shop.address, shop.region].filter(Boolean).join(" · ")}</p>
                  {shop.phone && (
                    <a className="underline" style={{ color: company.colorSecondary }} href={`tel:${shop.phone}`}>
                      {shop.phone}
                    </a>
                  )}
                  {shop.openingHours && <p className="mt-1 whitespace-pre-line text-slate-500">{shop.openingHours}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {company.openingHours && (
          <section className="space-y-1">
            <h2 className="text-lg font-bold">{t("bo.cars.brand.hours")}</h2>
            <p className="whitespace-pre-line text-sm text-slate-700">{company.openingHours}</p>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
        {socials.length > 0 && (
          <p className="mb-2 flex flex-wrap justify-center gap-3">
            {socials.map(([key, url]) => (
              <a key={key} href={url} target="_blank" rel="noopener noreferrer" className="underline">
                {t(`bo.cars.brand.social.${key}`)}
              </a>
            ))}
          </p>
        )}
        <p>© {company.commercialName}</p>
        {company.poweredByWeefly && <p className="mt-1">Powered by WeeFly</p>}
      </footer>
    </div>
  )
}
