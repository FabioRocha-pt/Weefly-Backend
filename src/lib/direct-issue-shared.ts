/**
 * WeeFly · EMD · Emissão direta — o que o formulário e o servidor partilham.
 *
 * Sem acesso à base de dados: os tipos do formulário, a limpeza do que se
 * escreveu e a aceitação (EMD-02). A mesma função decide no browser o que
 * falta e no servidor se pode emitir, para os dois nunca discordarem.
 */

import { parseMoney } from "@/lib/proposal-math"

export type DirectStatus = "draft" | "issued" | "voided"
export type DirectPaymentStatus = "paid" | "receivable"

export const CONTACT_ORIGINS = ["whatsapp", "telefone", "presencial", "email"] as const
export type ContactOrigin = (typeof CONTACT_ORIGINS)[number]

export const PAYMENT_METHODS = ["vinti4", "transfer", "cash", "other"] as const
export type DirectPaymentMethod = (typeof PAYMENT_METHODS)[number]

export const PASSENGER_TYPES = ["adult", "child", "infant"] as const
export type DirectPassengerType = (typeof PASSENGER_TYPES)[number]

export const CABINS = ["economy", "premium_economy", "business", "first"] as const
export type DirectCabin = (typeof CABINS)[number]

export const DIRECT_CURRENCIES = ["CVE", "EUR", "USD"] as const

export interface DirectClient {
  name: string
  email: string
  /** O país do indicativo (ISO), como o componente de telefone o guarda. */
  country: string
  dialCode: string
  /** O número nacional, só algarismos. */
  phone: string
  phoneE164: string
  contactOrigin: ContactOrigin | ""
  vipClientId: string | null
  leadId: string | null
  locale: string
}

export interface DirectPassenger {
  firstName: string
  lastName: string
  birthDate: string
  type: DirectPassengerType
  ticketNumber: string
}

export interface DirectBaggage {
  personal: boolean
  cabinPieces: number
  cabinKg: string
  checkedPieces: number
  checkedKg: string
}

export interface DirectSegment {
  direction: "ida" | "volta"
  carrier: string
  flightNumber: string
  origin: string
  destination: string
  /** `AAAA-MM-DDTHH:MM`, hora local do aeroporto, como no bilhete. */
  departAt: string
  arriveAt: string
  cabin: DirectCabin
  bookingClass: string
  baggage: DirectBaggage
}

export interface DirectPayment {
  status: DirectPaymentStatus | ""
  method: DirectPaymentMethod | ""
  date: string
  reference: string
  proofPath: string
  proofName: string
  expectedDate: string
}

export interface DirectPayload {
  client: DirectClient
  passengers: DirectPassenger[]
  pnr: string
  segments: DirectSegment[]
  currency: string
  /** O que foi escrito nos campos, para o rascunho voltar igual. */
  costText: string
  priceText: string
  feeText: string
  /** Em unidades menores; nulo enquanto o campo está vazio. */
  cost: number | null
  price: number | null
  fee: number
  payment: DirectPayment
}

export const emptyBaggage = (): DirectBaggage => ({
  personal: true,
  cabinPieces: 1,
  cabinKg: "",
  checkedPieces: 0,
  checkedKg: "",
})

export const emptySegment = (direction: "ida" | "volta" = "ida"): DirectSegment => ({
  direction,
  carrier: "",
  flightNumber: "",
  origin: "",
  destination: "",
  departAt: "",
  arriveAt: "",
  cabin: "economy",
  bookingClass: "",
  baggage: emptyBaggage(),
})

export const emptyPassenger = (): DirectPassenger => ({
  firstName: "",
  lastName: "",
  birthDate: "",
  type: "adult",
  ticketNumber: "",
})

export function emptyPayload(): DirectPayload {
  return {
    client: {
      name: "",
      email: "",
      country: "CV",
      dialCode: "+238",
      phone: "",
      phoneE164: "",
      contactOrigin: "whatsapp",
      vipClientId: null,
      leadId: null,
      locale: "pt",
    },
    passengers: [emptyPassenger()],
    pnr: "",
    segments: [emptySegment("ida")],
    currency: "CVE",
    costText: "",
    priceText: "",
    feeText: "",
    cost: null,
    price: null,
    fee: 0,
    payment: {
      status: "",
      method: "",
      date: "",
      reference: "",
      proofPath: "",
      proofName: "",
      expectedDate: "",
    },
  }
}

// ── A limpeza ────────────────────────────────────────────────────────────────

const text = (value: unknown, max = 200): string =>
  (typeof value === "string" ? value : value == null ? "" : String(value)).trim().slice(0, max)

const oneOf = <T extends string>(value: unknown, list: readonly T[], fallback: T): T =>
  list.includes(value as T) ? (value as T) : fallback

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const ISO_MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const day = (value: unknown): string => {
  const s = text(value, 10)
  return ISO_DAY.test(s) && !Number.isNaN(Date.parse(s)) ? s : ""
}

const minute = (value: unknown): string => {
  const s = text(value, 16)
  return ISO_MINUTE.test(s) && !Number.isNaN(Date.parse(s)) ? s : ""
}

const pieces = (value: unknown, fallback: number): number => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? Math.min(9, Math.max(0, n)) : fallback
}

const kilos = (value: unknown): string => {
  const n = Number(String(value ?? "").replace(",", "."))
  return Number.isFinite(n) && n > 0 && n <= 99 ? String(Math.round(n * 10) / 10) : ""
}

/** O valor escrito, em unidades menores; nulo quando o campo está vazio. */
export function amountOf(input: string): number | null {
  if (!/\d/.test(input)) return null
  const minor = parseMoney(input)
  return Number.isFinite(minor) && minor >= 0 ? Math.round(minor) : null
}

/** A margem que o sistema calcula: preço ao cliente + taxa de serviço − custo. */
export function marginOf(v: { cost: number | null; price: number | null; fee: number }): number | null {
  return v.cost == null || v.price == null ? null : v.price + v.fee - v.cost
}

/**
 * O formulário tal como chega do browser, reduzido ao que a emissão guarda:
 * tamanhos, maiúsculas, datas válidas e os valores em unidades menores. Nunca
 * falha — o que não serve fica vazio e a aceitação diz o que falta.
 */
export function normalizePayload(raw: unknown): DirectPayload {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>
  const c = (r.client && typeof r.client === "object" ? r.client : {}) as Record<string, any>
  const pay = (r.payment && typeof r.payment === "object" ? r.payment : {}) as Record<string, any>

  const costText = text(r.costText, 24)
  const priceText = text(r.priceText, 24)
  const feeText = text(r.feeText, 24)
  const status = oneOf(pay.status, ["paid", "receivable", ""] as const, "")

  const segments: DirectSegment[] = (Array.isArray(r.segments) ? r.segments : []).slice(0, 12).map((s: any) => {
    const b = (s?.baggage && typeof s.baggage === "object" ? s.baggage : {}) as Record<string, any>
    return {
      direction: oneOf(s?.direction, ["ida", "volta"] as const, "ida"),
      carrier: text(s?.carrier, 3).toUpperCase().replace(/[^A-Z0-9]/g, ""),
      flightNumber: text(s?.flightNumber, 8).toUpperCase().replace(/[^A-Z0-9]/g, ""),
      origin: text(s?.origin, 3).toUpperCase().replace(/[^A-Z]/g, ""),
      destination: text(s?.destination, 3).toUpperCase().replace(/[^A-Z]/g, ""),
      departAt: minute(s?.departAt),
      arriveAt: minute(s?.arriveAt),
      cabin: oneOf(s?.cabin, CABINS, "economy"),
      bookingClass: text(s?.bookingClass, 2).toUpperCase().replace(/[^A-Z]/g, ""),
      baggage: {
        personal: b.personal !== false,
        cabinPieces: pieces(b.cabinPieces, 1),
        cabinKg: kilos(b.cabinKg),
        checkedPieces: pieces(b.checkedPieces, 0),
        checkedKg: kilos(b.checkedKg),
      },
    }
  })
  /* A ida primeiro, a volta depois: é a ordem do bilhete. */
  segments.sort((a, b) => (a.direction === b.direction ? 0 : a.direction === "ida" ? -1 : 1))

  return {
    client: {
      name: text(c.name, 120),
      email: text(c.email, 160).toLowerCase(),
      country: text(c.country, 2).toUpperCase() || "CV",
      dialCode: text(c.dialCode, 6),
      phone: text(c.phone, 20).replace(/\D/g, ""),
      phoneE164: text(c.phoneE164, 20),
      contactOrigin: oneOf(c.contactOrigin, [...CONTACT_ORIGINS, ""] as const, ""),
      vipClientId: UUID.test(text(c.vipClientId, 36)) ? text(c.vipClientId, 36) : null,
      leadId: UUID.test(text(c.leadId, 36)) ? text(c.leadId, 36) : null,
      locale: oneOf(c.locale, ["pt", "en", "fr", "nl"] as const, "pt"),
    },
    passengers: (Array.isArray(r.passengers) ? r.passengers : []).slice(0, 20).map((p: any) => ({
      firstName: text(p?.firstName, 80),
      lastName: text(p?.lastName, 80),
      birthDate: day(p?.birthDate),
      type: oneOf(p?.type, PASSENGER_TYPES, "adult"),
      ticketNumber: text(p?.ticketNumber, 20).replace(/\D/g, ""),
    })),
    pnr: text(r.pnr, 8).toUpperCase().replace(/[^A-Z0-9]/g, ""),
    segments,
    currency: oneOf(text(r.currency, 3).toUpperCase(), DIRECT_CURRENCIES, "CVE"),
    costText,
    priceText,
    feeText,
    cost: amountOf(costText),
    price: amountOf(priceText),
    fee: amountOf(feeText) ?? 0,
    payment: {
      status,
      method: oneOf(pay.method, [...PAYMENT_METHODS, ""] as const, ""),
      date: day(pay.date),
      reference: text(pay.reference, 80),
      proofPath: text(pay.proofPath, 300),
      proofName: text(pay.proofName, 160),
      expectedDate: day(pay.expectedDate),
    },
  }
}

// ── A aceitação (EMD-02) ─────────────────────────────────────────────────────

export interface DirectProblem {
  /** A chave da frase: `bo.direct.problems.<code>`. */
  code:
    | "clientName"
    | "clientEmail"
    | "clientPhone"
    | "noPassengers"
    | "passengerName"
    | "passengerBirth"
    | "ticketMissing"
    | "ticketLength"
    | "ticketPrefix"
    | "ticketRepeated"
    | "pnr"
    | "noSegments"
    | "segmentIncomplete"
    | "segmentTimes"
    | "cost"
    | "price"
    | "paymentStatus"
    | "paymentMethod"
    | "paymentDate"
    | "expectedDate"
  params?: Record<string, string | number>
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i

/**
 * O que falta para emitir. Lista vazia: pode avançar.
 *
 * `prefixOf` devolve o prefixo do bilhete de uma companhia (três algarismos),
 * ou nulo quando não o conhecemos. O bilhete tem de começar pelo prefixo de
 * uma das companhias do itinerário: num bilhete com duas companhias, quem
 * emite é uma delas. Sem nenhum prefixo conhecido não há como conferir, e os
 * 13 algarismos chegam.
 */
export function directProblems(
  p: DirectPayload,
  prefixOf: (iata: string) => string | null
): DirectProblem[] {
  const out: DirectProblem[] = []

  if (p.client.name.length < 2) out.push({ code: "clientName" })
  if (!EMAIL.test(p.client.email)) out.push({ code: "clientEmail" })
  /* Decisão do Ivandro (7 dez): cada cliente fica sempre com telefone e email. */
  if (!/^\+[1-9]\d{6,14}$/.test(p.client.phoneE164)) out.push({ code: "clientPhone" })

  if (!/^[A-Z0-9]{6}$/.test(p.pnr)) out.push({ code: "pnr" })

  if (!p.segments.some((s) => s.direction === "ida")) out.push({ code: "noSegments" })
  p.segments.forEach((s, i) => {
    const n = i + 1
    if (
      s.carrier.length < 2 ||
      !s.flightNumber ||
      s.origin.length !== 3 ||
      s.destination.length !== 3 ||
      !s.departAt ||
      !s.arriveAt
    ) {
      out.push({ code: "segmentIncomplete", params: { n } })
    }
  })
  /* A ordem dos voos dentro de cada sentido: o seguinte não parte antes do anterior. */
  for (const direction of ["ida", "volta"] as const) {
    const legs = p.segments.filter((s) => s.direction === direction && s.departAt)
    for (let i = 1; i < legs.length; i++) {
      if (legs[i].departAt < legs[i - 1].departAt) {
        out.push({ code: "segmentTimes", params: { n: p.segments.indexOf(legs[i]) + 1 } })
      }
    }
  }

  const prefixes = Array.from(
    new Set(p.segments.map((s) => prefixOf(s.carrier)).filter((x): x is string => Boolean(x)))
  )
  if (p.passengers.length === 0) out.push({ code: "noPassengers" })
  const seen = new Set<string>()
  p.passengers.forEach((x, i) => {
    const n = i + 1
    if (!x.firstName || !x.lastName) out.push({ code: "passengerName", params: { n } })
    if (!x.birthDate) out.push({ code: "passengerBirth", params: { n } })
    if (!x.ticketNumber) out.push({ code: "ticketMissing", params: { n } })
    else if (x.ticketNumber.length !== 13) {
      out.push({ code: "ticketLength", params: { n, digits: x.ticketNumber.length } })
    } else {
      if (prefixes.length > 0 && !prefixes.some((prefix) => x.ticketNumber.startsWith(prefix))) {
        out.push({ code: "ticketPrefix", params: { n, prefix: prefixes.join(" / ") } })
      }
      if (seen.has(x.ticketNumber)) out.push({ code: "ticketRepeated", params: { n } })
      seen.add(x.ticketNumber)
    }
  })

  if (p.cost == null) out.push({ code: "cost" })
  if (p.price == null) out.push({ code: "price" })

  if (!p.payment.status) out.push({ code: "paymentStatus" })
  if (p.payment.status === "paid") {
    if (!p.payment.method) out.push({ code: "paymentMethod" })
    if (!p.payment.date) out.push({ code: "paymentDate" })
  }
  if (p.payment.status === "receivable" && !p.payment.expectedDate) out.push({ code: "expectedDate" })

  return out
}

/** Dias de atraso de uma emissão a receber; 0 enquanto não passou a data. */
export function overdueDays(expectedDate: string | null, today: string): number {
  if (!expectedDate) return 0
  const diff = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${expectedDate}T00:00:00Z`)
  return diff > 0 ? Math.floor(diff / 86_400_000) : 0
}
