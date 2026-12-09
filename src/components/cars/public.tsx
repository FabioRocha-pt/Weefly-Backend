/**
 * WeeFly Pro Cars · CAR1-05, CAR1-06 · as páginas públicas de carros.
 *
 * As mesmas peças servem a montra de uma empresa (`<nome>.weefly.africa`) e a
 * página `/carros` com os carros de todas: a moldura, a capa, os filtros (um
 * formulário GET, sem JavaScript), a grelha e a página de um carro. Sem login.
 * Pensado primeiro para 360 px.
 *
 * Desenho de 9 de dezembro (proposta "WeeFly Pro Carros"): barra branca, capa
 * com a fotografia da empresa, filtros sobre a capa, cartões com etiqueta de
 * categoria. A cor da empresa fica nos botões principais.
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

const WRAP = "mx-auto w-full max-w-[1120px] px-3.5 sm:px-6"
const PANEL = "rounded-[18px] border border-[#e1e5eb] bg-white"
const INK = "text-[#12161f]"
const MUTED = "text-[#515c6d]"

export interface ShellBrand {
  name: string
  logoUrl: string | null
  color: string
  /** CAR1-07 · a faixa "Empresa de demonstração". */
  isTest: boolean
  home: string
}

/** O estilo do botão principal: a cor da empresa, com o texto que se lê nela. */
function primaryStyle(color: string): React.CSSProperties {
  return { background: color, color: readableOn(color) }
}

export function CarPublicShell({ brand, locale, t, children }: { brand: ShellBrand; locale: BoLocale; t: Translator; children: React.ReactNode }) {
  return (
    <div className={`min-h-screen bg-[#f6f7fa] ${INK}`}>
      {brand.isTest && (
        <p className="bg-amber-100 px-3 py-2 text-center text-xs font-bold text-amber-900" data-demo-band>
          {t("bo.cars.public.demo")}
        </p>
      )}
      <header className="border-b border-[#e1e5eb] bg-white">
        <div className={`${WRAP} flex min-h-[62px] items-center justify-between gap-3 sm:min-h-[72px]`}>
          <a href={brand.home} className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={brand.logoUrl ?? "/brand/weefly-logo.svg"}
              alt={brand.logoUrl ? "" : "WeeFly"}
              className="h-10 w-auto max-w-[120px] shrink-0 object-contain sm:h-12"
            />
            <span className={`truncate border-l border-[#e1e5eb] pl-2.5 text-xs font-bold sm:pl-3 sm:text-sm ${MUTED}`}>{brand.name}</span>
          </a>
          <div className="flex shrink-0 items-center gap-3">
            <a href={`${brand.home}#frota`} className="hidden text-sm font-semibold hover:underline sm:inline">
              {t("bo.cars.public.seeFleet")}
            </a>
            <nav className="flex gap-0.5 rounded-[10px] border border-[#e1e5eb] p-0.5" aria-label={t("bo.cars.public.language")}>
              {LOCALES.map((l) => (
                <a
                  key={l}
                  href={`?lang=${l}`}
                  hrefLang={l}
                  aria-current={l === locale ? "true" : undefined}
                  className={`flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg px-2 text-xs font-bold uppercase ${
                    l === locale ? "bg-[#12161f] text-white" : MUTED
                  }`}
                >
                  {l}
                </a>
              ))}
            </nav>
          </div>
        </div>
      </header>
      {children}
      <footer className={`border-t border-[#e1e5eb] bg-white py-[18px] text-xs ${MUTED}`}>
        <p className={WRAP}>
          <strong className="font-bold">{brand.name}</strong>
          {brand.isTest ? ` · ${t("bo.cars.public.demo")}` : ""} · Powered by WeeFly
        </p>
      </footer>
    </div>
  )
}

/** A largura das páginas públicas de carros. */
export function CarPublicMain({ children }: { children: React.ReactNode }) {
  return <main className={`${WRAP} pb-10`}>{children}</main>
}

/**
 * A capa: a fotografia da montra (quando a empresa a carregou) por baixo de um
 * véu escuro, com o sítio, o título e uma linha de texto. Sem fotografia fica
 * só o fundo escuro.
 */
export function CarHero({ image, location, title, intro }: { image: string | null; location: string | null; title: string; intro: string }) {
  return (
    <section className="relative isolate mt-3.5 flex min-h-[300px] items-center overflow-hidden rounded-[17px] bg-[#263345] text-white sm:mt-6 sm:min-h-[346px] sm:rounded-3xl">
      {image && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={image} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" fetchPriority="high" decoding="async" />
      )}
      <div
        className="absolute inset-0 -z-10"
        style={{ background: "linear-gradient(90deg,#151b28f5 2%,#151b28df 25%,#151b2873 58%,#151b2814 100%)" }}
        aria-hidden="true"
      />
      <div className="max-w-[675px] px-5 pb-[70px] pt-8 sm:px-11 sm:pt-10">
        {location && (
          <span className="inline-flex items-center gap-2 rounded-lg bg-white/15 px-3 py-1.5 text-[13px] font-bold">
            <span className="h-2 w-2 rounded-full bg-[#ee5128]" aria-hidden="true" />
            {location}
          </span>
        )}
        <h1 className="mb-3 mt-4 text-[clamp(36px,6.1vw,64px)] font-extrabold leading-[1.06] tracking-[-0.05em]" style={{ overflowWrap: "anywhere" }}>
          {title}
        </h1>
        <p className="max-w-[430px] text-[15px] text-[#f7f7fa]">{intro}</p>
      </div>
    </section>
  )
}

const field = "w-full min-h-[44px] min-w-0 rounded-[10px] border border-[#ccd3de] bg-white px-2.5 py-2 text-sm"
const label = "mb-1.5 block text-[13px] font-bold"

export function CarFilterBar({
  filters,
  t,
  action,
  color,
  sort,
  countries,
  cities,
}: {
  filters: CarFilters
  t: Translator
  action: string
  /** A cor do botão: a da empresa. */
  color: string
  /** A ordem escolhida, para não se perder ao filtrar. */
  sort?: CarSort
  /** Só no `/carros`: país e cidade. */
  countries?: { iso: string; name: string }[]
  cities?: string[]
}) {
  const wide = Boolean(countries || cities)
  return (
    <form
      method="get"
      action={action}
      aria-label={t("bo.cars.public.filter.label")}
      className={`relative mx-2 -mt-10 grid grid-cols-2 items-end gap-2 rounded-[18px] border border-[#e1e5eb] bg-white p-3 shadow-[0_12px_30px_#151b2810] sm:mx-6 sm:gap-3 sm:p-[19px] ${
        wide ? "md:grid-cols-4 lg:grid-cols-7" : "md:grid-cols-[1fr_1fr_.7fr_1.15fr_auto]"
      }`}
    >
      {sort === "desc" && <input type="hidden" name="ordem" value="desc" />}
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
      <div className="col-span-2 md:col-span-1">
        <button type="submit" className="min-h-[44px] w-full rounded-[11px] px-4 text-sm font-extrabold hover:brightness-110" style={primaryStyle(color)}>
          {t("bo.cars.public.filter.apply")}
        </button>
      </div>
    </form>
  )
}

export type CarSort = "asc" | "desc"

export function readCarSort(params: Record<string, string | string[] | undefined>): CarSort {
  const v = params.ordem
  return (Array.isArray(v) ? v[0] : v) === "desc" ? "desc" : "asc"
}

export function sortCars(cars: PublicCar[], sort: CarSort): PublicCar[] {
  const direction = sort === "asc" ? 1 : -1
  return [...cars].sort((a, b) => direction * (a.priceDay - b.priceDay))
}

const FILTER_PARAMS: [keyof CarFilters, string][] = [
  ["country", "pais"],
  ["city", "cidade"],
  ["category", "categoria"],
  ["transmission", "transmissao"],
  ["seats", "lugares"],
  ["priceMax", "preco"],
]

function listHref(action: string, filters: CarFilters, sort: CarSort): string {
  const query = new URLSearchParams()
  for (const [key, param] of FILTER_PARAMS) if (filters[key]) query.set(param, filters[key])
  if (sort === "desc") query.set("ordem", "desc")
  const qs = query.toString()
  return `${action}${qs ? `?${qs}` : ""}#frota`
}

/** O cabeçalho da lista: de quem são os carros, quantos, limpar filtros e a ordem. */
export function CarResultsHead({
  kicker,
  count,
  filters,
  sort,
  action,
  t,
}: {
  kicker: string
  count: number
  filters: CarFilters
  sort: CarSort
  action: string
  t: Translator
}) {
  const filtered = FILTER_PARAMS.some(([key]) => Boolean(filters[key]))
  const sortLink = (value: CarSort, text: string) => (
    <a
      href={listHref(action, filters, value)}
      aria-current={sort === value ? "true" : undefined}
      className={`flex min-h-[36px] items-center rounded-lg px-2.5 text-[13px] font-bold ${sort === value ? "bg-[#12161f] text-white" : MUTED}`}
    >
      {text}
    </a>
  )
  return (
    <div id="frota" className="mb-4 flex scroll-mt-4 flex-col gap-1.5 pt-6 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pt-8">
      <div className="min-w-0">
        <p className="mb-0.5 text-[13px] font-extrabold text-[#bd3618]">{kicker}</p>
        <h2 className="text-[clamp(27px,4vw,40px)] font-extrabold leading-[1.13] tracking-[-0.05em]">{t("bo.cars.public.choose")}</h2>
        <p className={`mt-1.5 text-[13px] ${MUTED}`} role="status">
          {count === 1 ? t("bo.cars.public.countOne") : t("bo.cars.public.count", { n: count })}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {filtered && (
          <a href={`${action}${sort === "desc" ? "?ordem=desc" : ""}#frota`} className="flex min-h-[36px] items-center px-2 text-[13px] font-extrabold text-[#bd3618] hover:underline">
            {t("bo.cars.public.clear")}
          </a>
        )}
        <div className="flex items-center gap-1.5">
          <span className={`text-[13px] ${MUTED}`}>{t("bo.cars.public.sort")}</span>
          <div className="flex gap-0.5 rounded-[10px] border border-[#e1e5eb] bg-white p-0.5">
            {sortLink("asc", t("bo.cars.public.sortLow"))}
            {sortLink("desc", t("bo.cars.public.sortHigh"))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function CarGrid({ cars, t, locale, hrefFor, showCompany }: { cars: PublicCar[]; t: Translator; locale: BoLocale; hrefFor: (car: PublicCar) => string; showCompany: boolean }) {
  if (cars.length === 0) {
    return <p className={`rounded-[18px] border border-dashed border-[#c9d0db] bg-white p-7 text-center text-sm ${MUTED}`}>{t("bo.cars.public.empty")}</p>
  }
  return (
    <ul className="grid gap-3.5 sm:grid-cols-2 sm:gap-5" id="carros">
      {cars.map((car) => {
        const name = vehicleName(car)
        const chips = [
          t(`bo.cars.transmission.${car.transmission}`),
          t("bo.cars.public.seats", { n: car.seats }),
          t("bo.cars.public.bags", { n: car.bags }),
          showCompany ? `${car.partnerName} · ${car.shopRegion}` : car.shopRegion,
        ]
        return (
          <li key={car.id} className={`min-w-0 overflow-hidden ${PANEL}`} data-car={car.id}>
            <a href={hrefFor(car)} className="relative block bg-[#e5e7eb]" tabIndex={-1} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={car.photos[0]} alt="" className="block h-[clamp(190px,23vw,270px)] w-full object-cover" loading="lazy" decoding="async" />
              <span className={`absolute left-3.5 top-3.5 rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold shadow-[0_2px_6px_#0002] ${INK}`}>
                {t(`bo.cars.category.${car.category}`)}
              </span>
            </a>
            <div className="px-3.5 pb-4 pt-3.5 sm:px-5 sm:pb-[19px] sm:pt-[17px]">
              <p className="text-[25px] font-bold leading-tight tracking-[-0.04em]" style={{ overflowWrap: "anywhere" }}>{name}</p>
              <ul className="mb-3 mt-2.5 flex flex-wrap gap-2">
                {chips.map((chip) => (
                  <li key={chip} className={`rounded-[7px] bg-[#f6f7fa] px-2 py-1 text-xs ${MUTED}`}>{chip}</li>
                ))}
              </ul>
              <div className="flex items-center justify-between gap-2.5 border-t border-[#e1e5eb] pt-3">
                <span className="whitespace-nowrap text-[21px] font-extrabold tracking-[-0.03em]">
                  {formatMoney(car.priceDay, car.currency, LOCALE_TAGS[locale])}
                  <small className={`text-xs font-semibold tracking-normal ${MUTED}`}> {t("bo.cars.public.perDay")}</small>
                </span>
                <a
                  href={hrefFor(car)}
                  aria-label={`${t("bo.cars.public.details")} · ${name}`}
                  className="flex min-h-[44px] items-center rounded-[11px] border border-[#e1e5eb] bg-white px-4 text-sm font-extrabold hover:border-[#bd3618] hover:text-[#bd3618]"
                >
                  {t("bo.cars.public.details")}
                </a>
              </div>
            </div>
          </li>
        )
      })}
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
    <main className={`${WRAP} space-y-5 pb-10 pt-3`}>
      <a href={back} className="inline-flex min-h-[44px] items-center text-sm font-bold text-[#bd3618] hover:underline">← {t("bo.cars.public.back")}</a>
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-3">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={car.photos[0]} alt={name} className="aspect-[4/3] w-full rounded-[18px] bg-[#e5e7eb] object-cover" />
            <span className={`absolute left-3.5 top-3.5 rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold shadow-[0_2px_6px_#0002] ${INK}`}>
              {t(`bo.cars.category.${car.category}`)}
            </span>
          </div>
          {car.photos.length > 1 && (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {car.photos.slice(1).map((url) => (
                <li key={url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="aspect-[4/3] w-full rounded-[11px] bg-[#e5e7eb] object-cover" loading="lazy" />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-4 lg:col-span-2">
          <div>
            <h1 className="text-[clamp(27px,4vw,40px)] font-extrabold leading-[1.13] tracking-[-0.05em]" style={{ overflowWrap: "anywhere" }}>{name}</h1>
            {showCompany && <p className="mt-1 text-sm font-bold text-[#bd3618]" data-company>{car.partnerName}</p>}
            <p className="mt-2 text-[25px] font-extrabold tracking-[-0.03em]">
              {formatMoney(car.priceDay, car.currency, tag)}
              <small className={`text-sm font-semibold tracking-normal ${MUTED}`}> {t("bo.cars.public.perDay")}</small>
            </p>
          </div>
          <div className={`${PANEL} space-y-3 p-4 sm:p-5`}>
            <p className="text-sm font-bold">{t("bo.cars.public.onRequest")}</p>
            <CarContact
              whatsapp={whatsappNumber(car.whatsapp)}
              phone={car.phone}
              carName={name}
              reference={showCompany ? carReference(car.id) : null}
              labels={{
                from: t("bo.cars.public.pickupDate"),
                to: t("bo.cars.public.returnDate"),
                button: t("bo.cars.public.whatsapp"),
                call: t("bo.cars.public.call"),
                message: t("bo.cars.public.message"),
                messageNoDates: t("bo.cars.public.messageNoDates"),
                noContact: t("bo.cars.public.noContact"),
                dateOrder: t("bo.cars.public.dateOrder"),
              }}
            />
            {showCompany && <p className={`text-xs ${MUTED}`}>{t("bo.cars.public.reference", { ref: carReference(car.id) })}</p>}
          </div>
          <a href={share} target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center justify-center rounded-[11px] border border-[#e1e5eb] bg-white px-4 text-sm font-extrabold hover:border-[#bd3618] hover:text-[#bd3618]">
            {t("bo.cars.public.share")}
          </a>
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {[
          { title: t("bo.cars.public.specs"), list: rows },
          { title: t("bo.cars.public.conditions"), list: terms },
        ].map((block) => (
          <section key={block.title} className={`${PANEL} p-4 sm:p-5`}>
            <h2 className="mb-2 text-[19px] font-extrabold tracking-[-0.03em]">{block.title}</h2>
            <dl className="divide-y divide-[#e1e5eb] text-sm">
              {block.list.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2">
                  <dt className={MUTED}>{k}</dt>
                  <dd className="text-right font-bold">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </main>
  )
}
