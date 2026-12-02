import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { PcBrandProvider, PcFab, PcFooter, PcTopbar, ToastHost } from "@/components/pc/chrome"
import { brandCssVars, toClientBrand } from "@/lib/brand"
import { loadEventPage } from "@/lib/events-public"
import { eventAcceptsRequests, eventDatesLabel } from "@/lib/events-shared"
import { money } from "@/lib/pc/format"
import { absolute, pageMetadata, siteContext } from "@/lib/site-meta"
import { I18nProvider } from "@/i18n/provider"
import { getDictionary, getLocale, getTranslator } from "@/i18n/server"
import { DEFAULT_LOCALE, LOCALE_TAGS } from "@/i18n/config"

/**
 * EVT-05 · a página do evento: `/eventos/<slug>`.
 *
 * Abre sem login, na língua do browser, e cabe em 360 px. Mostra a imagem, o
 * nome, o cartaz, as datas, o local, os tipos de entrada com o preço e o
 * botão "Pedir pacote". Um tipo esgotado aparece riscado; um evento pausado,
 * esgotado ou encerrado abre na mesma, e diz porque não aceita pedidos.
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
  const { event, types, status } = page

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

  return (
    <I18nProvider
      locale={locale}
      dictionary={getDictionary(locale)}
      fallback={locale === DEFAULT_LOCALE ? undefined : getDictionary(DEFAULT_LOCALE)}
    >
      <PcBrandProvider brand={toClientBrand(page.brand)} cssVars={brandCssVars(page.brand)}>
        <ToastHost>
          <PcTopbar currency={event.currency} lang={locale} hideCurrency hideLang />
          <main className="shell view">
            {event.coverLarge && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={event.coverSmall ?? event.coverLarge}
                srcSet={event.coverSmall ? `${event.coverSmall} 800w, ${event.coverLarge} 1200w` : undefined}
                sizes="(max-width: 540px) 100vw, 508px"
                alt={event.name}
                width={1200}
                height={630}
                style={{
                  display: "block",
                  width: "100%",
                  height: "auto",
                  aspectRatio: "1200 / 630",
                  objectFit: "cover",
                  borderRadius: 16,
                  marginTop: 16,
                }}
              />
            )}

            <section className="hero">
              <span className="eyebrow">{t("events.page.eyebrow")}</span>
              <h1 style={{ overflowWrap: "anywhere" }}>{event.name}</h1>
              {event.lineup && (
                <p style={{ fontWeight: 600, color: "var(--navy, #0F1B2D)", overflowWrap: "anywhere" }}>{event.lineup}</p>
              )}
              {event.description && <p style={{ overflowWrap: "anywhere" }}>{event.description}</p>}
            </section>

            <div className="card">
              <dl style={{ margin: 0, display: "grid", gap: 12 }}>
                {dates && (
                  <div>
                    <dt style={dt}>{t("events.page.when")}</dt>
                    <dd style={dd}>
                      {dates}
                      {event.doorsTime ? ` · ${t("events.page.doors", { time: event.doorsTime })}` : ""}
                    </dd>
                  </div>
                )}
                {(event.venueName || event.city) && (
                  <div>
                    <dt style={dt}>{t("events.page.where")}</dt>
                    <dd style={dd}>
                      {[event.venueName, event.city].filter(Boolean).join(" · ")}
                      {event.venueAddress && (
                        <span style={{ display: "block", fontWeight: 400, color: "var(--muted, #64748B)", fontSize: 13.5 }}>
                          {event.venueAddress}
                        </span>
                      )}
                      {event.venueMapUrl && (
                        <a
                          href={event.venueMapUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          style={{ display: "inline-block", marginTop: 4, fontSize: 13.5, fontWeight: 600, color: "var(--ember, #EF5129)" }}
                        >
                          {t("events.page.map")}
                        </a>
                      )}
                    </dd>
                  </div>
                )}
                {event.minAge ? (
                  <div>
                    <dt style={dt}>{t("events.page.minAgeLabel")}</dt>
                    <dd style={dd}>{t("events.page.minAge", { age: event.minAge })}</dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <div className="card">
              <div className="sechead">
                <h3>{t("events.page.tickets").toUpperCase()}</h3>
                {from !== null && open && (
                  <span className="rt">{t("events.page.from", { price: money(from, event.currency) })}</span>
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
            </div>

            {event.refundPolicy && (
              <div className="card">
                <div className="sechead">
                  <h3>{t("events.page.refund").toUpperCase()}</h3>
                </div>
                <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted, #64748B)", whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
                  {event.refundPolicy}
                </p>
              </div>
            )}
            <div className="spacer" />
          </main>
          <PcFooter />
          <PcFab />
        </ToastHost>
      </PcBrandProvider>
    </I18nProvider>
  )
}

const dt: React.CSSProperties = {
  fontSize: 11,
  letterSpacing: ".12em",
  fontWeight: 800,
  color: "var(--muted, #64748B)",
  textTransform: "uppercase",
}
const dd: React.CSSProperties = { margin: "2px 0 0", fontWeight: 600, fontSize: 15, overflowWrap: "anywhere" }
