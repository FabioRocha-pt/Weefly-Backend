/**
 * WeeFly Pro · CAR1-00, CAR1-01 · os parceiros locais.
 *
 * O pedido (criado pelo agente de país ou pelo Admin WeeFly), o registo de
 * cada decisão, e a vista por país: o agente de país e os parceiros locais
 * dele, com estado e produtos.
 *
 * SÓ SERVIDOR. Lê pela service role; quem chama já verificou a sessão e diz
 * de quem são os pedidos (`scope`).
 */

import { createAdminClient } from "@/utils/supabase/admin"
import { UUID, type LocalPartnerDocKind, type LocalPartnerStatus } from "@/lib/cars/shared"

export const LOCAL_PARTNER_DOCS_BUCKET = "local-partner-docs"

export interface LocalPartnerRequest {
  id: string
  status: LocalPartnerStatus
  registeredByPartner: string | null
  registeredByPartnerName: string | null
  registeredByEmail: string
  country: string
  commercialName: string
  legalName: string
  nif: string
  city: string
  address: string
  contactName: string
  contactEmail: string
  contactPhone: string
  products: string[]
  notes: string | null
  decisionNote: string | null
  decidedByEmail: string | null
  decidedAt: string | null
  approvedProducts: string[] | null
  partnerId: string | null
  createdAt: string
}

export interface LocalPartnerDocument {
  id: string
  kind: LocalPartnerDocKind
  fileName: string
  sizeBytes: number
  createdAt: string
}

export interface LocalPartnerLogEntry {
  id: string
  action: string
  note: string | null
  detail: Record<string, unknown> | null
  actorEmail: string
  createdAt: string
}

/** `all`: o Admin WeeFly. `partner`: só os pedidos que esta empresa fez. */
export type RequestScope = { kind: "all" } | { kind: "partner"; partnerId: string }

const COLUMNS =
  "id, status, registered_by_partner, registered_by_email, country, commercial_name, legal_name, nif, city, address, contact_name, contact_email, contact_phone, products, notes, decision_note, decided_by_email, decided_at, approved_products, partner_id, created_at, by:partners!local_partner_requests_registered_by_partner_fkey(commercial_name)"

function fromRow(r: Record<string, unknown>): LocalPartnerRequest {
  const by = r.by as { commercial_name: string } | { commercial_name: string }[] | null
  return {
    id: String(r.id),
    status: r.status as LocalPartnerStatus,
    registeredByPartner: (r.registered_by_partner as string | null) ?? null,
    registeredByPartnerName: (Array.isArray(by) ? by[0]?.commercial_name : by?.commercial_name) ?? null,
    registeredByEmail: String(r.registered_by_email),
    country: String(r.country),
    commercialName: String(r.commercial_name),
    legalName: String(r.legal_name),
    nif: String(r.nif),
    city: String(r.city),
    address: String(r.address),
    contactName: String(r.contact_name),
    contactEmail: String(r.contact_email),
    contactPhone: String(r.contact_phone),
    products: (r.products as string[] | null) ?? [],
    notes: (r.notes as string | null) ?? null,
    decisionNote: (r.decision_note as string | null) ?? null,
    decidedByEmail: (r.decided_by_email as string | null) ?? null,
    decidedAt: (r.decided_at as string | null) ?? null,
    approvedProducts: (r.approved_products as string[] | null) ?? null,
    partnerId: (r.partner_id as string | null) ?? null,
    createdAt: String(r.created_at),
  }
}

export async function listLocalPartnerRequests(scope: RequestScope): Promise<LocalPartnerRequest[]> {
  const admin = createAdminClient()
  if (!admin) return []
  let query = admin.from("local_partner_requests").select(COLUMNS).order("created_at", { ascending: false }).limit(500)
  if (scope.kind === "partner") query = query.eq("registered_by_partner", scope.partnerId)
  const { data, error } = await query
  if (error) {
    console.error("[parceiros locais] lista ilegível:", error.message)
    return []
  }
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(fromRow)
}

export async function loadLocalPartnerRequest(id: string, scope: RequestScope): Promise<LocalPartnerRequest | null> {
  const admin = createAdminClient()
  if (!admin || !UUID.test(id)) return null
  let query = admin.from("local_partner_requests").select(COLUMNS).eq("id", id)
  if (scope.kind === "partner") query = query.eq("registered_by_partner", scope.partnerId)
  const { data } = await query.maybeSingle()
  return data ? fromRow(data as unknown as Record<string, unknown>) : null
}

export async function listLocalPartnerDocuments(requestId: string): Promise<LocalPartnerDocument[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const { data } = await admin
    .from("local_partner_documents")
    .select("id, kind, file_name, size_bytes, created_at")
    .eq("request_id", requestId)
    .order("created_at")
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    kind: r.kind as LocalPartnerDocKind,
    fileName: String(r.file_name),
    sizeBytes: Number(r.size_bytes),
    createdAt: String(r.created_at),
  }))
}

export async function listLocalPartnerLog(filter: { requestId?: string; partnerId?: string }): Promise<LocalPartnerLogEntry[]> {
  const admin = createAdminClient()
  if (!admin) return []
  let query = admin.from("local_partner_log").select("id, action, note, detail, actor_email, created_at").order("created_at", { ascending: false }).limit(200)
  if (filter.requestId && filter.partnerId) query = query.or(`request_id.eq.${filter.requestId},partner_id.eq.${filter.partnerId}`)
  else if (filter.requestId) query = query.eq("request_id", filter.requestId)
  else if (filter.partnerId) query = query.eq("partner_id", filter.partnerId)
  const { data } = await query
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    action: String(r.action),
    note: (r.note as string | null) ?? null,
    detail: (r.detail as Record<string, unknown> | null) ?? null,
    actorEmail: String(r.actor_email),
    createdAt: String(r.created_at),
  }))
}

export interface CountryCompany {
  id: string
  slug: string
  name: string
  country: string | null
  status: string
  products: string[]
  isOperator: boolean
  isTest: boolean
  /** Parceiro local: criado a partir de um pedido. */
  local: boolean
  /** Quem o criou: a empresa do agente de país, ou nulo (Admin WeeFly). */
  createdByPartner: string | null
  createdByEmail: string | null
}

/** CAR1-00 · todas as empresas, para a vista por país do Admin WeeFly. */
export async function listCountryCompanies(): Promise<CountryCompany[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const [{ data: partners }, { data: requests }] = await Promise.all([
    admin.from("partners").select("id, slug, commercial_name, country, status, agent_menus, is_operator, is_test").order("commercial_name"),
    admin.from("local_partner_requests").select("partner_id, registered_by_partner, registered_by_email").not("partner_id", "is", null),
  ])
  const origin = new Map(
    ((requests ?? []) as { partner_id: string; registered_by_partner: string | null; registered_by_email: string }[]).map((r) => [r.partner_id, r])
  )
  return ((partners ?? []) as Record<string, unknown>[]).map((p) => {
    const from = origin.get(String(p.id))
    return {
      id: String(p.id),
      slug: String(p.slug),
      name: String(p.commercial_name),
      country: (p.country as string | null) ?? null,
      status: String(p.status),
      products: (p.agent_menus as string[] | null) ?? [],
      isOperator: Boolean(p.is_operator),
      isTest: Boolean(p.is_test),
      local: Boolean(from),
      createdByPartner: from?.registered_by_partner ?? null,
      createdByEmail: from?.registered_by_email ?? null,
    }
  })
}

export async function loadCountryCompany(id: string): Promise<CountryCompany | null> {
  if (!UUID.test(id)) return null
  return (await listCountryCompanies()).find((c) => c.id === id) ?? null
}
