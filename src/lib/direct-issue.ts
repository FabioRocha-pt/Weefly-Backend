/**
 * WeeFly · EMD · Emissão direta — o lado do servidor.
 *
 * "Uma forma de a WeeFly Global registar e enviar um bilhete sem passar pelo
 * fluxo do Concierge." Aqui vive quem pode (EMD-01), as leituras da lista e da
 * ficha, a pesquisa de clientes (EMD-02), a pré-visualização do PDF (EMD-03)
 * e o registo de auditoria (EMD-08).
 *
 * Tudo pela service role, e só depois de `directIssueActor()` confirmar que a
 * sessão é da empresa operadora e tem a permissão: as tabelas da emissão
 * direta não se escrevem de mais lado nenhum.
 */

import { createAdminClient } from "@/utils/supabase/admin"
import { boIdentity, type BoIdentity } from "@/lib/bo-access"
import { clientBrandForPartner } from "@/lib/brand"
import { CARRIERS } from "@/lib/pc/catalog"
import { airlineName } from "@/lib/airlines-catalog"
import { loadAirlines } from "@/lib/airlines-server"
import { caseClientUrl } from "@/lib/site-url"
import {
  ticketBrandFrom,
  ticketDocumentNumber,
  type TicketData,
  type TicketPassenger,
  type TicketSegment,
} from "@/lib/tickets/data"
import { airportTimeZone, cityFor, flightMinutes, localToUtc } from "@/lib/tickets/places"
import {
  normalizePayload,
  type DirectPayload,
  type DirectPaymentStatus,
  type DirectStatus,
} from "@/lib/direct-issue-shared"

type Admin = NonNullable<ReturnType<typeof createAdminClient>>

export const DIRECT_PROOF_BUCKET = "payment-proofs"

// ── Quem pode (EMD-01) ───────────────────────────────────────────────────────

export interface DirectActor {
  identity: BoIdentity
  partnerId: string
  admin: Admin
}

/** A permissão vale só dentro da empresa operadora (WeeFly Global). */
export function mayDirectIssue(identity: BoIdentity | null): boolean {
  return Boolean(identity?.tenant?.isOperator && identity.directIssue === true)
}

export async function directIssueActor(): Promise<DirectActor | null> {
  const identity = await boIdentity()
  if (!identity || !mayDirectIssue(identity) || !identity.tenant) return null
  const admin = createAdminClient()
  if (!admin) return null
  return { identity, partnerId: identity.tenant.partnerId, admin }
}

// ── As leituras ──────────────────────────────────────────────────────────────

export interface DirectIssue {
  id: string
  partnerId: string
  status: DirectStatus
  payload: DirectPayload
  clientName: string | null
  clientEmail: string | null
  clientPhone: string | null
  contactOrigin: string | null
  vipClientId: string | null
  caseId: string | null
  caseToken: string | null
  reference: string | null
  pnr: string | null
  currency: string | null
  cost: number | null
  price: number | null
  serviceFee: number
  margin: number | null
  paymentStatus: DirectPaymentStatus | null
  paymentMethod: string | null
  paymentDate: string | null
  paymentReference: string | null
  paymentProofPath: string | null
  paymentProofName: string | null
  expectedDate: string | null
  createdByEmail: string
  issuedAt: string | null
  issuedByEmail: string | null
  issuedByLabel: string | null
  voidedAt: string | null
  voidedByEmail: string | null
  voidReason: string | null
  replacesId: string | null
  createdAt: string
  updatedAt: string
}

const COLUMNS = `id, partner_id, status, payload, client_name, client_email, client_phone,
  contact_origin, vip_client_id, case_id, reference, pnr, currency, cost, price, service_fee,
  margin, payment_status, payment_method, payment_date, payment_reference, payment_proof_path,
  payment_proof_name, expected_date, created_by_email, issued_at, issued_by_email,
  issued_by_label, voided_at, voided_by_email, void_reason, replaces_id, created_at, updated_at,
  case:booking_cases (token)`

const num = (v: unknown): number | null => (v == null ? null : Number(v))

function fromRow(r: Record<string, any>): DirectIssue {
  const linked = Array.isArray(r.case) ? r.case[0] : r.case
  const payload = normalizePayload(r.payload)
  return {
    id: String(r.id),
    partnerId: String(r.partner_id),
    status: r.status as DirectStatus,
    payload,
    /* Num rascunho o nome ainda só vive no formulário. */
    clientName: (r.client_name as string | null) ?? (payload.client.name || null),
    clientEmail: (r.client_email as string | null) ?? (payload.client.email || null),
    clientPhone: (r.client_phone as string | null) ?? null,
    contactOrigin: (r.contact_origin as string | null) ?? null,
    vipClientId: (r.vip_client_id as string | null) ?? null,
    caseId: (r.case_id as string | null) ?? null,
    caseToken: (linked?.token as string | undefined) ?? null,
    reference: (r.reference as string | null) ?? null,
    pnr: (r.pnr as string | null) ?? (payload.pnr || null),
    currency: (r.currency as string | null) ?? payload.currency,
    cost: num(r.cost) ?? payload.cost,
    price: num(r.price) ?? payload.price,
    serviceFee: r.status === "draft" ? payload.fee : Number(r.service_fee ?? 0),
    margin: num(r.margin),
    paymentStatus: (r.payment_status as DirectPaymentStatus | null) ?? null,
    paymentMethod: (r.payment_method as string | null) ?? null,
    paymentDate: (r.payment_date as string | null) ?? null,
    paymentReference: (r.payment_reference as string | null) ?? null,
    paymentProofPath: (r.payment_proof_path as string | null) ?? null,
    paymentProofName: (r.payment_proof_name as string | null) ?? null,
    expectedDate: (r.expected_date as string | null) ?? null,
    createdByEmail: String(r.created_by_email ?? ""),
    issuedAt: (r.issued_at as string | null) ?? null,
    issuedByEmail: (r.issued_by_email as string | null) ?? null,
    issuedByLabel: (r.issued_by_label as string | null) ?? null,
    voidedAt: (r.voided_at as string | null) ?? null,
    voidedByEmail: (r.voided_by_email as string | null) ?? null,
    voidReason: (r.void_reason as string | null) ?? null,
    replacesId: (r.replaces_id as string | null) ?? null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }
}

export type DirectListFilter = "all" | "receivable" | "drafts" | "voided"

export async function listDirectIssues(actor: DirectActor, filter: DirectListFilter = "all"): Promise<DirectIssue[]> {
  let q = actor.admin
    .from("direct_issues")
    .select(COLUMNS)
    .eq("partner_id", actor.partnerId)
    .limit(500)
  if (filter === "receivable") {
    q = q.eq("status", "issued").eq("payment_status", "receivable").order("expected_date", { ascending: true })
  } else if (filter === "drafts") {
    q = q.eq("status", "draft").order("updated_at", { ascending: false })
  } else if (filter === "voided") {
    q = q.eq("status", "voided").order("voided_at", { ascending: false })
  } else {
    q = q.neq("status", "draft").order("issued_at", { ascending: false })
  }
  const { data, error } = await q
  if (error) {
    console.error("[direct-issue] lista falhou:", error.message)
    return []
  }
  return ((data ?? []) as Record<string, any>[]).map(fromRow)
}

export async function loadDirectIssue(actor: DirectActor, id: string): Promise<DirectIssue | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data, error } = await actor.admin
    .from("direct_issues")
    .select(COLUMNS)
    .eq("id", id)
    .eq("partner_id", actor.partnerId)
    .maybeSingle()
  if (error) console.error("[direct-issue] leitura falhou:", error.message)
  return data ? fromRow(data as Record<string, any>) : null
}

/** A emissão que substituiu esta (a anulada aponta para a frente por aqui). */
export async function replacementOf(actor: DirectActor, id: string): Promise<DirectIssue | null> {
  const { data } = await actor.admin
    .from("direct_issues")
    .select(COLUMNS)
    .eq("replaces_id", id)
    .eq("partner_id", actor.partnerId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  return data ? fromRow(data as Record<string, any>) : null
}

// ── Auditoria (EMD-08) ───────────────────────────────────────────────────────

export type DirectLogAction =
  | "draft_created"
  | "draft_saved"
  | "issued"
  | "sent_email"
  | "downloaded"
  | "link_copied"
  | "voided"
  | "payment_marked"

export interface DirectLogEntry {
  id: string
  action: DirectLogAction
  actorEmail: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  detail: string | null
  createdAt: string
}

export async function logDirectIssue(
  actor: DirectActor,
  input: {
    issueId: string
    action: DirectLogAction
    before?: Record<string, unknown> | null
    after?: Record<string, unknown> | null
    detail?: string | null
  }
): Promise<void> {
  const { error } = await actor.admin.from("direct_issue_log").insert({
    issue_id: input.issueId,
    action: input.action,
    actor_user_id: actor.identity.userId,
    actor_email: actor.identity.email,
    before: input.before ?? null,
    after: input.after ?? null,
    detail: input.detail ?? null,
  })
  if (error) console.error("[direct-issue] auditoria não escrita:", input.action, error.message)
}

export async function listDirectLog(actor: DirectActor, issueId: string): Promise<DirectLogEntry[]> {
  const { data } = await actor.admin
    .from("direct_issue_log")
    .select("id, action, actor_email, before, after, detail, created_at")
    .eq("issue_id", issueId)
    .order("created_at", { ascending: false })
    .limit(200)
  return ((data ?? []) as Record<string, any>[]).map((r) => ({
    id: String(r.id),
    action: r.action as DirectLogAction,
    actorEmail: String(r.actor_email),
    before: (r.before as Record<string, unknown> | null) ?? null,
    after: (r.after as Record<string, unknown> | null) ?? null,
    detail: (r.detail as string | null) ?? null,
    createdAt: String(r.created_at),
  }))
}

/** Os valores que a auditoria compara, tirados do formulário de um rascunho. */
export function draftSnapshot(p: DirectPayload): Record<string, unknown> {
  return {
    client: p.client.name,
    pnr: p.pnr,
    currency: p.currency,
    cost: p.cost,
    price: p.price,
    service_fee: p.fee,
    payment_status: p.payment.status || null,
    passengers: p.passengers.length,
    segments: p.segments.length,
  }
}

// ── Pesquisa de clientes (EMD-02) ────────────────────────────────────────────

export interface DirectClientHit {
  kind: "vip" | "lead"
  id: string
  name: string
  email: string
  dialCode: string
  phone: string
  country: string
  locale: string
}

export interface DirectKnownPassenger {
  firstName: string
  lastName: string
  birthDate: string
  type: "adult" | "child" | "infant"
}

/* Uma vírgula ou um parêntese partiam o filtro `or` do PostgREST. */
const likeTerm = (q: string) => q.replace(/[,()%*\\]/g, " ").trim()

export async function searchDirectClients(actor: DirectActor, query: string): Promise<DirectClientHit[]> {
  const term = likeTerm(query).slice(0, 60)
  if (term.length < 2) return []
  const pattern = `%${term}%`
  const digits = term.replace(/\D/g, "")

  const [vips, leads] = await Promise.all([
    actor.admin
      .from("vip_clients")
      .select("id, name, email, phone, locale")
      .eq("partner_id", actor.partnerId)
      .eq("active", true)
      .or(`name.ilike.${pattern},email.ilike.${pattern}${digits.length >= 3 ? `,phone.ilike.%${digits}%` : ""}`)
      .limit(6),
    actor.admin
      .from("leads")
      .select("id, full_name, email, phone_prefix, phone, phone_country, locale")
      .eq("partner_id", actor.partnerId)
      .or(`full_name.ilike.${pattern},email.ilike.${pattern}${digits.length >= 3 ? `,phone.ilike.%${digits}%` : ""}`)
      .order("updated_at", { ascending: false })
      .limit(8),
  ])

  const { splitPhone, COUNTRY_BY_ISO } = await import("@/lib/countries")
  const out: DirectClientHit[] = []
  for (const v of (vips.data ?? []) as Record<string, any>[]) {
    const split = v.phone ? splitPhone(String(v.phone)) : null
    out.push({
      kind: "vip",
      id: String(v.id),
      name: String(v.name ?? ""),
      email: String(v.email ?? ""),
      dialCode: split ? (COUNTRY_BY_ISO[split.iso]?.dial ?? "") : "",
      phone: split?.national ?? "",
      country: split?.iso ?? "",
      locale: String(v.locale ?? "pt"),
    })
  }
  const vipEmails = new Set(out.map((h) => h.email).filter(Boolean))
  for (const l of (leads.data ?? []) as Record<string, any>[]) {
    /* O VIP já lá está: o lead dele é a mesma pessoa. */
    if (vipEmails.has(String(l.email ?? ""))) continue
    out.push({
      kind: "lead",
      id: String(l.id),
      name: String(l.full_name ?? ""),
      email: String(l.email ?? ""),
      dialCode: String(l.phone_prefix ?? ""),
      phone: String(l.phone ?? "").replace(/\D/g, ""),
      country: String(l.phone_country ?? "").trim().toUpperCase(),
      locale: String(l.locale ?? "pt"),
    })
  }
  return out
}

/**
 * "Se o passageiro já existe na base, os dados preenchem-se sozinhos": os
 * passageiros dos pedidos anteriores deste cliente (e o próprio VIP).
 */
export async function knownPassengers(
  actor: DirectActor,
  client: { kind: "vip" | "lead"; id: string }
): Promise<DirectKnownPassenger[]> {
  const out = new Map<string, DirectKnownPassenger>()
  const add = (first: unknown, last: unknown, birth: unknown, type: unknown) => {
    const firstName = String(first ?? "").trim()
    const lastName = String(last ?? "").trim()
    if (!firstName || !lastName) return
    const key = `${lastName}/${firstName}`.toLowerCase()
    if (out.has(key)) return
    const t = String(type ?? "adult")
    out.set(key, {
      firstName,
      lastName,
      birthDate: String(birth ?? "").slice(0, 10),
      type: t === "child" ? "child" : t.startsWith("infant") ? "infant" : "adult",
    })
  }

  if (client.kind === "vip") {
    const { data: vip } = await actor.admin
      .from("vip_clients")
      .select("given_names, surname, birth_date")
      .eq("id", client.id)
      .eq("partner_id", actor.partnerId)
      .maybeSingle()
    if (vip) add((vip as any).given_names, (vip as any).surname, (vip as any).birth_date, "adult")
  }

  const cases = actor.admin
    .from("booking_cases")
    .select("id, passengers:case_passengers (first_name, last_name, birth_date, passenger_type)")
    .eq("partner_id", actor.partnerId)
    .order("created_at", { ascending: false })
    .limit(20)
  const { data } = await (client.kind === "vip" ? cases.eq("vip_client_id", client.id) : cases.eq("lead_id", client.id))
  for (const c of (data ?? []) as Record<string, any>[]) {
    for (const p of (c.passengers ?? []) as Record<string, any>[]) {
      add(p.first_name, p.last_name, p.birth_date, p.passenger_type)
    }
  }
  return Array.from(out.values()).slice(0, 12)
}

/** Os bilhetes já usados noutra emissão (direta ativa ou normal). */
export async function ticketsInUse(actor: DirectActor, numbers: string[], exceptIssueId?: string): Promise<string[]> {
  const wanted = Array.from(new Set(numbers.filter((n) => /^\d{13}$/.test(n))))
  if (wanted.length === 0) return []
  const [direct, normal] = await Promise.all([
    actor.admin.from("direct_issue_tickets").select("ticket_number, issue_id").eq("active", true).in("ticket_number", wanted),
    actor.admin.from("case_passengers").select("ticket_number").in("ticket_number", wanted),
  ])
  const used = new Set<string>()
  for (const r of (direct.data ?? []) as { ticket_number: string; issue_id: string }[]) {
    if (r.issue_id !== exceptIssueId) used.add(r.ticket_number)
  }
  for (const r of (normal.data ?? []) as { ticket_number: string }[]) used.add(r.ticket_number)
  return Array.from(used)
}

// ── Pré-visualização (EMD-03) ────────────────────────────────────────────────

function documentName(last: string, first: string): string {
  return `${last}/${first}`
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
}

/**
 * Os dados do bilhete a partir do rascunho, para o mesmo `renderTicketPdf` da
 * emissão normal (TKT-01). O que o cliente vai receber sai das tabelas do
 * pedido depois de emitir; isto monta os mesmos campos antes de o pedido
 * existir. Só a referência é que ainda não há: o documento diz "PRÉVIA".
 */
export async function previewTicketData(issue: DirectIssue): Promise<TicketData> {
  await loadAirlines()
  const p = issue.payload
  const locale = p.client.locale || "pt"
  const carrierLabel = (code: string | null) => (code ? (CARRIERS[code]?.name ?? airlineName(code)) : "")

  const passengers: TicketPassenger[] = p.passengers.map((x, index) => ({
    id: `preview-${index + 1}`,
    tag: `P${index + 1}`,
    position: index + 1,
    type: x.type,
    title: null,
    lastName: x.lastName,
    firstName: x.firstName,
    documentName: documentName(x.lastName, x.firstName),
    birthDate: x.birthDate || null,
    nationality: null,
    passportNumber: null,
    passportExpiry: null,
    issuingCountry: null,
    ticketNumber: x.ticketNumber || null,
  }))

  const segments: TicketSegment[] = p.segments.map((s, index) => {
    const sameLeg = p.segments.filter((x) => x.direction === s.direction)
    const legIndex = sameLeg.indexOf(s)
    const next = sameLeg[legIndex + 1]
    const landed = localToUtc(s.arriveAt || null, airportTimeZone(s.destination))
    const departs = next ? localToUtc(next.departAt || null, airportTimeZone(next.origin)) : null
    const code = s.carrier || null
    return {
      id: `preview-s${index + 1}`,
      direction: s.direction,
      position: index + 1,
      legIndex: legIndex + 1,
      legCount: sameLeg.length,
      carrierCode: code,
      carrierLabel: carrierLabel(code),
      flightNumber: s.flightNumber || null,
      bookingClass: s.bookingClass || null,
      cabin: s.cabin,
      aircraft: null,
      origin: s.origin || null,
      destination: s.destination || null,
      originCity: cityFor(s.origin || null, locale),
      destinationCity: cityFor(s.destination || null, locale),
      departAt: s.departAt || null,
      arriveAt: s.arriveAt || null,
      durationMinutes: flightMinutes(s.origin, s.departAt || null, s.destination, s.arriveAt || null),
      layoverMinutes:
        landed !== null && departs !== null && departs >= landed ? Math.round((departs - landed) / 60000) : null,
      terminalFrom: null,
      terminalTo: null,
      fareBasis: null,
      nvb: null,
      nva: null,
      seats: passengers.map((x) => ({
        tag: x.tag,
        passengerId: x.id,
        seat: null,
        ticketNumber: x.ticketNumber,
        baggage: {
          personal: s.baggage.personal,
          cabinPieces: s.baggage.cabinPieces,
          cabinKg: s.baggage.cabinKg ? Number(s.baggage.cabinKg) : null,
          checkedPieces: s.baggage.checkedPieces,
          checkedKg: s.baggage.checkedKg ? Number(s.baggage.checkedKg) : null,
        },
      })),
    }
  })

  const { data: partner } = await (createAdminClient()
    ?.from("partners")
    .select("slug, is_operator")
    .eq("id", issue.partnerId)
    .maybeSingle() ?? Promise.resolve({ data: null }))
  const linkPartner = partner
    ? { slug: String((partner as any).slug), isOperator: Boolean((partner as any).is_operator) }
    : null
  const link = caseClientUrl(issue.caseToken ?? "previa", linkPartner)
  const issuing = segments[0]?.carrierCode ?? null
  const reference = issue.reference ?? "PRÉVIA"

  return {
    caseId: issue.caseId ?? "preview",
    token: issue.caseToken ?? "previa",
    reference,
    pnr: p.pnr,
    documentNumber: ticketDocumentNumber(p.pnr, reference),
    issuedAt: issue.issuedAt ?? new Date().toISOString(),
    issuingCarrier: issuing,
    issuingCarrierLabel: carrierLabel(issuing),
    consolidator: null,
    fareBasis: null,
    nvb: null,
    nva: null,
    endorsements: null,
    clientName: p.client.name,
    clientEmail: p.client.email || null,
    clientPhone: `${p.client.dialCode} ${p.client.phone}`.trim() || null,
    locale,
    passengers,
    segments,
    fare: { name: null, refund: null, change: null, nonRefundable: false },
    brand: await ticketBrandFrom(await clientBrandForPartner(issue.partnerId), link),
    link,
  }
}

// ── A permissão, vista pelo Admin (EMD-01) ───────────────────────────────────

/** As contas ativas da empresa operadora, com a permissão de cada uma. */
export async function listDirectIssuePermissions(): Promise<{ email: string; label: string; enabled: boolean }[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const { data, error } = await admin
    .from("bo_allowlist")
    .select("email, label, direct_issue, active, role_id, partner:partners!inner (is_operator)")
    .eq("active", true)
    .eq("partner.is_operator", true)
    .neq("role_id", "secretary")
    .order("label", { ascending: true })
  if (error) return []
  return ((data ?? []) as Record<string, any>[]).map((r) => ({
    email: String(r.email),
    label: String(r.label ?? r.email),
    enabled: r.direct_issue === true,
  }))
}
