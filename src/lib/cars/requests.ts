/**
 * WeeFly Pro Cars · A1/A2/A13 · os registos de empresas e a vista de quem os faz.
 *
 * Dois leitores: o Admin WeeFly (todos os registos, todas as empresas) e o
 * parceiro de país com a permissão ligada (só os que ele fez, em leitura). Quem
 * chama diz qual dos dois é, a partir da identidade da sessão.
 *
 * SÓ SERVIDOR.
 */

import { createAdminClient } from "@/utils/supabase/admin"
import type { BoIdentity } from "@/lib/bo-access"
import { CAR_COMPANY_COLUMNS, carCompanyFromRow } from "@/lib/cars/company"
import type {
  CarCompany,
  CarDocKind,
  CarDocument,
  CarLogEntry,
  CarRequest,
  CarRequestStatus,
} from "@/lib/cars/shared"

type Row = Record<string, any>

export const CAR_DOCS_BUCKET = "car-company-docs"

/** O Admin WeeFly: decide os registos e vê todas as empresas. */
export function isCarsMaster(identity: BoIdentity | null): boolean {
  return Boolean(identity?.profile?.crossPartner && identity.profile.manageUsers === "all")
}

/** A1 · o parceiro de país a quem o Admin ligou "Empresas de carros". */
export async function partnerMayRegisterCars(identity: BoIdentity | null): Promise<boolean> {
  const partnerId = identity?.tenant?.partnerId
  if (!identity || !partnerId || !identity.profile?.backoffice) return false
  if (identity.tenant?.isOperator) return false
  const admin = createAdminClient()
  if (!admin) return false
  const { data, error } = await admin.from("partners").select("cars_registrar").eq("id", partnerId).maybeSingle()
  if (error) return false
  return (data as { cars_registrar?: boolean } | null)?.cars_registrar === true
}

const REQUEST_COLUMNS =
  "id, status, registered_by_partner, registered_by_email, commercial_name, legal_name, nif, commercial_registry, licence_number, licence_valid_until, country, region, city, address, contact_name, contact_role, contact_email, contact_phone, public_email, public_phone, public_whatsapp, cars_count, shops_count, desired_slug, notes, decision_note, decided_by_email, decided_at, company_id, created_at, partner:partners(commercial_name)"

function requestFromRow(r: Row): CarRequest {
  const partner = Array.isArray(r.partner) ? r.partner[0] : r.partner
  const text = (v: unknown) => (v == null ? "" : String(v))
  return {
    id: r.id,
    status: r.status as CarRequestStatus,
    registeredByPartner: r.registered_by_partner ?? null,
    registeredByPartnerName: partner?.commercial_name ?? null,
    registeredByEmail: r.registered_by_email,
    commercialName: text(r.commercial_name),
    legalName: text(r.legal_name),
    nif: text(r.nif),
    commercialRegistry: text(r.commercial_registry),
    licenceNumber: text(r.licence_number),
    licenceValidUntil: text(r.licence_valid_until),
    country: text(r.country),
    region: text(r.region),
    city: text(r.city),
    address: text(r.address),
    contactName: text(r.contact_name),
    contactRole: text(r.contact_role),
    contactEmail: text(r.contact_email),
    contactPhone: text(r.contact_phone),
    publicEmail: text(r.public_email),
    publicPhone: text(r.public_phone),
    publicWhatsapp: text(r.public_whatsapp),
    carsCount: text(r.cars_count),
    shopsCount: text(r.shops_count),
    desiredSlug: text(r.desired_slug),
    notes: text(r.notes),
    decisionNote: r.decision_note ?? null,
    decidedByEmail: r.decided_by_email ?? null,
    decidedAt: r.decided_at ?? null,
    companyId: r.company_id ?? null,
    createdAt: r.created_at,
  }
}

/** `partnerId` nulo: todos (Admin WeeFly). */
export async function listCarRequests(partnerId: string | null): Promise<CarRequest[]> {
  const admin = createAdminClient()
  if (!admin) return []
  let q = admin.from("car_company_requests").select(REQUEST_COLUMNS).order("created_at", { ascending: false }).limit(500)
  if (partnerId) q = q.eq("registered_by_partner", partnerId)
  const { data, error } = await q
  if (error) {
    console.error("[cars] lista de registos falhou:", error.message)
    return []
  }
  return ((data ?? []) as Row[]).map(requestFromRow)
}

export async function loadCarRequest(id: string, partnerId: string | null): Promise<CarRequest | null> {
  const admin = createAdminClient()
  if (!admin || !/^[0-9a-f-]{36}$/i.test(id)) return null
  let q = admin.from("car_company_requests").select(REQUEST_COLUMNS).eq("id", id)
  if (partnerId) q = q.eq("registered_by_partner", partnerId)
  const { data, error } = await q.maybeSingle()
  if (error || !data) return null
  return requestFromRow(data as Row)
}

export async function listCarDocuments(requestId: string): Promise<CarDocument[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const { data } = await admin
    .from("car_company_documents")
    .select("id, kind, file_name, size_bytes, uploaded_by_email, created_at")
    .eq("request_id", requestId)
    .order("created_at")
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    kind: r.kind as CarDocKind,
    fileName: r.file_name,
    sizeBytes: r.size_bytes,
    uploadedByEmail: r.uploaded_by_email,
    createdAt: r.created_at,
  }))
}

export async function listCarLog(filter: { requestId?: string; companyId?: string }): Promise<CarLogEntry[]> {
  const admin = createAdminClient()
  if (!admin) return []
  let q = admin.from("car_company_log").select("id, action, note, actor_email, created_at").order("created_at", { ascending: false }).limit(100)
  if (filter.requestId && filter.companyId) q = q.or(`request_id.eq.${filter.requestId},company_id.eq.${filter.companyId}`)
  else if (filter.requestId) q = q.eq("request_id", filter.requestId)
  else if (filter.companyId) q = q.eq("company_id", filter.companyId)
  else return []
  const { data } = await q
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    action: r.action,
    note: r.note ?? null,
    actorEmail: r.actor_email,
    createdAt: r.created_at,
  }))
}

export interface CarCompanySummary extends CarCompany {
  shops: number
  staff: number
}

/** A13 · as empresas, com lojas e equipa contadas. `partnerId` nulo: todas. */
export async function listCarCompanies(partnerId: string | null): Promise<CarCompanySummary[]> {
  const admin = createAdminClient()
  if (!admin) return []
  let q = admin
    .from("car_companies")
    .select(`${CAR_COMPANY_COLUMNS}, shops:car_shops(count), staff:car_staff(count)`)
    .order("commercial_name")
    .limit(500)
  if (partnerId) q = q.eq("parent_partner_id", partnerId)
  const { data, error } = await q
  if (error) {
    console.error("[cars] lista de empresas falhou:", error.message)
    return []
  }
  const count = (v: unknown) => Number((Array.isArray(v) ? (v[0] as Row | undefined)?.count : (v as Row | null)?.count) ?? 0)
  return ((data ?? []) as Row[]).map((r) => ({ ...carCompanyFromRow(r), shops: count(r.shops), staff: count(r.staff) }))
}

export interface CarRegistrarPartner {
  id: string
  name: string
  country: string | null
  carsRegistrar: boolean
}

/** A1 · os parceiros de país e quem tem "Empresas de carros" ligado. */
export async function listCarRegistrarPartners(): Promise<CarRegistrarPartner[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const { data, error } = await admin
    .from("partners")
    .select("id, commercial_name, country, cars_registrar, is_operator, status")
    .eq("is_operator", false)
    .eq("status", "active")
    .order("commercial_name")
  if (error) return []
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    name: r.commercial_name,
    country: r.country ?? null,
    carsRegistrar: Boolean(r.cars_registrar),
  }))
}
