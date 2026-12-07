import type { Metadata } from "next"

import { CarFilterBar, CarGrid, CarPublicShell } from "@/components/cars/public"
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

export function generateMetadata(): Metadata {
  const { t } = getCarPublicI18n()
  return { title: t("bo.cars.public.weeflyTitle"), description: t("bo.cars.public.weeflyIntro") }
}

export default async function WeeflyCarsPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const { t, locale } = getCarPublicI18n()
  const filters = readCarFilters(searchParams)
  const all = await listWeeflyCars()
  const cars = all.filter((c) => matchesCarFilters(c, filters))
  const tag = LOCALE_TAGS[locale]
  const countries = Array.from(new Set(all.map((c) => c.partnerCountry).filter((c): c is string => Boolean(c))))
    .map((iso) => ({ iso, name: countryName(iso, tag) }))
    .sort((a, b) => a.name.localeCompare(b.name, tag))
  const cities = Array.from(new Set(all.filter((c) => !filters.country || c.partnerCountry === filters.country).map((c) => c.shopRegion))).sort((a, b) =>
    a.localeCompare(b, tag)
  )
  return (
    <CarPublicShell brand={{ name: t("bo.cars.public.weeflyTitle"), logoUrl: null, color: "#0F172A", isTest: false, home: "/carros" }} locale={locale} t={t}>
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{t("bo.cars.public.weeflyHeading")}</h1>
          <p className="text-sm text-slate-600">{t("bo.cars.public.weeflyIntro")}</p>
        </div>
        <CarFilterBar filters={filters} t={t} action="/carros" countries={countries} cities={cities} />
        <p className="text-sm text-slate-600">{t("bo.cars.public.count", { n: cars.length })}</p>
        <CarGrid cars={cars} t={t} locale={locale} hrefFor={(c) => `/carros/${c.id}`} showCompany />
      </main>
    </CarPublicShell>
  )
}
