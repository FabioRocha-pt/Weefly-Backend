import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { CarFilterBar, CarGrid, CarHero, CarPublicMain, CarPublicShell, CarResultsHead, readCarSort, sortCars } from "@/components/cars/public"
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
  const sort = readCarSort(searchParams)
  const cars = sortCars(all.filter((c) => matchesCarFilters(c, { ...filters, country: "", city: "" })), sort)
  const regions = Array.from(new Set(all.map((c) => c.shopRegion))).slice(0, 3)
  return (
    <CarPublicShell
      brand={{ name: storefront.commercialName, logoUrl: storefront.logoUrl, color: storefront.colorPrimary, isTest: storefront.isTest, home: "/carros" }}
      locale={locale}
      t={t}
    >
      <CarPublicMain>
        <CarHero
          image={storefront.coverUrl}
          location={regions.length ? regions.join(" · ") : null}
          title={t("bo.cars.public.heroTitle")}
          intro={t("bo.cars.public.heroIntro")}
        />
        <CarFilterBar filters={filters} t={t} action="/carros" color={storefront.colorPrimary} sort={sort} />
        <CarResultsHead kicker={storefront.commercialName} count={cars.length} filters={{ ...filters, country: "", city: "" }} sort={sort} action="/carros" t={t} />
        <CarGrid cars={cars} t={t} locale={locale} hrefFor={(c) => `/carros/${c.id}`} showCompany={false} />
        {(storefront.about || storefront.openingHours || storefront.phone || storefront.email) && (
          <section className="mt-5 space-y-2 rounded-[18px] border border-[#e1e5eb] bg-white p-4 text-sm sm:p-5">
            <h2 className="text-[19px] font-extrabold tracking-[-0.03em]">{t("bo.cars.public.about")}</h2>
            {storefront.about && <p className="whitespace-pre-line">{storefront.about}</p>}
            <p className="text-[#515c6d]">{[storefront.openingHours, storefront.phone, storefront.email].filter(Boolean).join(" · ")}</p>
          </section>
        )}
      </CarPublicMain>
    </CarPublicShell>
  )
}
