/**
 * WeeFly · Eventos VIP · acesso a dados (migração 0045).
 *
 * A mesma divisão do resto: o back-office lê pelo cliente da sessão, com o
 * RLS a guardar a fronteira entre empresas; o link público e o cliente final
 * leem pela service role, porque não têm sessão. Escrever é sempre pela
 * service role, depois de a acção verificar quem pede (`actions/events`).
 *
 * A contagem (EVT-07) vive na base de dados: `event_reserve_tickets` bloqueia
 * as linhas dos tipos e só então conta. Aqui não se soma nem se subtrai nada
 * antes de escrever — só se pede e se lê a resposta.
 *
 * Numa base sem a 0045 todas as leituras devolvem "não há evento": o resto do
 * Concierge continua exactamente como estava.
 *
 * SÓ SERVIDOR.
 */

import { randomBytes, randomInt, randomUUID } from "crypto"
import type { SupabaseClient } from "@supabase/supabase-js"

import { createAdminClient } from "@/utils/supabase/admin"
import type { BoIdentity } from "@/lib/bo-access"
import type { BoScope } from "@/lib/bo-scope"
import { hasChannel } from "@/lib/channels"
import {
  EVENT_HOLD_HOURS,
  normalisePickup,
  ticketsTotal,
  TICKET_QR_STATUSES,
  type CaseEvent,
  type CaseTicket,
  type EventAdmin,
  type EventPhoto,
  type EventSummary,
  type EventTicketType,
  type TicketStatus,
} from "@/lib/events-shared"

type Admin = NonNullable<ReturnType<typeof createAdminClient>>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Tabela, coluna ou função que ainda não existe: a 0045 não foi aplicada. */
const NOT_MIGRATED = new Set(["42P01", "42703", "42883", "PGRST200", "PGRST202", "PGRST204", "PGRST205"])

export function eventsNotMigrated(error: { code?: string } | null | undefined): boolean {
  return NOT_MIGRATED.has(error?.code ?? "")
}

const EVENT_COLUMNS = `
  id, partner_id, name, slug, lineup, description, starts_on, ends_on, doors_time,
  city, airport, venue_name, venue_address, venue_map_url, cover_large, cover_small,
  cover_wide, poster_url, programme,
  organiser_name, organiser_contact, min_age, currency, refund_policy, pickup,
  status, created_by_email, created_at`

function eventFromRow(row: Record<string, any>): EventAdmin {
  const partner = Array.isArray(row.partner) ? row.partner[0] : row.partner
  return {
    id: row.id,
    partnerId: row.partner_id,
    partnerName: partner?.commercial_name ?? null,
    name: row.name,
    slug: row.slug,
    lineup: row.lineup ?? null,
    description: row.description ?? null,
    startsOn: row.starts_on ?? null,
    endsOn: row.ends_on ?? null,
    doorsTime: row.doors_time ? String(row.doors_time).slice(0, 5) : null,
    city: row.city ?? null,
    airport: row.airport ?? null,
    venueName: row.venue_name ?? null,
    venueAddress: row.venue_address ?? null,
    venueMapUrl: row.venue_map_url ?? null,
    coverLarge: row.cover_large ?? null,
    coverSmall: row.cover_small ?? null,
    coverWide: row.cover_wide ?? null,
    posterUrl: row.poster_url ?? null,
    programme: row.programme ?? null,
    organiserName: row.organiser_name ?? null,
    organiserContact: row.organiser_contact ?? null,
    minAge: row.min_age ?? null,
    currency: String(row.currency ?? "EUR").trim(),
    refundPolicy: row.refund_policy ?? null,
    pickup: normalisePickup(row.pickup),
    status: row.status,
    createdByEmail: row.created_by_email ?? null,
    createdAt: row.created_at,
  }
}

/** Sem o que só o back-office vê (o organizador, quem criou). */
function publicEvent(event: EventAdmin): EventSummary {
  const { organiserName: _n, organiserContact: _c, createdByEmail: _e, partnerName: _p, ...rest } = event
  return rest
}

/**
 * EVT-01 · "novo item no menu do administrador": quem cria e gere eventos é o
 * administrador da empresa (ou da WeeFly). Os outros veem, e entregam pulseiras.
 */
export function canManageEvents(identity: BoIdentity | null | undefined): boolean {
  if (!identity) return false
  if (identity.profile) return identity.profile.backoffice !== false && identity.profile.manageUsers !== "none"
  return identity.role === "admin"
}

// ── tipos de entrada e contagem ──────────────────────────────────────────────

interface Counts {
  held: number
  issued: number
  taken: number
}

async function countsOf(admin: Admin, eventId: string): Promise<Map<string, Counts>> {
  const counts = new Map<string, Counts>()
  const { data, error } = await admin.rpc("event_ticket_counts", { p_event: eventId })
  if (error) {
    if (!eventsNotMigrated(error)) console.error("[events] contagem ilegível:", error.message)
    return counts
  }
  for (const row of (data ?? []) as Record<string, any>[]) {
    counts.set(String(row.ticket_type_id), {
      held: Number(row.held ?? 0),
      issued: Number(row.issued ?? 0),
      taken: Number(row.taken ?? 0),
    })
  }
  return counts
}

function typeFromRow(row: Record<string, any>, counts: Map<string, Counts>): EventTicketType {
  const count = counts.get(row.id) ?? { held: 0, issued: 0, taken: 0 }
  const capacity = Number(row.capacity ?? 0)
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    price: Number(row.price ?? 0),
    capacity,
    position: Number(row.position ?? 0),
    active: row.active !== false,
    held: count.held,
    issued: count.issued,
    available: Math.max(0, capacity - count.taken),
  }
}

/** Os tipos de um evento, com a contagem viva. `db` já viu o evento. */
async function typesOf(db: SupabaseClient | Admin, eventId: string): Promise<EventTicketType[]> {
  const admin = createAdminClient()
  const { data, error } = await (db as SupabaseClient)
    .from("event_ticket_types")
    .select("id, name, description, price, capacity, position, active")
    .eq("event_id", eventId)
    .order("position")
    .order("created_at")
  if (error) {
    if (!eventsNotMigrated(error)) console.error("[events] tipos ilegíveis:", error.message)
    return []
  }
  const counts = admin ? await countsOf(admin, eventId) : new Map<string, Counts>()
  return ((data ?? []) as Record<string, any>[]).map((row) => typeFromRow(row, counts))
}

/** A galeria de um evento, pela ordem que o administrador lhe deu. */
export async function listEventPhotos(db: SupabaseClient | Admin, eventId: string): Promise<EventPhoto[]> {
  const { data, error } = await db
    .from("event_photos")
    .select("id, url, thumb_url, title, caption")
    .eq("event_id", eventId)
    .order("position")
    .order("created_at")
  if (error) {
    if (!eventsNotMigrated(error)) console.error("[events] galeria ilegível:", error.message)
    return []
  }
  return ((data ?? []) as Record<string, any>[]).map((row) => ({
    id: row.id,
    url: row.url,
    thumbUrl: row.thumb_url,
    title: row.title ?? null,
    caption: row.caption ?? null,
  }))
}

// ── back-office ──────────────────────────────────────────────────────────────

export interface EventWithTypes {
  event: EventAdmin
  types: EventTicketType[]
}

/** Os eventos da empresa da sessão (o master, na área "todas", vê todos). */
export async function listEvents(scope: BoScope | null): Promise<EventWithTypes[]> {
  if (!scope) return []
  let query = scope.db
    .from("events")
    .select(`${EVENT_COLUMNS}, partner:partners(commercial_name)`)
    .order("starts_on", { ascending: false, nullsFirst: true })
    .limit(200)
  if (scope.partnerId) query = query.eq("partner_id", scope.partnerId)
  const { data, error } = await query
  if (error) {
    if (!eventsNotMigrated(error)) console.error("[events] lista ilegível:", error.message)
    return []
  }
  const events = ((data ?? []) as unknown as Record<string, any>[]).map(eventFromRow)
  return Promise.all(events.map(async (event) => ({ event, types: await typesOf(scope.db, event.id) })))
}

/** Um evento, se a sessão o vir e for da empresa dela. */
export async function getEventForScope(scope: BoScope | null, id: string): Promise<EventWithTypes | null> {
  if (!scope || !UUID.test(id)) return null
  let query = scope.db.from("events").select(`${EVENT_COLUMNS}, partner:partners(commercial_name)`).eq("id", id)
  if (scope.partnerId) query = query.eq("partner_id", scope.partnerId)
  const { data, error } = await query.maybeSingle()
  if (error || !data) return null
  const event = eventFromRow(data as unknown as Record<string, any>)
  return { event, types: await typesOf(scope.db, event.id) }
}

export interface EventTicketRow {
  id: string
  code: string
  status: TicketStatus
  typeId: string
  typeName: string
  unitPrice: number
  currency: string
  holderName: string | null
  position: number
  caseId: string | null
  reference: string | null
  clientName: string | null
  heldUntil: string | null
  issuedAt: string | null
  collectedAt: string | null
  collectedByEmail: string | null
}

/**
 * EVT-12 · as entradas de um evento, para o balcão dos levantamentos e para a
 * lista do organizador. `scope` já abriu o evento (`getEventForScope`).
 */
export async function listEventTickets(
  scope: BoScope,
  eventId: string,
  opts: { statuses?: readonly TicketStatus[] } = {}
): Promise<EventTicketRow[]> {
  let query = scope.db
    .from("event_tickets")
    .select(
      `id, code, status, ticket_type_id, unit_price, currency, holder_name, position, case_id,
       held_until, issued_at, collected_at, collected_by_email,
       type:event_ticket_types(name),
       booking_case:booking_cases(id, trip_request:trip_requests(reference), lead:leads(full_name))`
    )
    .eq("event_id", eventId)
    .order("created_at")
    .limit(5000)
  if (opts.statuses?.length) query = query.in("status", opts.statuses as string[])
  const { data, error } = await query
  if (error) {
    if (!eventsNotMigrated(error)) console.error("[events] entradas ilegíveis:", error.message)
    return []
  }
  const one = <T,>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? (value[0] ?? null) : (value ?? null))
  return ((data ?? []) as unknown as Record<string, any>[]).map((row) => {
    const bookingCase = one<Record<string, any>>(row.booking_case)
    const trip = one<Record<string, any>>(bookingCase?.trip_request)
    const lead = one<Record<string, any>>(bookingCase?.lead)
    return {
      id: row.id,
      code: row.code,
      status: row.status,
      typeId: row.ticket_type_id,
      typeName: one<Record<string, any>>(row.type)?.name ?? "",
      unitPrice: Number(row.unit_price ?? 0),
      currency: String(row.currency ?? "").trim(),
      holderName: row.holder_name ?? null,
      position: Number(row.position ?? 0),
      caseId: row.case_id ?? null,
      reference: trip?.reference ?? null,
      clientName: lead?.full_name ?? null,
      heldUntil: row.held_until ?? null,
      issuedAt: row.issued_at ?? null,
      collectedAt: row.collected_at ?? null,
      collectedByEmail: row.collected_by_email ?? null,
    }
  })
}

// ── o link público ───────────────────────────────────────────────────────────

export interface PublicEvent {
  event: EventSummary
  types: EventTicketType[]
  photos: EventPhoto[]
  /** A empresa que vende, para a marca da página e a fila do pedido. */
  partner: { id: string; slug: string; isOperator: boolean }
}

/**
 * EVT-05 · o evento de um link. Um rascunho não existe para o público, e um
 * evento de uma empresa suspensa ou sem o canal Eventos VIP também não
 * (EVT-14).
 */
export async function getPublicEvent(slug: string): Promise<PublicEvent | null> {
  const admin = createAdminClient()
  if (!admin || !/^[a-z0-9-]{2,80}$/.test(slug)) return null
  const { data, error } = await admin
    .from("events")
    .select(`${EVENT_COLUMNS}, partner:partners(id, slug, is_operator, status, channels)`)
    .eq("slug", slug)
    .maybeSingle()
  if (error) {
    if (!eventsNotMigrated(error)) console.error("[events] evento público ilegível:", error.message)
    return null
  }
  if (!data) return null
  const row = data as unknown as Record<string, any>
  const partner = Array.isArray(row.partner) ? row.partner[0] : row.partner
  if (row.status === "draft") return null
  if (!partner || partner.status !== "active" || !hasChannel(partner.channels, "EVT")) return null
  const event = eventFromRow(row)
  const [allTypes, photos] = await Promise.all([typesOf(admin, event.id), listEventPhotos(admin, event.id)])
  const types = allTypes.filter((type) => type.active)
  return {
    event: publicEvent(event),
    types,
    photos,
    partner: { id: partner.id, slug: partner.slug, isOperator: Boolean(partner.is_operator) },
  }
}

// ── EVT-07 · reter ───────────────────────────────────────────────────────────

/* Sem 0/O nem 1/I: o código é lido em voz alta e escrito à mão no balcão. */
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"

/** EVT-11 · `EVT-7K2M-9QXA`: oito caracteres aleatórios, sem dados pessoais. */
export function mintTicketCode(): string {
  let body = ""
  for (let i = 0; i < 8; i += 1) body += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
  return `EVT-${body.slice(0, 4)}-${body.slice(4)}`
}

export type ReserveResult =
  | { ok: true; holdKey: string; heldUntil: string }
  | { ok: false; reason: "sold_out"; typeId: string | null }
  | { ok: false; reason: "unavailable" | "bad_type" | "failed" }

/**
 * Reter uma entrada por pessoa, do tipo que cada uma escolheu — tudo ou nada,
 * numa só transação com os tipos bloqueados (`event_reserve_tickets`).
 *
 * Devolve a chave do gesto: as entradas ficam sem caso até o pedido existir
 * (`attachHold`), e se o pedido falhar soltam-se com `releaseHold`.
 */
export async function reserveTickets(eventId: string, typeIds: string[]): Promise<ReserveResult> {
  const admin = createAdminClient()
  if (!admin || !UUID.test(eventId) || typeIds.length === 0 || !typeIds.every((id) => UUID.test(id))) {
    return { ok: false, reason: "failed" }
  }
  const holdKey = randomUUID()
  const heldUntil = new Date(Date.now() + EVENT_HOLD_HOURS * 3_600_000).toISOString()

  /* O código é único na base; uma colisão em 32^8 repete-se com códigos novos. */
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { error } = await admin.rpc("event_reserve_tickets", {
      p_event: eventId,
      p_types: typeIds,
      p_codes: typeIds.map(() => mintTicketCode()),
      p_hold_key: holdKey,
      p_held_until: heldUntil,
    })
    if (!error) return { ok: true, holdKey, heldUntil }
    const message = error.message ?? ""
    if (message.includes("EVT_SOLD_OUT")) {
      const typeId = message.match(/EVT_SOLD_OUT:([0-9a-f-]{36})/i)?.[1] ?? null
      return { ok: false, reason: "sold_out", typeId }
    }
    if (message.includes("EVT_UNAVAILABLE")) return { ok: false, reason: "unavailable" }
    if (message.includes("EVT_BAD_TYPE")) return { ok: false, reason: "bad_type" }
    if (error.code !== "23505") {
      console.error("[events] retenção falhou:", message)
      return { ok: false, reason: "failed" }
    }
  }
  return { ok: false, reason: "failed" }
}

/** O pedido nasceu: as entradas retidas passam a ser dele, e ele do evento. */
export async function attachHold(holdKey: string, caseId: string, eventId: string): Promise<boolean> {
  const admin = createAdminClient()
  if (!admin) return false
  const { error: caseError } = await admin.from("booking_cases").update({ event_id: eventId }).eq("id", caseId)
  if (caseError) {
    console.error("[events] caso sem evento:", caseError.message)
    return false
  }
  const { error } = await admin.from("event_tickets").update({ case_id: caseId }).eq("hold_key", holdKey)
  if (error) {
    console.error("[events] entradas sem caso:", error.message)
    return false
  }
  return true
}

/** O pedido não chegou a nascer: as entradas voltam a contar como livres. */
export async function releaseHold(holdKey: string, reason = "request_failed"): Promise<void> {
  const admin = createAdminClient()
  if (!admin) return
  const { error } = await admin
    .from("event_tickets")
    .update({ status: "released", released_at: new Date().toISOString(), release_reason: reason, held_until: null })
    .eq("hold_key", holdKey)
    .eq("status", "held")
  if (error) console.error("[events] retenção por soltar:", error.message)
}

/** O processo de 5 em 5 minutos (`/api/events/release`). */
export async function releaseExpiredHolds(): Promise<number | null> {
  const admin = createAdminClient()
  if (!admin) return null
  const { data, error } = await admin.rpc("event_release_expired")
  if (error) {
    if (!eventsNotMigrated(error)) console.error("[events] libertação falhou:", error.message)
    return null
  }
  return Number(data ?? 0)
}

// ── o caso de um evento ──────────────────────────────────────────────────────

/**
 * O evento e as entradas de um caso. Nulo quando o caso não é de um evento —
 * que é o caso de todos os pedidos que não vieram de um link de evento.
 *
 * `withCodes` falso esconde todos os códigos; verdadeiro mostra só os das
 * entradas emitidas: "antes da emissão o QR não aparece em lado nenhum".
 */
export async function getCaseEvent(caseId: string, opts: { withCodes?: boolean } = {}): Promise<CaseEvent | null> {
  const admin = createAdminClient()
  if (!admin || !UUID.test(caseId)) return null
  const { data, error } = await admin
    .from("event_tickets")
    .select(
      `id, position, ticket_type_id, unit_price, currency, status, code, holder_name, held_until, collected_at,
       type:event_ticket_types(name),
       event:events(id, slug, name, starts_on, ends_on, doors_time, city, venue_name, venue_address, venue_map_url, currency, min_age, pickup)`
    )
    .eq("case_id", caseId)
    .order("position")
  if (error) {
    if (!eventsNotMigrated(error)) console.error("[events] entradas do caso ilegíveis:", error.message)
    return null
  }
  const rows = (data ?? []) as unknown as Record<string, any>[]
  if (rows.length === 0) return null
  const one = <T,>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? (value[0] ?? null) : (value ?? null))
  const event = one<Record<string, any>>(rows[0].event)
  if (!event) return null
  const now = Date.now()
  const tickets: CaseTicket[] = rows.map((row) => {
    /* Uma retenção vencida já não segura lugar nenhum: mostra-se Libertada
       mesmo antes de o processo de 5 em 5 minutos lhe mudar o estado. */
    const lapsed = row.status === "held" && row.held_until && Date.parse(row.held_until) <= now
    const status: TicketStatus = lapsed ? "released" : row.status
    const showCode = Boolean(opts.withCodes) && TICKET_QR_STATUSES.includes(status)
    return {
      id: row.id,
      position: Number(row.position ?? 0),
      typeId: row.ticket_type_id,
      typeName: one<Record<string, any>>(row.type)?.name ?? "",
      unitPrice: Number(row.unit_price ?? 0),
      currency: String(row.currency ?? "").trim(),
      status,
      code: showCode ? row.code : null,
      holderName: row.holder_name ?? null,
      heldUntil: row.held_until ?? null,
      collectedAt: row.collected_at ?? null,
    }
  })
  return {
    eventId: event.id,
    slug: event.slug,
    name: event.name,
    startsOn: event.starts_on ?? null,
    endsOn: event.ends_on ?? null,
    doorsTime: event.doors_time ? String(event.doors_time).slice(0, 5) : null,
    city: event.city ?? null,
    venueName: event.venue_name ?? null,
    venueAddress: event.venue_address ?? null,
    venueMapUrl: event.venue_map_url ?? null,
    currency: String(event.currency ?? "EUR").trim(),
    minAge: typeof event.min_age === "number" ? event.min_age : null,
    pickup: normalisePickup(event.pickup),
    tickets,
  }
}

/**
 * EVT-08 · "o sistema soma sozinho as entradas a cada oferta".
 *
 * O total das entradas de um caso, na moeda do evento. Zero para um caso sem
 * evento. É uma leitura pequena, por índice, e falha em silêncio numa base
 * sem a 0045 — as ofertas de todos os outros pedidos ficam como estavam.
 */
export async function caseTicketsAmount(caseId: string): Promise<{ amount: number; currency: string } | null> {
  const admin = createAdminClient()
  if (!admin || !UUID.test(caseId)) return null
  const { data, error } = await admin
    .from("event_tickets")
    .select("unit_price, currency, status")
    .eq("case_id", caseId)
  if (error || !data || data.length === 0) return null
  const rows = data as { unit_price: number; currency: string; status: TicketStatus }[]
  return {
    amount: ticketsTotal(rows.map((row) => ({ status: row.status, unitPrice: Number(row.unit_price) }))),
    currency: String(rows[0].currency ?? "").trim(),
  }
}

/**
 * EVT-08 · ao publicar a oferta: as entradas do caso voltam a ficar seguras
 * até `until`. Falso quando alguma já foi libertada e já não cabe — aí a
 * oferta não se publica.
 */
export async function reholdCaseTickets(caseId: string, until: Date): Promise<boolean> {
  const admin = createAdminClient()
  if (!admin) return false
  const { data, error } = await admin.rpc("event_rehold_case", { p_case: caseId, p_until: until.toISOString() })
  if (error) {
    console.error("[events] nova retenção falhou:", error.message)
    return false
  }
  return data === true
}

/** EVT-13 · o valor bruto das entradas emitidas, por tipo. */
export interface EventRevenueLine {
  typeId: string
  name: string
  unitPrice: number
  count: number
  amount: number
}

export function eventRevenue(tickets: readonly EventTicketRow[]): { lines: EventRevenueLine[]; total: number } {
  const lines = new Map<string, EventRevenueLine>()
  for (const ticket of tickets) {
    if (ticket.status !== "issued" && ticket.status !== "collected") continue
    const key = `${ticket.typeId}:${ticket.unitPrice}`
    const line = lines.get(key) ?? { typeId: ticket.typeId, name: ticket.typeName, unitPrice: ticket.unitPrice, count: 0, amount: 0 }
    line.count += 1
    line.amount += ticket.unitPrice
    lines.set(key, line)
  }
  const list = Array.from(lines.values()).sort((a, b) => a.name.localeCompare(b.name))
  return { lines: list, total: list.reduce((sum, line) => sum + line.amount, 0) }
}

/** Um nome de ficheiro novo a cada upload: o browser guarda imagens pelo endereço. */
export function coverFileStem(eventId: string): string {
  return mediaFileStem(eventId, "cover")
}

/** O mesmo para o cartaz e para as fotografias da galeria. */
export function mediaFileStem(eventId: string, kind: "cover" | "poster" | "photo"): string {
  return `events/${eventId}/${kind}-${randomBytes(4).toString("hex")}`
}
