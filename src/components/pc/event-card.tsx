"use client"

/**
 * WeeFly · Eventos VIP · EVT-08 · EVT-11 · o evento na página do pedido.
 *
 * Antes da emissão: o evento, as entradas e o que custam — e a frase que diz
 * quando chega o QR. "Antes da emissão o QR não aparece em lado nenhum": o
 * servidor nem sequer manda os códigos (`getCaseEvent`).
 *
 * Depois de o voo estar emitido: um QR por pessoa, com o nome, o tipo de
 * entrada, o código curto legível e como levantar a pulseira.
 */

import { useT } from "@/i18n/provider"
import { LOCALE_TAGS, type Locale } from "@/i18n/config"
import { eventDatesLabel, pickupLines, ticketLines, ticketsTotal } from "@/lib/events-shared"
import { money } from "@/lib/pc/format"
import type { PcState } from "@/lib/pc/state"

export function EventCard({ state, locale }: { state: PcState; locale: Locale }) {
  const t = useT()
  const event = state.event
  if (!event) return null

  const tag = LOCALE_TAGS[locale] ?? "pt-PT"
  const live = event.tickets.filter((ticket) => ticket.status !== "released" && ticket.status !== "annulled")
  const issued = event.tickets.filter((ticket) => ticket.code)
  const lines = ticketLines(live)
  const total = ticketsTotal(event.tickets)
  const dates = eventDatesLabel(event.startsOn, event.endsOn, tag)
  const pickup = pickupLines(event, t, tag)
  const allGone = live.length === 0

  return (
    <div className="card">
      <div className="sechead">
        <h3>{t("events.card.title").toUpperCase()}</h3>
        <span className="rt">{dates}</span>
      </div>
      <div style={{ fontWeight: 800, fontSize: 16, overflowWrap: "anywhere" }}>{event.name}</div>
      {(event.venueName || event.city) && (
        <div style={{ fontSize: 13.5, color: "var(--muted, #64748B)", overflowWrap: "anywhere" }}>
          {[event.venueName, event.city].filter(Boolean).join(" · ")}
        </div>
      )}

      {allGone ? (
        <p className="notice" style={{ marginTop: 12 }}>
          {t(state.cancelled ? "events.card.cancelled" : "events.card.released")}
        </p>
      ) : (
        <>
          <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
            {lines.map((line) => (
              <li
                key={`${line.typeId}:${line.unitPrice}`}
                style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", fontSize: 14 }}
              >
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                  {line.count} × {line.name}
                </span>
                <span className="mono" style={{ whiteSpace: "nowrap" }}>
                  {money(line.count * line.unitPrice, event.currency)}
                </span>
              </li>
            ))}
            <li
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                padding: "8px 0 0",
                marginTop: 4,
                borderTop: "1px solid var(--line-soft, #EEF2F6)",
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              <span>{t("events.card.ticketsTotal")}</span>
              <span className="mono" style={{ whiteSpace: "nowrap" }}>
                {money(total, event.currency)}
              </span>
            </li>
          </ul>

          {issued.length === 0 && (
            <p className="subnote" style={{ textAlign: "left", marginTop: 10 }}>
              {t("events.card.qrLater")}
            </p>
          )}
        </>
      )}

      {issued.length > 0 && (
        <>
          <div style={{ display: "grid", gap: 14, marginTop: 16 }}>
            {issued.map((ticket) => (
              <div
                key={ticket.id}
                style={{
                  border: "1px solid var(--line, #DFE5EC)",
                  borderRadius: 14,
                  padding: 14,
                  textAlign: "center",
                }}
              >
                <div style={{ fontWeight: 800, fontSize: 15, overflowWrap: "anywhere" }}>
                  {ticket.holderName || t("events.card.person", { n: ticket.position })}
                </div>
                <div style={{ fontSize: 13.5, color: "var(--muted, #64748B)" }}>{ticket.typeName}</div>
                {event.qr[ticket.id] && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={event.qr[ticket.id]}
                    alt={t("events.card.qrAlt", { code: ticket.code ?? "" })}
                    width={200}
                    height={200}
                    style={{ display: "block", margin: "10px auto 6px", width: 200, maxWidth: "100%", height: "auto" }}
                  />
                )}
                <div className="mono" style={{ fontSize: 18, fontWeight: 600, letterSpacing: ".06em" }}>
                  {ticket.code}
                </div>
                {/* AJ-3 · o PDF desta entrada, ao lado do QR. */}
                <a
                  className="btn btn-ghost"
                  href={`/api/pc/${state.token}/entrada?ticket=${ticket.id}&lang=${locale}`}
                  download
                  style={{ display: "inline-flex", marginTop: 10, textDecoration: "none" }}
                >
                  {t("events.card.downloadOne")}
                </a>
                {ticket.status === "collected" && (
                  <div style={{ marginTop: 6, fontSize: 13, fontWeight: 700, color: "var(--ok, #15803D)" }}>
                    {t("events.card.collected")}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* AJ-3 · com mais de uma pessoa, todas as entradas num só PDF. */}
          {issued.length > 1 && (
            <a
              className="btn btn-primary"
              href={`/api/pc/${state.token}/entrada?lang=${locale}`}
              download
              style={{ display: "flex", justifyContent: "center", marginTop: 14, textDecoration: "none" }}
            >
              {t("events.card.downloadAll")}
            </a>
          )}

          <div style={{ marginTop: 16 }}>
            <div className="sechead" style={{ marginBottom: 6 }}>
              <h3>{t("events.pickup.title").toUpperCase()}</h3>
            </div>
            {(pickup.length ? pickup : [t("events.pickup.pending")]).map((line, index) => (
              <p key={index} style={{ margin: "0 0 4px", fontSize: 14, overflowWrap: "anywhere", whiteSpace: "pre-line" }}>
                {line}
              </p>
            ))}
            {event.pickup.mapUrl && (
              <a
                href={event.pickup.mapUrl}
                target="_blank"
                rel="noreferrer noopener"
                style={{ display: "inline-block", marginTop: 4, fontSize: 13.5, fontWeight: 600, color: "var(--ember, #EF5129)" }}
              >
                {t("events.page.map")}
              </a>
            )}
          </div>
        </>
      )}
    </div>
  )
}
