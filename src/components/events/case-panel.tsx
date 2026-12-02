import Link from "next/link"

import type { Translator } from "@/i18n/translate"
import { ticketsTotal, type CaseEvent } from "@/lib/events-shared"
import { formatMoney } from "@/lib/proposal-math"

/**
 * WeeFly · Eventos VIP · EVT-08 · as entradas de um pedido de evento, na ficha
 * do caso e por cima do compositor de ofertas.
 *
 * "O agente do Concierge cota só os voos. O sistema soma sozinho as entradas a
 * cada oferta" — e por isso aqui só se lê: o preço da entrada não se edita em
 * lado nenhum. Quando as entradas foram libertadas (a retenção venceu), o
 * painel avisa antes de o agente publicar.
 *
 * Componente de servidor, com as cores do back-office do Concierge.
 */
export function EventCasePanel({
  event,
  t,
  cancelled = false,
}: {
  event: CaseEvent
  t: Translator
  cancelled?: boolean
}) {
  const total = ticketsTotal(event.tickets)
  const released = !cancelled && event.tickets.some((ticket) => ticket.status === "released")

  return (
    <section className="rounded-xl border border-adm-line bg-adm-panel p-3.5">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs font-extrabold uppercase tracking-[.11em] text-adm-muted">
          {t("bo.events.casePanel.title")}
        </h2>
        <Link href={`/agente/eventos/${event.eventId}`} className="text-[13px] font-semibold text-adm-txt underline">
          {event.name}
        </Link>
      </header>

      {released && (
        <p
          role="alert"
          className="mt-3 rounded-lg border px-3 py-2 text-[13px] font-semibold"
          style={{ borderColor: "#F87171", background: "rgba(239,68,68,.12)", color: "#FCA5A5" }}
        >
          {t("bo.events.casePanel.released")}
        </p>
      )}

      <ul className="mt-3">
        {event.tickets.map((ticket) => (
          <li
            key={ticket.id}
            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-adm-line-soft py-2 text-[13px] last:border-b-0"
          >
            <span className="text-adm-txt">
              <span className="font-mono text-adm-muted">P{ticket.position}</span> {ticket.typeName}
              {ticket.holderName ? <span className="text-adm-muted"> · {ticket.holderName}</span> : null}
              {ticket.code ? <span className="font-mono text-adm-muted"> · {ticket.code}</span> : null}
            </span>
            <span className="flex items-baseline gap-3">
              <span className="text-adm-muted">{t(`bo.events.ticketStatus.${ticket.status}`)}</span>
              <span className="font-mono font-semibold text-adm-txt">{formatMoney(ticket.unitPrice, ticket.currency)}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-2 flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-adm-muted">{t("bo.events.casePanel.total")}</span>
        <span className="font-mono font-bold text-adm-txt">{formatMoney(total, event.currency)}</span>
      </div>
      <p className="mt-2 text-[12px] leading-relaxed text-adm-muted">
        {t("bo.events.casePanel.note", { currency: event.currency })}
      </p>
    </section>
  )
}
