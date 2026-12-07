/**
 * WeeFly Pro Cars · a empresa, as lojas, a equipa e a auditoria.
 *
 * Lido pela service role e sempre filtrado pela empresa: quem chama já
 * verificou a sessão (`lib/cars/session`) ou é uma página pública que só
 * mostra o que é público. O RLS da 0049 é a segunda barreira, para quem tente
 * ler pela API com a sessão de outra empresa.
 *
 * SÓ SERVIDOR.
 */

import { cache } from "react"
import { headers } from "next/headers"

import { createAdminClient } from "@/utils/supabase/admin"
import { classifyHost } from "@/lib/site-host"
import {
  CAR_SOCIAL_KEYS,
  isCarRole,
  type CarAuditEntry,
  type CarCompany,
  type CarPlan,
  type CarShop,
  type CarSocials,
  type CarStaffMember,
} from "@/lib/cars/shared"

type Admin = NonNullable<ReturnType<typeof createAdminClient>>
type Row = Record<string, any>

export const CAR_COMPANY_COLUMNS =
  "id, slug, status, suspend_reason, plan, parent_partner_id, is_demo, commercial_name, legal_name, nif, commercial_registry, licence_number, licence_valid_until, country, region, city, address, contact_name, contact_role, contact_email, contact_phone, public_email, public_phone, public_whatsapp, logo_url, icon_url, cover_url, color_primary, color_secondary, about, opening_hours, socials, default_locale, powered_by_weefly, created_at"

function socialsFrom(value: unknown): CarSocials {
  const out: CarSocials = {}
  if (!value || typeof value !== "object") return out
  for (const key of CAR_SOCIAL_KEYS) {
    const v = (value as Row)[key]
    if (typeof v === "string" && v.trim()) out[key] = v.trim()
  }
  return out
}

export function carCompanyFromRow(row: Row): CarCompany {
  return {
    id: row.id,
    slug: row.slug,
    status: row.status === "suspended" ? "suspended" : "active",
    suspendReason: row.suspend_reason ?? null,
    plan: (row.plan as CarPlan | null) ?? null,
    parentPartnerId: row.parent_partner_id ?? null,
    isDemo: Boolean(row.is_demo),
    commercialName: row.commercial_name,
    legalName: row.legal_name ?? null,
    nif: row.nif ?? null,
    commercialRegistry: row.commercial_registry ?? null,
    licenceNumber: row.licence_number ?? null,
    licenceValidUntil: row.licence_valid_until ?? null,
    country: row.country ?? null,
    region: row.region ?? null,
    city: row.city ?? null,
    address: row.address ?? null,
    contactName: row.contact_name ?? null,
    contactRole: row.contact_role ?? null,
    contactEmail: row.contact_email ?? null,
    contactPhone: row.contact_phone ?? null,
    publicEmail: row.public_email ?? null,
    publicPhone: row.public_phone ?? null,
    publicWhatsapp: row.public_whatsapp ?? null,
    logoUrl: row.logo_url ?? null,
    iconUrl: row.icon_url ?? null,
    coverUrl: row.cover_url ?? null,
    colorPrimary: row.color_primary ?? "#0F172A",
    colorSecondary: row.color_secondary ?? "#F97316",
    about: row.about ?? null,
    openingHours: row.opening_hours ?? null,
    socials: socialsFrom(row.socials),
    defaultLocale: row.default_locale === "en" || row.default_locale === "fr" ? row.default_locale : "pt",
    poweredByWeefly: row.powered_by_weefly !== false,
    createdAt: row.created_at,
  }
}

export const carCompanyBySlug = cache(async (slug: string): Promise<CarCompany | null> => {
  const admin = createAdminClient()
  if (!admin || !slug) return null
  const { data, error } = await admin.from("car_companies").select(CAR_COMPANY_COLUMNS).eq("slug", slug).maybeSingle()
  if (error || !data) return null
  return carCompanyFromRow(data as Row)
})

export async function carCompanyById(id: string): Promise<CarCompany | null> {
  const admin = createAdminClient()
  if (!admin) return null
  const { data, error } = await admin.from("car_companies").select(CAR_COMPANY_COLUMNS).eq("id", id).maybeSingle()
  if (error || !data) return null
  return carCompanyFromRow(data as Row)
}

/** A empresa de carros do endereço por onde o pedido chegou, ou `null`. */
export async function hostCarCompany(): Promise<CarCompany | null> {
  const h = headers()
  const site = classifyHost(h.get("x-forwarded-host") || h.get("host"))
  if (site.kind !== "partner" || !site.slug) return null
  return carCompanyBySlug(site.slug)
}

/** O endereço público de uma empresa de carros (`https://<slug>.weefly.africa`). */
export function carCompanyUrl(slug: string): string {
  const template = (process.env.NEXT_PUBLIC_PARTNER_SITE_URL ?? "").trim().replace(/\/+$/, "")
  if (!template.includes("{slug}")) return ""
  return template.replace("{slug}", slug)
}

export async function listCarShops(companyId: string): Promise<CarShop[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const { data } = await admin
    .from("car_shops")
    .select("id, name, address, region, phone, opening_hours, is_airport, active")
    .eq("company_id", companyId)
    .order("active", { ascending: false })
    .order("name")
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    name: r.name,
    address: r.address ?? null,
    region: r.region ?? null,
    phone: r.phone ?? null,
    openingHours: r.opening_hours ?? null,
    isAirport: Boolean(r.is_airport),
    active: Boolean(r.active),
  }))
}

export const CAR_STAFF_COLUMNS =
  "id, user_id, email, name, role, shop_ids, active, must_change_password, temp_password_expires_at, last_login_at, created_at"

export function carStaffFromRow(r: Row): CarStaffMember {
  return {
    id: r.id,
    userId: r.user_id,
    email: r.email,
    name: r.name,
    role: isCarRole(r.role) ? r.role : "reader",
    shopIds: Array.isArray(r.shop_ids) ? (r.shop_ids as string[]) : [],
    active: Boolean(r.active),
    mustChangePassword: Boolean(r.must_change_password),
    tempPasswordExpiresAt: r.temp_password_expires_at ?? null,
    lastLoginAt: r.last_login_at ?? null,
    createdAt: r.created_at,
  }
}

export async function listCarStaff(companyId: string): Promise<CarStaffMember[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const { data } = await admin
    .from("car_staff")
    .select(CAR_STAFF_COLUMNS)
    .eq("company_id", companyId)
    .order("active", { ascending: false })
    .order("name")
  return ((data ?? []) as Row[]).map(carStaffFromRow)
}

export async function listCarAudit(companyId: string, limit = 50): Promise<CarAuditEntry[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const { data } = await admin
    .from("car_audit")
    .select("id, actor_email, action, target, created_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(limit)
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    actorEmail: r.actor_email,
    action: r.action,
    target: r.target ?? null,
    createdAt: r.created_at,
  }))
}

/** A5 · a auditoria da empresa: quem, o quê, antes e depois. Nunca falha a ação. */
export async function carAudit(
  admin: Admin,
  entry: {
    companyId: string
    actorUserId?: string | null
    actorEmail: string
    action: string
    target?: string | null
    before?: unknown
    after?: unknown
  }
): Promise<void> {
  const { error } = await admin.from("car_audit").insert({
    company_id: entry.companyId,
    actor_user_id: entry.actorUserId ?? null,
    actor_email: entry.actorEmail,
    action: entry.action,
    target: entry.target ?? null,
    before: entry.before ?? null,
    after: entry.after ?? null,
  })
  if (error) console.error("[cars] auditoria falhou:", entry.action, error.message)
}

/** ".weefly.africa": o que vem depois do subdomínio, para o ecrã mostrar o endereço. */
export function carHostSuffix(): string {
  const template = (process.env.NEXT_PUBLIC_PARTNER_SITE_URL ?? "").trim()
  const i = template.indexOf("{slug}")
  if (i < 0) return ""
  return template.slice(i + "{slug}".length).replace(/\/+$/, "")
}
