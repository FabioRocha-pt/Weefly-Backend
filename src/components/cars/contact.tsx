"use client"

/**
 * WeeFly Pro Cars · CAR1-05, CAR1-06 · "Disponibilidade sob consulta": o
 * visitante escolhe as datas e o botão abre o WhatsApp da empresa com a
 * mensagem já escrita. Sem login e sem reserva.
 */

import { useState } from "react"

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
  labels: { from: string; to: string; button: string; call: string; message: string; messageNoDates: string; noContact: string }
}) {
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const today = new Date().toISOString().slice(0, 10)
  const fmt = (iso: string) => iso.split("-").reverse().join("/")
  const base = from && to ? labels.message.replace("{car}", carName).replace("{from}", fmt(from)).replace("{to}", fmt(to)) : labels.messageNoDates.replace("{car}", carName)
  const text = reference ? `${base} (${reference})` : base
  const field = "w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-semibold text-slate-600">
          {labels.from}
          <input type="date" className={field} min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="block text-xs font-semibold text-slate-600">
          {labels.to}
          <input type="date" className={field} min={from || today} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      {whatsapp ? (
        <a
          href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
          data-whatsapp-text={text}
          className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#25D366] px-4 text-base font-bold text-white hover:brightness-95"
        >
          {labels.button}
        </a>
      ) : (
        <p className="text-sm text-slate-600">{labels.noContact}</p>
      )}
      {phone && (
        <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className="flex min-h-[44px] w-full items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800">
          {labels.call} {phone}
        </a>
      )}
    </div>
  )
}
