"use client"

/**
 * WeeFly Pro Cars · CAR1-05, CAR1-06 · "Disponibilidade sob consulta": o
 * visitante escolhe as datas e o botão abre o WhatsApp da empresa com a
 * mensagem já escrita. Sem login e sem reserva.
 *
 * A devolução tem de ser depois do levantamento: com as datas trocadas o
 * botão não abre e o aviso diz porquê.
 */

import { useState } from "react"

function nextDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function CarContact({
  whatsapp,
  phone,
  carName,
  reference,
  labels,
}: {
  /** Só algarismos. */
  whatsapp: string | null
  phone: string | null
  carName: string
  /** D-2 · no `/carros` a mensagem leva a referência do carro. */
  reference: string | null
  labels: { from: string; to: string; button: string; call: string; message: string; messageNoDates: string; noContact: string; dateOrder: string }
}) {
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const today = new Date().toISOString().slice(0, 10)
  const fmt = (iso: string) => iso.split("-").reverse().join("/")
  const wrongOrder = Boolean(from && to && to <= from)
  const base = from && to ? labels.message.replace("{car}", carName).replace("{from}", fmt(from)).replace("{to}", fmt(to)) : labels.messageNoDates.replace("{car}", carName)
  const text = reference ? `${base} (${reference})` : base
  const field = "mt-1.5 w-full min-h-[44px] min-w-0 rounded-[10px] border border-[#ccd3de] bg-white px-2.5 py-2 text-sm font-medium"
  const button = "flex min-h-[48px] w-full items-center justify-center rounded-[11px] bg-[#25D366] px-4 text-base font-extrabold text-[#0b2e17]"
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5">
        <label className="block min-w-0 text-[13px] font-bold">
          {labels.from}
          <input type="date" className={field} min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="block min-w-0 text-[13px] font-bold">
          {labels.to}
          <input
            type="date"
            className={field}
            min={nextDay(from || today)}
            value={to}
            aria-invalid={wrongOrder || undefined}
            aria-describedby={wrongOrder ? "car-date-order" : undefined}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>
      {wrongOrder && (
        <p id="car-date-order" role="alert" className="text-[13px] font-semibold text-[#b91c1c]">
          {labels.dateOrder}
        </p>
      )}
      {whatsapp ? (
        wrongOrder ? (
          <span role="link" aria-disabled="true" className={`${button} cursor-not-allowed opacity-50`}>
            {labels.button}
          </span>
        ) : (
          <a
            href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noopener noreferrer"
            data-whatsapp-text={text}
            className={`${button} hover:brightness-95`}
          >
            {labels.button}
          </a>
        )
      ) : (
        <p className="text-sm text-[#515c6d]">{labels.noContact}</p>
      )}
      {phone && (
        <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className="flex min-h-[44px] w-full items-center justify-center rounded-[11px] border border-[#e1e5eb] px-4 text-sm font-extrabold">
          {labels.call} {phone}
        </a>
      )}
    </div>
  )
}
