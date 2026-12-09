import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { PcBrandProvider, PcFab, PcFooter, PcTopbar, ToastHost } from "@/components/pc/chrome"
import { brandCssVars, toClientBrand } from "@/lib/brand"
import { loadEventPage } from "@/lib/events-public"
import { EventGallery, EventPosterButton } from "@/components/events/public-media"
import { eventAcceptsRequests, eventDatesLabel, pickupIsEmpty, pickupLines } from "@/lib/events-shared"
import { money } from "@/lib/pc/format"
import { absolute, pageMetadata, siteContext } from "@/lib/site-meta"
import { I18nProvider } from "@/i18n/provider"
import { getDictionary, getLocale, getTranslator } from "@/i18n/server"
import { DEFAULT_LOCALE, LOCALE_TAGS } from "@/i18n/config"

/**
 * EVT-05 · a página do evento: `/eventos/<slug>`.
 *
 * Abre sem login, na língua do browser, e cabe em 360 px. Desenho de 9 de
 * dezembro (proposta "WeeFly Eventos"): a capa ocupa o ecrã e prolonga-se por
 * baixo dos cartões; por cima dela o nome, o cartaz (a linha de artistas), as
 * datas, o local e a idade; por baixo a galeria, o texto do evento, a
 * programação, os acessos e, ao lado, as entradas com o preço e o botão
 * "Pedir pacote". Um tipo esgotado aparece riscado; um evento pausado,
 * esgotado ou encerrado abre na mesma, e diz porque não aceita pedidos.
 *
 * O cartaz e a galeria só aparecem quando o administrador os carregou.
 *
 * O endereço é relativo de propósito: hoje é `pro.weefly.africa/eventos/…`,
 * amanhã `weefly.africa/eventos/…`, e nada aqui fixa o domínio.
 */

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const site = await siteContext()
  const page = await loadEventPage(params.slug)
  if (!page) return pageMetadata(site, { customer: true })

  /* SEO-02 · a pré-visualização ao partilhar: a imagem, o nome e as datas do
     evento. */
  const locale = getLocale()
  const t = getTranslator(locale)
  const { event } = page
  const dates = eventDatesLabel(event.startsOn, event.endsOn, LOCALE_TAGS[locale])
  const title = [event.name, dates].filter(Boolean).join(" · ")
  const description = [
    [event.venueName, event.city].filter(Boolean).join(", "),
    t("events.page.tagline"),
  ]
    .filter(Boolean)
    .join(" · ")
  const base = pageMetadata(site, { path: `/eventos/${event.slug}`, title, description, customer: true })
  if (!event.coverLarge) return base
  const image = absolute(site.origin, event.coverLarge)
  return {
    ...base,
    openGraph: { ...base.openGraph, images: [{ url: image, width: 1200, height: 630, alt: event.name }] },
    twitter: { ...base.twitter, images: [image] },
  }
}

export default async function EventPublicPage({ params }: { params: { slug: string } }) {
  const page = await loadEventPage(params.slug)
  if (!page) notFound()
  const { event, types, photos, status } = page

  const locale = getLocale()
  const t = getTranslator(locale)
  const tag = LOCALE_TAGS[locale]
  const open = eventAcceptsRequests(status)
  const selling = types.filter((type) => type.available > 0)
  const from = (selling.length ? selling : types).reduce<number | null>(
    (min, type) => (min === null || type.price < min ? type.price : min),
    null
  )
  const dates = eventDatesLabel(event.startsOn, event.endsOn, tag)
  const cover = event.coverWide ?? event.coverLarge
  const venue = [event.venueName, event.city].filter(Boolean).join(" · ")
  /* Os telefones do levantamento são para quem já tem entrada: não vão para a página pública. */
  const pickup = pickupIsEmpty(event.pickup) ? [] : pickupLines({ pickup: { ...event.pickup, phones: [] } }, t, tag)
  const hasAccess = Boolean(event.venueName || event.venueAddress || event.venueMapUrl || pickup.length)
  const hasInfo = Boolean(event.description || event.programme || hasAccess)

  return (
    <I18nProvider
      locale={locale}
      dictionary={getDictionary(locale)}
      fallback={locale === DEFAULT_LOCALE ? undefined : getDictionary(DEFAULT_LOCALE)}
    >
      <PcBrandProvider brand={toClientBrand(page.brand)} cssVars={brandCssVars(page.brand)}>
        <ToastHost>
          <PcTopbar currency={event.currency} lang={locale} hideCurrency hideLang />
          <main className="isolate bg-[#eff3f7] text-[15px] leading-[1.6] text-[#141924]" data-event-page>
            <section
              className="relative grid min-h-[max(500px,calc(100svh-var(--topbar-h,64px)))] place-items-center text-center text-white sm:min-h-[max(560px,calc(100svh-var(--topbar-h,64px)))]"
              aria-labelledby="event-title"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[calc(100%+160px)] overflow-hidden bg-[#21132c] md:h-[calc(100%+205px)]" aria-hidden="true">
                {cover && (
                  <picture>
                    {event.coverWide && event.coverLarge && <source media="(max-width: 640px)" srcSet={event.coverLarge} />}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={cover} alt="" fetchPriority="high" decoding="async" className="block h-full w-full object-cover object-[center_45%]" />
                  </picture>
                )}
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg,#21132c13 1%,#21132c38 34%,#21132caa 58%,#493c54c7 68%,#a2a0b4d9 79%,#eff3f7 98%),radial-gradient(ellipse at 50% 44%,#21132cb0 0%,#21132c75 35%,#21132c00 74%)",
                  }}
                />
              </div>
              <div className="w-[min(920px,calc(100%-32px))] pb-[calc(34px+32px)] pt-[34px] sm:w-[min(920px,calc(100%-48px))] sm:pb-[calc(48px+64px)] sm:pt-12">
                <p className="m-0 inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.1em] text-[#ffe0d4]">
                  <span className="h-2 w-2 rounded-full bg-[#ee5128]" aria-hidden="true" />
                  {t("events.page.eyebrow")}
                </p>
                <h1
                  id="event-title"
                  className="mx-auto mb-[15px] mt-[11px] max-w-[810px] text-[clamp(37px,6vw,76px)] font-extrabold leading-[1.02] tracking-[-0.06em] text-white"
                  style={{ overflowWrap: "anywhere" }}
                >
                  {event.name}
                </h1>
                {event.lineup && (
                  <p className="mx-auto my-0 max-w-[640px] text-[clamp(15px,2vw,17px)] text-white" style={{ overflowWrap: "anywhere" }}>
                    {event.lineup}
                  </p>
                )}
                <ul className="mx-0 my-[17px] flex list-none flex-wrap justify-center gap-x-4 gap-y-2 p-0 text-[13px] font-bold">
                  {dates && (
                    <li className={FACT}>
                      {dates}
                      {event.doorsTime ? ` · ${t("events.page.doors", { time: event.doorsTime })}` : ""}
                    </li>
                  )}
                  {venue && <li className={FACT}>{venue}</li>}
                  {event.minAge !== null && (
                    <li className={FACT}>{event.minAge === 0 ? t("events.page.allAges") : t("events.page.minAgeChip", { age: event.minAge })}</li>
                  )}
                </ul>
                <div className="flex flex-wrap justify-center gap-[9px]">
                  {event.posterUrl && (
                    <EventPosterButton
                      poster={event.posterUrl}
                      className={`${BTN} bg-[#ee5128] text-[#151921]`}
                      labels={{
                        open: t("events.page.poster"),
                        title: t("events.page.posterTitle"),
                        alt: t("events.page.posterAlt", { name: event.name }),
                        close: t("events.page.close"),
                      }}
                    />
                  )}
                  <a href="#bilhetes" className={`${BTN} ${event.posterUrl ? GLASS : "bg-[#ee5128] text-[#151921]"}`}>
                    {t("events.page.seeTickets")}
                  </a>
                  {photos.length > 0 && (
                    <a href="#galeria" className={`${BTN} ${GLASS}`}>
                      {t("events.page.seeGallery")}
                    </a>
                  )}
                </div>
              </div>
            </section>

            <div className="relative mx-auto -mt-8 mb-9 grid w-[min(1180px,calc(100%-24px))] items-start gap-3 sm:-mt-11 sm:w-[min(1180px,calc(100%-56px))] sm:gap-5 lg:-mt-16 lg:grid-cols-[minmax(0,1.55fr)_minmax(310px,1fr)]">
              <div className="grid min-w-0 gap-3 sm:gap-[17px] max-lg:row-start-2">
                {photos.length > 0 && (
                  <section className={PANEL} id="galeria" aria-labelledby="gallery-title">
                    <div className="mb-3">
                      <h2 id="gallery-title" className={`${H2} mb-0`}>
                        {t("events.page.gallery")}
                      </h2>
                      <p className="m-0 text-[13px] text-[#526177]">
                        {photos.length === 1 ? t("events.page.photosOne") : t("events.page.photos", { n: photos.length })}
                      </p>
                    </div>
                    <EventGallery
                      photos={photos}
                      labels={{
                        title: t("events.page.gallery"),
                        close: t("events.page.close"),
                        prev: t("events.page.prev"),
                        next: t("events.page.next"),
                        photoN: t("events.page.photoN", { n: "{n}" }),
                        open: t("events.page.openPhoto", { title: "{title}" }),
                      }}
                    />
                  </section>
                )}

                {hasInfo && (
                  <section className={`${PANEL} grid gap-[15px]`} aria-labelledby="info-title">
                    <div>
                      <h2 id="info-title" className={H2}>
                        {t("events.page.about")}
                      </h2>
                      {event.description && <p className={BODY}>{event.description}</p>}
                    </div>
                    {event.programme && (
                      <section className={event.description ? SUB : ""}>
                        <h3 className={H3}>{t("events.page.programme")}</h3>
                        <p className={BODY}>{event.programme}</p>
                      </section>
                    )}
                    {hasAccess && (
                      <section className={event.description || event.programme ? SUB : ""}>
                        <h3 className={H3}>{t("events.page.access")}</h3>
                        {(event.venueName || event.venueAddress) && (
                          <p className={BODY}>
                            {[venue, event.venueAddress].filter(Boolean).join("\n")}
                          </p>
                        )}
                        {event.venueMapUrl && (
                          <a href={event.venueMapUrl} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex min-h-[32px] items-center text-sm font-bold text-[#aa321a] underline">
                            {t("events.page.map")}
                          </a>
                        )}
                        {pickup.length > 0 && (
                          <>
                            <p className="mb-0 mt-3 text-[13px] font-extrabold text-[#141924]">{t("events.page.pickup")}</p>
                            <p className={BODY}>{pickup.join("\n")}</p>
                          </>
                        )}
                      </section>
                    )}
                  </section>
                )}

                {event.refundPolicy && (
                  <section className={PANEL}>
                    <h3 className={H3}>{t("events.page.refund")}</h3>
                    <p className={`${BODY} text-[13.5px]`}>{event.refundPolicy}</p>
                  </section>
                )}
              </div>

              <section className={`${PANEL} scroll-mt-4 lg:sticky lg:top-[calc(var(--topbar-h,64px)+16px)]`} id="bilhetes" aria-labelledby="tickets-title">
                <p className="m-0 mb-1.5 text-xs font-extrabold uppercase tracking-[.1em] text-[#aa321a]">{t("events.page.eyebrow")}</p>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h2 id="tickets-title" className={H2}>
                    {t("events.page.tickets")}
                  </h2>
                  {from !== null && open && (
                    <span className="text-[13px] font-bold text-[#526177]">{t("events.page.from", { price: money(from, event.currency) })}</span>
                  )}
                </div>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {types.map((type) => {
                  const soldOut = type.available <= 0
                  return (
                    <li
                      key={type.id}
                      style={{
                        display: "flex",
                        alignItems: "baseline",
                        gap: 10,
                        padding: "11px 0",
                        borderBottom: "1px solid var(--line-soft, #EEF2F6)",
                      }}
                    >
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span
                          style={{
                            fontWeight: 700,
                            overflowWrap: "anywhere",
                            textDecoration: soldOut ? "line-through" : "none",
                            color: soldOut ? "var(--muted, #64748B)" : "inherit",
                          }}
                        >
                          {type.name}
                        </span>
                        {type.description && (
                          <span style={{ display: "block", fontSize: 13, color: "var(--muted, #64748B)", overflowWrap: "anywhere" }}>
                            {type.description}
                          </span>
                        )}
                      </span>
                      <span style={{ textAlign: "right", flex: "0 0 auto" }}>
                        <span
                          style={{
                            fontWeight: 700,
                            whiteSpace: "nowrap",
                            textDecoration: soldOut ? "line-through" : "none",
                            color: soldOut ? "var(--muted, #64748B)" : "inherit",
                          }}
                        >
                          {money(type.price, event.currency)}
                        </span>
                        {soldOut && (
                          <span style={{ display: "block", fontSize: 12, fontWeight: 800, color: "#B91C1C", textTransform: "uppercase", letterSpacing: ".06em" }}>
                            {t("events.soldOut")}
                          </span>
                        )}
                      </span>
                    </li>
                  )
                })}
              </ul>
              <p style={{ margin: "14px 0 0", fontWeight: 700, fontSize: 15 }}>{t("events.page.tagline")}</p>
              <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--muted, #64748B)" }}>{t("events.page.taglineBody")}</p>

              {open ? (
                <div className="actions">
                  <Link
                    href={`/eventos/${event.slug}/pedir`}
                    className="btn btn-primary"
                    style={{ textDecoration: "none", minHeight: 48 }}
                  >
                    {t("events.page.cta")}
                  </Link>
                </div>
              ) : (
                <p
                  role="status"
                  style={{
                    margin: "16px 0 0",
                    padding: "12px 14px",
                    borderRadius: 12,
                    background: "#F5F7F9",
                    border: "1px solid var(--line, #DFE5EC)",
                    fontWeight: 600,
                    fontSize: 14.5,
                  }}
                >
                  {t(`events.page.closed.${status}`)}
                </p>
              )}
              </section>
            </div>
          </main>
          <PcFooter />
          <PcFab />
        </ToastHost>
      </PcBrandProvider>
    </I18nProvider>
  )
}

const PANEL = "min-w-0 rounded-[19px] border border-[#dce3eb] bg-white p-[15px] shadow-[0_5px_15px_#1a2e4110] sm:px-[23px] sm:py-[21px]"
const H2 = "m-0 mb-2.5 text-[clamp(24px,3vw,32px)] font-extrabold leading-[1.12] tracking-[-0.045em] text-[#141924]"
const H3 = "m-0 mb-1 text-[17px] font-extrabold leading-[1.27] text-[#141924]"
const BODY = "m-0 whitespace-pre-line text-[#526177] [overflow-wrap:anywhere]"
const SUB = "border-t border-[#dce3eb] pt-[13px]"
const FACT = "rounded-lg border border-white/40 bg-[#231a2a75] px-[9px] py-[5px]"
const BTN = "inline-flex min-h-[44px] items-center justify-center rounded-[11px] border border-transparent px-[15px] py-2.5 text-[15px] font-extrabold no-underline hover:brightness-95"
const GLASS = "border-white/60 bg-[#18122070] text-white"
