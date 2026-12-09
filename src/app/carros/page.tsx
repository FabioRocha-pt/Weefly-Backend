import type { Metadata } from "next"

import { CarFilterBar, CarGrid, CarHero, CarPublicMain, CarPublicShell, CarResultsHead, readCarSort, sortCars } from "@/components/cars/public"
import { listWeeflyCars } from "@/lib/cars/data"
import { getCarPublicI18n } from "@/lib/cars/i18n"
import { matchesCarFilters, readCarFilters } from "@/lib/cars/shared"
import { countryName } from "@/lib/countries"
import { LOCALE_TAGS } from "@/i18n/config"

/**
 * CAR1-06 · `pro.weefly.africa/carros`: os carros marcados "Na WeeFly" de
 * todas as empresas, menos as de teste (CAR1-07). Cada carro mostra o nome da
 * empresa e o botão de contacto abre o WhatsApp dela com a referência do carro.
 * Sem login.
 */

export const dynamic = "force-dynamic"

const WEEFLY_ORANGE = "#EE5128"

export function generateMetadata(): Metadata {
  const { t } = getCarPublicI18n()
  return { title: t("bo.cars.public.weeflyTitle"), description: t("bo.cars.public.weeflyIntro") }
}

export default async function WeeflyCarsPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const { t, locale } = getCarPublicI18n()
  const filters = readCarFilters(searchParams)
  const all = await listWeeflyCars()
  const sort = readCarSort(searchParams)
  const cars = sortCars(all.filter((c) => matchesCarFilters(c, filters)), sort)
  const tag = LOCALE_TAGS[locale]
  const countries = Array.from(new Set(all.map((c) => c.partnerCountry).filter((c): c is string => Boolean(c))))
    .map((iso) => ({ iso, name: countryName(iso, tag) }))
    .sort((a, b) => a.name.localeCompare(b.name, tag))
  const cities = Array.from(new Set(all.filter((c) => !filters.country || c.partnerCountry === filters.country).map((c) => c.shopRegion))).sort((a, b) =>
    a.localeCompare(b, tag)
  )
  return (
    <CarPublicShell brand={{ name: t("bo.cars.public.weeflyTitle"), logoUrl: null, color: WEEFLY_ORANGE, isTest: false, home: "/carros" }} locale={locale} t={t}>
      <CarPublicMain>
        <CarHero image={null} location={null} title={t("bo.cars.public.weeflyHeading")} intro={t("bo.cars.public.weeflyIntro")} />
        <CarFilterBar filters={filters} t={t} action="/carros" color={WEEFLY_ORANGE} sort={sort} countries={countries} cities={cities} />
        <CarResultsHead kicker={t("bo.cars.public.weeflyTitle")} count={cars.length} filters={filters} sort={sort} action="/carros" t={t} />
        <CarGrid cars={cars} t={t} locale={locale} hrefFor={(c) => `/carros/${c.id}`} showCompany />
      </CarPublicMain>
    </CarPublicShell>
  )
}
