"use client"

/**
 * WeeFly · Eventos VIP · EVT-12 · o balcão dos levantamentos.
 *
 * Feito para um telemóvel na mão, à porta: um campo de pesquisa grande (nome,
 * código curto ou referência do pedido), um cartão por entrada e um botão
 * "Entregar pulseira" com 48 px. Uma entrada já levantada mostra, a vermelho,
 * quando e por quem.
 */

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n/provider"
import { LOCALE_TAGS } from "@/i18n/config"
import { collectTicket } from "@/actions/events"
import type { TicketStatus } from "@/lib/events-shared"

export interface DeskTicket {
  id: string
  code: string
  status: TicketStatus
  typeName: string
  holderName: string | null
  clientName: string | null
  reference: string | null
  collectedAt: string | null
  collectedByEmail: string | null
}

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
}

export function PickupDesk({
  eventId,
  tickets,
  timeZone,
}: {
  eventId: string
  tickets: DeskTicket[]
  timeZone: string
}) {
  const { t, locale } = useI18n()
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [pending, start] = useTransition()
  const [busy, setBusy] = useState<string | null>(null)
  /* O que este balcão acabou de fazer, por entrada: a resposta do servidor. */
  const [result, setResult] = useState<Record<string, { ok: boolean; text: string }>>({})
  const [local, setLocal] = useState<Record<string, { at: string; by: string | null }>>({})

  const when = useMemo(
    () => new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "short", timeStyle: "short", timeZone }),
    [locale, timeZone]
  )

  const shown = useMemo(() => {
    const q = fold(query.trim())
    if (!q) return tickets
    const compact = q.replace(/[^a-z0-9]/g, "")
    return tickets.filter(
      (ticket) =>
        fold(ticket.holderName ?? "").includes(q) ||
        fold(ticket.clientName ?? "").includes(q) ||
        fold(ticket.reference ?? "").includes(q) ||
        (compact.length >= 3 && fold(ticket.code).replace(/[^a-z0-9]/g, "").includes(compact))
    )
  }, [query, tickets])

  const deliver = (ticket: DeskTicket) => {
    setBusy(ticket.id)
    start(async () => {
      const outcome = await collectTicket(eventId, ticket.id)
      if (outcome.ok) {
        setLocal((old) => ({ ...old, [ticket.id]: { at: outcome.collectedAt, by: outcome.collectedBy } }))
        setResult((old) => ({ ...old, [ticket.id]: { ok: true, text: outcome.notice } }))
      } else {
        if (outcome.already) setLocal((old) => ({ ...old, [ticket.id]: outcome.already! }))
        setResult((old) => ({ ...old, [ticket.id]: { ok: false, text: outcome.error } }))
      }
      setBusy(null)
      router.refresh()
    })
  }

  const done = tickets.filter((ticket) => ticket.status === "collected" || local[ticket.id]).length

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 -mx-1 space-y-2 bg-slate-50/95 px-1 py-2 backdrop-blur">
        <input
          type="search"
          inputMode="search"
          autoComplete="off"
          autoCapitalize="none"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("bo.events.desk.search")}
          aria-label={t("bo.events.desk.search")}
          className="w-full min-h-[52px] rounded-xl border border-slate-300 bg-white px-4 text-base focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
        <p className="text-sm text-slate-600">
          {t("bo.events.desk.progress", { done, total: tickets.length })}
          {query.trim() ? ` · ${t("bo.events.desk.found", { count: shown.length })}` : ""}
        </p>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-slate-500">
          {tickets.length === 0 ? t("bo.events.desk.empty") : t("bo.events.desk.noMatch")}
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((ticket) => {
            const collected = local[ticket.id] ?? (ticket.status === "collected"
              ? { at: ticket.collectedAt ?? "", by: ticket.collectedByEmail }
              : null)
            const note = result[ticket.id]
            /* Vermelho só quando alguém tenta entregar o que já foi entregue:
               a entrega acabada de fazer por este balcão fica a verde. */
            const warn = Boolean(collected) && !(note?.ok)
            return (
              <li
                key={ticket.id}
                className={`rounded-2xl border p-4 space-y-3 ${
                  collected ? (warn ? "border-red-300 bg-red-50" : "border-emerald-300 bg-emerald-50") : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-lg font-bold text-slate-900 break-words">{ticket.holderName || ticket.clientName || "—"}</div>
                    <div className="text-sm text-slate-600">{ticket.typeName}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-base font-semibold text-slate-900">{ticket.code}</div>
                    {ticket.reference && <div className="font-mono text-xs text-slate-500">{ticket.reference}</div>}
                  </div>
                </div>
                {ticket.clientName && ticket.clientName !== ticket.holderName && (
                  <div className="text-xs text-slate-500">{t("bo.events.desk.requestOf", { name: ticket.clientName })}</div>
                )}
                {collected ? (
                  <p className={`text-sm font-semibold ${warn ? "text-red-700" : "text-emerald-800"}`} role="status">
                    {t("bo.events.desk.collected", {
                      when: collected.at ? when.format(new Date(collected.at)) : "—",
                      who: collected.by ?? "—",
                    })}
                  </p>
                ) : (
                  <Button
                    className="w-full min-h-[48px] text-base"
                    disabled={pending}
                    onClick={() => deliver(ticket)}
                  >
                    {busy === ticket.id ? t("bo.events.desk.delivering") : t("bo.events.desk.deliver")}
                  </Button>
                )}
                {note && !note.ok && !collected && <p className="text-sm text-red-600">{note.text}</p>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
