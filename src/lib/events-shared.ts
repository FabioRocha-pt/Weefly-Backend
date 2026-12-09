/**
 * WeeFly · Eventos VIP · os tipos e as regras que os dois lados leem.
 *
 * Sem imports de servidor: o formulário público, o back-office e as acções
 * usam a mesma definição de "disponível", de "esgotado" e de "datas
 * sugeridas", para o ecrã nunca prometer o que o servidor vai recusar.
 *
 * A especificação é a de 2 de dezembro de 2026 (EVT-01 a EVT-14).
 */

/** O que se guarda. Esgotado e Encerrado calculam-se (`eventDisplayStatus`). */
export type EventStatus = "draft" | "published" | "paused"

/** EVT-03 · os cinco estados que o ecrã mostra. */
export type EventDisplayStatus = EventStatus | "sold_out" | "closed"

export const EVENT_DISPLAY_STATUSES: readonly EventDisplayStatus[] = [
  "draft",
  "published",
  "sold_out",
  "paused",
  "closed",
]

/** EVT-07 · os estados de uma entrada. */
export type TicketStatus = "held" | "paid" | "issued" | "collected" | "released" | "annulled"

export const TICKET_STATUSES: readonly TicketStatus[] = [
  "held",
  "paid",
  "issued",
  "collected",
  "released",
  "annulled",
]

/** EVT-11 · o QR só existe depois de o voo estar emitido. */
export const TICKET_QR_STATUSES: readonly TicketStatus[] = ["issued", "collected"]

export interface EventPickupHours {
  /** `YYYY-MM-DD`. */
  day: string
  /** `HH:MM`. */
  from: string
  /** `HH:MM`, ou vazio ("a partir das 16:00"). */
  to: string
}

/** EVT-04 · como levantar a pulseira. */
export interface EventPickup {
  place: string
  address: string
  mapUrl: string
  /** A zona dedicada no recinto. */
  zone: string
  instructions: string
  phones: string[]
  hours: EventPickupHours[]
}

export const EMPTY_PICKUP: EventPickup = {
  place: "",
  address: "",
  mapUrl: "",
  zone: "",
  instructions: "",
  phones: [],
  hours: [],
}

export function normalisePickup(raw: unknown): EventPickup {
  const v = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "")
  return {
    place: text(v.place, 160),
    address: text(v.address, 240),
    mapUrl: text(v.mapUrl, 500),
    zone: text(v.zone, 240),
    instructions: text(v.instructions, 1500),
    phones: Array.isArray(v.phones)
      ? v.phones.map((p) => text(p, 40)).filter(Boolean).slice(0, 6)
      : [],
    hours: Array.isArray(v.hours)
      ? v.hours
          .map((h) => {
            const row = (h && typeof h === "object" ? h : {}) as Record<string, unknown>
            return { day: text(row.day, 10), from: text(row.from, 5), to: text(row.to, 5) }
          })
          .filter((h) => /^\d{4}-\d{2}-\d{2}$/.test(h.day) && /^\d{2}:\d{2}$/.test(h.from))
          .slice(0, 14)
      : [],
  }
}

export function pickupIsEmpty(pickup: EventPickup): boolean {
  return !pickup.place && !pickup.address && !pickup.instructions && pickup.hours.length === 0
}

export interface EventTicketType {
  id: string
  name: string
  description: string | null
  /** Em unidades menores (cêntimos). */
  price: number
  capacity: number
  position: number
  active: boolean
  /** Retidas dentro do prazo. */
  held: number
  /** Pagas, emitidas ou levantadas. */
  issued: number
  /** capacidade − retidas − emitidas, nunca abaixo de zero. */
  available: number
}

export interface EventSummary {
  id: string
  partnerId: string
  name: string
  slug: string
  lineup: string | null
  description: string | null
  startsOn: string | null
  endsOn: string | null
  doorsTime: string | null
  city: string | null
  airport: string | null
  venueName: string | null
  venueAddress: string | null
  venueMapUrl: string | null
  coverLarge: string | null
  coverSmall: string | null
  /** A capa em largura inteira (0050). Nula nas capas carregadas antes. */
  coverWide: string | null
  /** O cartaz, aberto à parte na página pública. */
  posterUrl: string | null
  /** A programação, em texto simples. */
  programme: string | null
  minAge: number | null
  currency: string
  refundPolicy: string | null
  pickup: EventPickup
  status: EventStatus
  createdAt: string
}

/** Uma fotografia da galeria do evento (0050). */
export interface EventPhoto {
  id: string
  url: string
  thumbUrl: string
  title: string | null
  caption: string | null
}

export const EVENT_PHOTOS_MAX = 12
export const EVENT_PHOTO_TITLE_MAX = 80
export const EVENT_PHOTO_CAPTION_MAX = 250

/** Com o que só o back-office vê. */
export interface EventAdmin extends EventSummary {
  organiserName: string | null
  organiserContact: string | null
  createdByEmail: string | null
  partnerName?: string | null
}

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10)
}

/**
 * EVT-03 · o estado que se mostra.
 *
 * Encerrado depois da data de fim; Esgotado, automático, quando todos os
 * tipos chegam a zero disponíveis — e volta a Publicado sozinho se alguma
 * entrada for libertada, porque nada disto se guarda.
 */
export function eventDisplayStatus(
  event: Pick<EventSummary, "status" | "endsOn">,
  types: readonly Pick<EventTicketType, "active" | "available">[],
  today: string = todayIso()
): EventDisplayStatus {
  if (event.status === "draft") return "draft"
  if (event.endsOn && event.endsOn < today) return "closed"
  if (event.status === "paused") return "paused"
  const selling = types.filter((type) => type.active)
  if (selling.length > 0 && selling.every((type) => type.available <= 0)) return "sold_out"
  return "published"
}

/** O link aceita pedidos? */
export function eventAcceptsRequests(status: EventDisplayStatus): boolean {
  return status === "published"
}

function shiftDay(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/**
 * EVT-06 · as datas sugeridas: ida na véspera do início, volta no dia a
 * seguir ao fim. A ida nunca fica no passado.
 */
export function suggestedDates(
  startsOn: string | null,
  endsOn: string | null,
  today: string = todayIso()
): { depart: string; ret: string } {
  if (!startsOn) return { depart: "", ret: "" }
  const depart = shiftDay(startsOn, -1)
  const ret = shiftDay(endsOn || startsOn, 1)
  return { depart: depart < today ? today : depart, ret }
}

/** EVT-01 · o slug gerado do nome: minúsculas, sem acentos, com hífenes. */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "")
}

export const EVENT_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** EVT-11 · `EVT-7K2M-9QXA`. */
export const TICKET_CODE = /^EVT-[A-Z0-9]{4}-[A-Z0-9]{4}$/

/** Aceita o código escrito à mão no balcão: minúsculas, sem hífenes, sem "EVT". */
export function normaliseTicketCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "")
  const body = raw.startsWith("EVT") && raw.length === 11 ? raw.slice(3) : raw
  if (body.length !== 8) return null
  return `EVT-${body.slice(0, 4)}-${body.slice(4)}`
}

/** As entradas de um pedido, por tipo: "2 × Geral · 1 × Zona VIP". */
export interface TicketLine {
  typeId: string
  name: string
  count: number
  unitPrice: number
}

export function ticketLines(
  tickets: readonly { typeId: string; typeName: string; unitPrice: number }[]
): TicketLine[] {
  const lines = new Map<string, TicketLine>()
  for (const ticket of tickets) {
    const key = `${ticket.typeId}:${ticket.unitPrice}`
    const line = lines.get(key)
    if (line) line.count += 1
    else lines.set(key, { typeId: ticket.typeId, name: ticket.typeName, count: 1, unitPrice: ticket.unitPrice })
  }
  return Array.from(lines.values())
}

/** EVT-07 · R-1 · a retenção enquanto se cota o voo. */
export const EVENT_HOLD_HOURS = 24

/**
 * EVT-07 · R-1 · ao publicar a oferta, a retenção estende-se "até ao prazo de
 * pagamento da oferta". O prazo de pagamento só existe quando o cliente
 * escolhe e o pagamento nasce (48 h, `case_payments.expires_at`) — e a partir
 * daí a retenção acompanha-o sozinha (gatilho da 0045). Entre a publicação e
 * essa escolha, as entradas ficam seguras estas horas.
 */
export const EVENT_OFFER_HOLD_HOURS = 48

/** O que o formulário público precisa de saber do evento. */
export interface PublicEventForRequest {
  slug: string
  name: string
  airport: string
  airportLabel: string
  startsOn: string
  endsOn: string
  currency: string
  minAge: number | null
  suggestedDepart: string
  suggestedReturn: string
  types: { id: string; name: string; price: number; available: number }[]
}

/** Um caso de evento, como a ficha e a página do cliente o leem. */
export interface CaseTicket {
  id: string
  position: number
  typeId: string
  typeName: string
  unitPrice: number
  currency: string
  status: TicketStatus
  /** Só preenchido quando a entrada está emitida (EVT-11). */
  code: string | null
  holderName: string | null
  heldUntil: string | null
  collectedAt: string | null
}

export interface CaseEvent {
  eventId: string
  slug: string
  name: string
  startsOn: string | null
  endsOn: string | null
  doorsTime: string | null
  city: string | null
  venueName: string | null
  venueAddress: string | null
  venueMapUrl: string | null
  currency: string
  /** AJ-1 · a idade mínima do evento, ou nulo quando não há. */
  minAge: number | null
  pickup: EventPickup
  tickets: CaseTicket[]
}

/**
 * AJ-1 · a idade de alguém numa data: anos completos. Nascido a 20/08/2010,
 * a 13/08/2027 tem 16 (ainda não fez os 17). `null` sem as duas datas.
 */
export function ageOn(birthDate: string | null | undefined, onDate: string | null | undefined): number | null {
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDate ?? "")
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(onDate ?? "")
  if (!b || !d) return null
  let age = Number(d[1]) - Number(b[1])
  if (Number(d[2]) < Number(b[2]) || (Number(d[2]) === Number(b[2]) && Number(d[3]) < Number(b[3]))) age -= 1
  return age >= 0 ? age : null
}

export interface AgeWarning {
  name: string
  age: number
  minAge: number
}

/**
 * AJ-1 · os passageiros que terão menos do que a idade mínima **no dia de
 * início do evento**. É um aviso, não um bloqueio: o agente confirma que viu.
 * Um passageiro sem data de nascimento não entra (não há como calcular).
 */
export function underagePassengers(
  passengers: readonly { first_name: string; last_name: string; birth_date: string | null }[],
  event: { minAge: number | null; startsOn: string | null } | null | undefined
): AgeWarning[] {
  if (!event?.minAge || !event.startsOn) return []
  const out: AgeWarning[] = []
  for (const p of passengers) {
    const age = ageOn(p.birth_date, event.startsOn)
    if (age !== null && age < event.minAge) {
      out.push({ name: `${p.first_name} ${p.last_name}`.trim(), age, minAge: event.minAge })
    }
  }
  return out
}

/** O total das entradas que ainda contam para o preço do pacote. */
export function ticketsTotal(tickets: readonly Pick<CaseTicket, "status" | "unitPrice">[]): number {
  return tickets
    .filter((ticket) => ticket.status !== "released" && ticket.status !== "annulled")
    .reduce((sum, ticket) => sum + ticket.unitPrice, 0)
}

/** "2 × Geral · 1 × Zona VIP", só com as entradas que ainda contam. */
export function ticketsLabel(
  tickets: readonly { typeId: string; typeName: string; unitPrice: number; status?: TicketStatus }[]
): string {
  return ticketLines(tickets.filter((ticket) => ticket.status !== "released" && ticket.status !== "annulled"))
    .map((line) => `${line.count} × ${line.name}`)
    .join(" · ")
}

// ── datas e levantamento, em texto (o ecrã, o email e o PDF) ─────────────────

function fmtDay(iso: string | null, localeTag: string, withYear = true): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ""
  return new Intl.DateTimeFormat(localeTag, {
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(`${iso}T12:00:00Z`))
}

/** "13 – 14 de agosto de 2027" (ou um dia só). */
export function eventDatesLabel(startsOn: string | null, endsOn: string | null, localeTag: string): string {
  if (!startsOn) return ""
  if (!endsOn || endsOn === startsOn) return fmtDay(startsOn, localeTag)
  const sameMonth = startsOn.slice(0, 7) === endsOn.slice(0, 7)
  if (sameMonth) {
    const first = new Intl.DateTimeFormat(localeTag, { day: "numeric", timeZone: "UTC" }).format(
      new Date(`${startsOn}T12:00:00Z`)
    )
    return `${first} – ${fmtDay(endsOn, localeTag)}`
  }
  return `${fmtDay(startsOn, localeTag, startsOn.slice(0, 4) !== endsOn.slice(0, 4))} – ${fmtDay(endsOn, localeTag)}`
}

/** As linhas do levantamento, em texto simples (o PDF, o email e o ecrã). */
export function pickupLines(event: Pick<CaseEvent, "pickup">, t: (key: string, values?: Record<string, string | number>) => string, localeTag: string): string[] {
  const p = event.pickup
  const lines: string[] = []
  if (p.place) lines.push(p.place)
  if (p.address) lines.push(p.address)
  for (const slot of p.hours) {
    const day = fmtDay(slot.day, localeTag, false)
    lines.push(
      slot.to
        ? t("events.pickup.hours", { day, from: slot.from, to: slot.to })
        : t("events.pickup.hoursFrom", { day, from: slot.from })
    )
  }
  if (p.zone) lines.push(t("events.pickup.zone", { zone: p.zone }))
  if (p.phones.length) lines.push(t("events.pickup.phones", { phones: p.phones.join(" · ") }))
  if (p.instructions) lines.push(p.instructions)
  return lines
}

/** O evento de um pedido, como a página do cliente o recebe. */
export interface PcEventView extends CaseEvent {
  /** O QR de cada entrada emitida (data URL), por id da entrada. */
  qr: Record<string, string>
}
