import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { CarFilterBar, CarGrid, CarPublicShell } from "@/components/cars/public"
import { hostCarStorefront, listStorefrontCars } from "@/lib/cars/data"
import { getCarPublicI18n } from "@/lib/cars/i18n"
import { matchesCarFilters, readCarFilters } from "@/lib/cars/shared"

/**
 * CAR1-05 · a montra de uma empresa, em `<nome>.weefly.africa`: só os carros
 * dela marcados "Na minha montra". Sem login. O middleware traz para aqui o
 * `/carros` (e o `/` de uma empresa que só vende carros) desse endereço.
 */

export const dynamic = "force-dynamic"

export async function generateMetadata(): Promise<Metadata> {
  const storefront = await hostCarStorefront()
  if (!storefront) return {}
  return {
    title: storefront.commercialName,
    description: storefront.about?.slice(0, 160) ?? undefined,
    openGraph: { title: storefront.commercialName, images: storefront.coverUrl ? [storefront.coverUrl] : undefined },
    /* CAR1-07 · a montra de uma empresa de demonstração nunca se indexa. */
    ...(storefront.isTest ? { robots: { index: false, follow: false } } : {}),
  }
}

export default async function CarStorefrontPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const storefront = await hostCarStorefront()
  if (!storefront) notFound()
  const { t, locale } = getCarPublicI18n()
  const filters = readCarFilters(searchParams)
  const all = await listStorefrontCars(storefront.partnerId)
  const cars = all.filter((c) => matchesCarFilters(c, { ...filters, country: "", city: "" }))
  return (
    <CarPublicShell
      brand={{ name: storefront.commercialName, logoUrl: storefront.logoUrl, color: storefront.colorPrimary, isTest: storefront.isTest, home: "/carros" }}
      locale={locale}
      t={t}
    >
      {storefront.coverUrl && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={storefront.coverUrl} alt="" className="max-h-72 w-full object-cover" />
      )}
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        <h1 className="text-2xl font-extrabold text-slate-900 sm:hidden">{storefront.commercialName}</h1>
        {(storefront.about || storefront.openingHours || storefront.phone || storefront.email) && (
          <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 space-y-2">
            <h2 className="text-base font-bold text-slate-900">{t("bo.cars.public.about")}</h2>
            {storefront.about && <p className="whitespace-pre-line">{storefront.about}</p>}
            <p className="text-slate-600">{[storefront.openingHours, storefront.phone, storefront.email].filter(Boolean).join(" · ")}</p>
          </section>
        )}
        <CarFilterBar filters={filters} t={t} action="/carros" />
        <p className="text-sm text-slate-600">{t("bo.cars.public.count", { n: cars.length })}</p>
        <CarGrid cars={cars} t={t} locale={locale} hrefFor={(c) => `/carros/${c.id}`} showCompany={false} />
      </main>
    </CarPublicShell>
  )
}
