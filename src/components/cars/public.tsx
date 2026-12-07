/**
 * WeeFly Pro Cars · CAR1-05, CAR1-06 · as páginas públicas de carros.
 *
 * As mesmas peças servem a montra de uma empresa (`<nome>.weefly.africa`) e a
 * página `/carros` com os carros de todas: a moldura, os filtros (um
 * formulário GET, sem JavaScript), a grelha e a página de um carro. Sem login.
 * Pensado primeiro para 360 px.
 */

import { CarContact } from "@/components/cars/contact"
import { LOCALE_TAGS } from "@/i18n/config"
import type { BoLocale } from "@/i18n/bo"
import type { Translator } from "@/i18n/translate"
import {
  CAR_CATEGORIES,
  CAR_TRANSMISSIONS,
  carReference,
  formatMoney,
  readableOn,
  vehicleName,
  whatsappNumber,
  type CarFilters,
  type PublicCar,
} from "@/lib/cars/shared"

const LOCALES: BoLocale[] = ["pt", "en", "fr"]

export interface ShellBrand {
  name: string
  logoUrl: string | null
  color: string
  /** CAR1-07 · a faixa "Empresa de demonstração". */
  isTest: boolean
  home: string
}

export function CarPublicShell({ brand, locale, t, children }: { brand: ShellBrand; locale: BoLocale; t: Translator; children: React.ReactNode }) {
  const on = readableOn(brand.color)
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {brand.isTest && (
        <p className="bg-amber-100 px-3 py-2 text-center text-xs font-bold text-amber-900" data-demo-band>
          {t("bo.cars.public.demo")}
        </p>
      )}
      <header className="px-4 py-3" style={{ background: brand.color, color: on }}>
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <a href={brand.home} className="flex min-w-0 items-center gap-3">
            {brand.logoUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={brand.logoUrl} alt="" className="h-10 w-auto max-w-[130px] rounded bg-white/90 object-contain p-1" />
            )}
            <span className={`truncate text-lg font-bold ${brand.logoUrl ? "hidden sm:inline" : ""}`}>{brand.name}</span>
          </a>
          <nav className="flex shrink-0 gap-1 rounded-lg bg-white/90 p-1" aria-label={t("bo.cars.public.language")}>
            {LOCALES.map((l) => (
              <a
                key={l}
                href={`?lang=${l}`}
                hrefLang={l}
                aria-current={l === locale ? "true" : undefined}
                className={`flex min-h-[36px] min-w-[36px] items-center justify-center rounded px-2 text-xs font-bold uppercase ${
                  l === locale ? "bg-slate-900 text-white" : "text-slate-700"
                }`}
              >
                {l}
              </a>
            ))}
          </nav>
        </div>
      </header>
      {children}
      <footer className="border-t border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
        <p>© {brand.name}</p>
        <p className="mt-1">Powered by WeeFly</p>
      </footer>
    </div>
  )
}

const field = "w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
const label = "block text-xs font-semibold text-slate-600 mb-1"

export function CarFilterBar({
  filters,
  t,
  action,
  countries,
  cities,
}: {
  filters: CarFilters
  t: Translator
  action: string
  /** Só no `/carros`: país e cidade. */
  countries?: { iso: string; name: string }[]
  cities?: string[]
}) {
  return (
    <form method="get" action={action} className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4 lg:grid-cols-7">
      {countries && (
        <div>
          <label className={label} htmlFor="f-pais">{t("bo.cars.public.filter.country")}</label>
          <select id="f-pais" name="pais" className={field} defaultValue={filters.country}>
            <option value="">{t("bo.cars.common.all")}</option>
            {countries.map((c) => <option key={c.iso} value={c.iso}>{c.name}</option>)}
          </select>
        </div>
      )}
      {cities && (
        <div>
          <label className={label} htmlFor="f-cidade">{t("bo.cars.public.filter.city")}</label>
          <select id="f-cidade" name="cidade" className={field} defaultValue={filters.city}>
            <option value="">{t("bo.cars.common.all")}</option>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className={label} htmlFor="f-categoria">{t("bo.cars.public.filter.category")}</label>
        <select id="f-categoria" name="categoria" className={field} defaultValue={filters.category}>
          <option value="">{t("bo.cars.common.all")}</option>
          {CAR_CATEGORIES.map((c) => <option key={c} value={c}>{t(`bo.cars.category.${c}`)}</option>)}
        </select>
      </div>
      <div>
        <label className={label} htmlFor="f-transmissao">{t("bo.cars.public.filter.transmission")}</label>
        <select id="f-transmissao" name="transmissao" className={field} defaultValue={filters.transmission}>
          <option value="">{t("bo.cars.common.all")}</option>
          {CAR_TRANSMISSIONS.map((c) => <option key={c} value={c}>{t(`bo.cars.transmission.${c}`)}</option>)}
        </select>
      </div>
      <div>
        <label className={label} htmlFor="f-lugares">{t("bo.cars.public.filter.seats")}</label>
        <select id="f-lugares" name="lugares" className={field} defaultValue={filters.seats}>
          <option value="">{t("bo.cars.common.all")}</option>
          {[2, 4, 5, 7, 9].map((n) => <option key={n} value={n}>{n}+</option>)}
        </select>
      </div>
      <div>
        <label className={label} htmlFor="f-preco">{t("bo.cars.public.filter.price")}</label>
        <input id="f-preco" name="preco" className={field} inputMode="numeric" defaultValue={filters.priceMax} placeholder="—" />
      </div>
      <div className="col-span-2 flex items-end md:col-span-1">
        <button type="submit" className="min-h-[44px] w-full rounded-lg bg-slate-900 px-4 text-sm font-bold text-white">{t("bo.cars.public.filter.apply")}</button>
      </div>
    </form>
  )
}

export function CarGrid({ cars, t, locale, hrefFor, showCompany }: { cars: PublicCar[]; t: Translator; locale: BoLocale; hrefFor: (car: PublicCar) => string; showCompany: boolean }) {
  if (cars.length === 0) {
    return <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">{t("bo.cars.public.empty")}</p>
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" id="carros">
      {cars.map((car) => (
        <li key={car.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white" data-car={car.id}>
          <a href={hrefFor(car)} className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={car.photos[0]} alt={vehicleName(car)} className="aspect-[4/3] w-full object-cover" loading="lazy" />
            <div className="space-y-1 p-4">
              <p className="text-base font-bold text-slate-900">{vehicleName(car)}</p>
              <p className="text-sm text-slate-600">
                {t(`bo.cars.category.${car.category}`)} · {t(`bo.cars.transmission.${car.transmission}`)} · {t("bo.cars.public.seats", { n: car.seats })}
              </p>
              <p className="text-sm text-slate-600">
                {showCompany ? `${car.partnerName} · ` : ""}
                {car.shopRegion}
              </p>
              <p className="pt-1 text-lg font-extrabold text-slate-900">
                {formatMoney(car.priceDay, car.currency, LOCALE_TAGS[locale])}
                <span className="text-sm font-semibold text-slate-600"> {t("bo.cars.public.perDay")}</span>
              </p>
            </div>
          </a>
        </li>
      ))}
    </ul>
  )
}

export function CarDetail({
  car,
  t,
  locale,
  back,
  shareUrl,
  showCompany,
}: {
  car: PublicCar
  t: Translator
  locale: BoLocale
  back: string
  shareUrl: string
  /** No `/carros`: o nome da empresa e a referência do carro na mensagem (D-2). */
  showCompany: boolean
}) {
  const name = vehicleName(car)
  const tag = LOCALE_TAGS[locale]
  const rows: [string, string][] = [
    [t("bo.cars.public.spec.category"), t(`bo.cars.category.${car.category}`)],
    [t("bo.cars.public.spec.transmission"), t(`bo.cars.transmission.${car.transmission}`)],
    [t("bo.cars.public.spec.fuel"), t(`bo.cars.fuel.${car.fuel}`)],
    [t("bo.cars.public.spec.seats"), String(car.seats)],
    [t("bo.cars.public.spec.doors"), String(car.doors)],
    [t("bo.cars.public.spec.bags"), String(car.bags)],
    [t("bo.cars.public.spec.ac"), car.airConditioning ? t("bo.cars.common.yes") : t("bo.cars.common.no")],
    [t("bo.cars.public.spec.year"), String(car.year)],
    ...(car.color ? ([[t("bo.cars.public.spec.color"), car.color]] as [string, string][]) : []),
  ]
  const terms: [string, string][] = [
    [t("bo.cars.public.terms.minDays"), car.minDays === 1 ? t("bo.cars.public.day") : t("bo.cars.public.days", { n: car.minDays })],
    ...(car.deposit ? ([[t("bo.cars.public.terms.deposit"), formatMoney(car.deposit, car.currency, tag)]] as [string, string][]) : []),
    [t("bo.cars.public.terms.km"), car.kmUnlimited ? t("bo.cars.public.kmUnlimited") : t("bo.cars.public.kmPerDay", { n: car.kmPerDay ?? 0 })],
    [t("bo.cars.public.terms.age"), t("bo.cars.public.years", { n: car.minDriverAge })],
    [t("bo.cars.public.terms.pickup"), `${car.shopName} · ${car.shopRegion}${car.shopIsAirport ? ` · ${t("bo.cars.shops.airportTag")}` : ""}`],
  ]
  const share = `https://wa.me/?text=${encodeURIComponent(`${name} · ${formatMoney(car.priceDay, car.currency, tag)} ${t("bo.cars.public.perDay")} ${shareUrl}`)}`
  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
      <a href={back} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-slate-700 underline">← {t("bo.cars.public.back")}</a>
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={car.photos[0]} alt={name} className="aspect-[4/3] w-full rounded-xl object-cover" />
          {car.photos.length > 1 && (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {car.photos.slice(1).map((url) => (
                <li key={url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" loading="lazy" />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-4 lg:col-span-2">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">{name}</h1>
            {showCompany && <p className="text-sm font-semibold text-slate-700" data-company>{car.partnerName}</p>}
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              {formatMoney(car.priceDay, car.currency, tag)}
              <span className="text-sm font-semibold text-slate-600"> {t("bo.cars.public.perDay")}</span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <p className="text-sm font-bold text-slate-900">{t("bo.cars.public.onRequest")}</p>
            <CarContact
              whatsapp={whatsappNumber(car.whatsapp)}
              phone={car.phone}
              carName={name}
              reference={showCompany ? carReference(car.id) : null}
              labels={{
                from: t("bo.cars.public.from"),
                to: t("bo.cars.public.to"),
                button: t("bo.cars.public.whatsapp"),
                call: t("bo.cars.public.call"),
                message: t("bo.cars.public.message"),
                messageNoDates: t("bo.cars.public.messageNoDates"),
                noContact: t("bo.cars.public.noContact"),
              }}
            />
            {showCompany && <p className="text-xs text-slate-500">{t("bo.cars.public.reference", { ref: carReference(car.id) })}</p>}
          </div>
          <a href={share} target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800">
            {t("bo.cars.public.share")}
          </a>
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {[
          { title: t("bo.cars.public.specs"), list: rows },
          { title: t("bo.cars.public.conditions"), list: terms },
        ].map((block) => (
          <section key={block.title} className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-base font-bold text-slate-900">{block.title}</h2>
            <dl className="divide-y divide-slate-100 text-sm">
              {block.list.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2">
                  <dt className="text-slate-600">{k}</dt>
                  <dd className="text-right font-semibold text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </main>
  )
}
