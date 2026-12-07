/**
 * WeeFly Pro Cars · Fase 1 · as leituras.
 *
 * Lojas, frota e montra de uma empresa (pela service role, sempre com o
 * `partner_id` que a sessão deu), e os carros públicos: os de uma montra
 * (CAR1-05) e os de todas as empresas em `/carros` (CAR1-06).
 *
 * SÓ SERVIDOR.
 */

import { headers } from "next/headers"

import { createAdminClient } from "@/utils/supabase/admin"
import { classifyHost } from "@/lib/site-host"
import {
  UUID,
  type CarCategory,
  type CarCurrency,
  type CarDocKind,
  type CarFuel,
  type CarShop,
  type CarStatus,
  type CarTransmission,
  type CarVehicle,
  type PublicCar,
} from "@/lib/cars/shared"

type Admin = NonNullable<ReturnType<typeof createAdminClient>>
const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))

export async function listCarShops(partnerId: string): Promise<CarShop[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const [{ data }, { data: cars }] = await Promise.all([
    admin.from("car_shops").select("id, name, address, region, phone, opening_hours, is_airport, active").eq("partner_id", partnerId).order("name"),
    admin.from("car_vehicles").select("shop_id").eq("partner_id", partnerId),
  ])
  const count = new Map<string, number>()
  for (const c of (cars ?? []) as { shop_id: string }[]) count.set(c.shop_id, (count.get(c.shop_id) ?? 0) + 1)
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    address: (r.address as string | null) ?? null,
    region: String(r.region),
    phone: (r.phone as string | null) ?? null,
    openingHours: (r.opening_hours as string | null) ?? null,
    isAirport: Boolean(r.is_airport),
    active: Boolean(r.active),
    cars: count.get(String(r.id)) ?? 0,
  }))
}

const VEHICLE_COLUMNS =
  "id, shop_id, brand, model, year, plate, color, category, transmission, fuel, seats, doors, bags, air_conditioning, currency, price_day, min_days, deposit, km_unlimited, km_per_day, min_driver_age, status, on_storefront, on_weefly, shop:car_shops(name), photos:car_vehicle_photos(id, url, position, created_at), documents:car_vehicle_documents(kind, valid_until)"

function vehicleFromRow(r: Record<string, unknown>): CarVehicle {
  const shop = r.shop as { name: string } | { name: string }[] | null
  const photos = ((r.photos ?? []) as { id: string; url: string; position: number; created_at: string }[])
    .slice()
    .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
  return {
    id: String(r.id),
    shopId: String(r.shop_id),
    shopName: (Array.isArray(shop) ? shop[0]?.name : shop?.name) ?? "",
    brand: String(r.brand),
    model: String(r.model),
    year: Number(r.year),
    plate: String(r.plate),
    color: (r.color as string | null) ?? null,
    category: r.category as CarCategory,
    transmission: r.transmission as CarTransmission,
    fuel: r.fuel as CarFuel,
    seats: Number(r.seats),
    doors: Number(r.doors),
    bags: Number(r.bags),
    airConditioning: Boolean(r.air_conditioning),
    currency: r.currency as CarCurrency,
    priceDay: num(r.price_day),
    minDays: Number(r.min_days),
    deposit: num(r.deposit),
    kmUnlimited: Boolean(r.km_unlimited),
    kmPerDay: num(r.km_per_day),
    minDriverAge: Number(r.min_driver_age),
    status: r.status as CarStatus,
    onStorefront: Boolean(r.on_storefront),
    onWeefly: Boolean(r.on_weefly),
    photos: photos.map((p) => ({ id: p.id, url: p.url, position: p.position })),
    documents: ((r.documents ?? []) as { kind: CarDocKind; valid_until: string }[]).map((d) => ({
      kind: d.kind,
      validUntil: d.valid_until,
    })),
  }
}

export async function listCarVehicles(partnerId: string): Promise<CarVehicle[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const { data } = await admin.from("car_vehicles").select(VEHICLE_COLUMNS).eq("partner_id", partnerId).order("brand").order("model").order("plate")
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(vehicleFromRow)
}

export async function loadCarVehicle(partnerId: string, id: string): Promise<CarVehicle | null> {
  const admin = createAdminClient()
  if (!admin || !UUID.test(id)) return null
  const { data } = await admin.from("car_vehicles").select(VEHICLE_COLUMNS).eq("partner_id", partnerId).eq("id", id).maybeSingle()
  return data ? vehicleFromRow(data as unknown as Record<string, unknown>) : null
}

export interface CarStorefront {
  partnerId: string
  slug: string
  enabled: boolean
  commercialName: string
  logoUrl: string | null
  coverUrl: string | null
  colorPrimary: string
  about: string | null
  phone: string | null
  whatsapp: string | null
  email: string | null
  openingHours: string | null
  customDomain: string | null
  isTest: boolean
  /** A empresa tem o produto Carros e está ativa. */
  carsOn: boolean
}

interface PartnerBits {
  id: string
  slug: string
  commercial_name: string
  status: string
  agent_menus: string[] | null
  is_test: boolean | null
  logo_url: string | null
  contact_phone: string | null
  whatsapp_number: string | null
}
const PARTNER_BITS = "id, slug, commercial_name, status, agent_menus, is_test, logo_url, contact_phone, whatsapp_number"

async function storefrontOf(admin: Admin, partner: PartnerBits): Promise<CarStorefront> {
  const { data } = await admin.from("car_storefronts").select("*").eq("partner_id", partner.id).maybeSingle()
  const s = (data ?? {}) as Record<string, string | boolean | null>
  return {
    partnerId: partner.id,
    slug: partner.slug,
    enabled: Boolean(s.enabled),
    commercialName: (s.commercial_name as string | null) || partner.commercial_name,
    logoUrl: (s.logo_url as string | null) ?? null,
    coverUrl: (s.cover_url as string | null) ?? null,
    colorPrimary: (s.color_primary as string | null) || "#0F172A",
    about: (s.about as string | null) ?? null,
    phone: (s.phone as string | null) ?? null,
    whatsapp: (s.whatsapp as string | null) ?? null,
    email: (s.email as string | null) ?? null,
    openingHours: (s.opening_hours as string | null) ?? null,
    customDomain: (s.custom_domain as string | null) ?? null,
    isTest: Boolean(partner.is_test),
    carsOn: partner.status === "active" && (partner.agent_menus ?? []).includes("cars"),
  }
}

export async function loadCarStorefront(partnerId: string): Promise<CarStorefront | null> {
  const admin = createAdminClient()
  if (!admin) return null
  const { data } = await admin.from("partners").select(PARTNER_BITS).eq("id", partnerId).maybeSingle()
  return data ? storefrontOf(admin, data as unknown as PartnerBits) : null
}

/**
 * CAR1-05 · a montra do endereço em que se está (`<nome>.weefly.africa`), só
 * se a empresa a ligou e tem o produto Carros. Nulo: aqui não há montra.
 */
export async function hostCarStorefront(): Promise<CarStorefront | null> {
  const h = headers()
  const site = classifyHost(h.get("x-forwarded-host") || h.get("host"))
  if (site.kind !== "partner" || !site.slug) return null
  const admin = createAdminClient()
  if (!admin) return null
  const { data } = await admin.from("partners").select(PARTNER_BITS).eq("slug", site.slug).maybeSingle()
  if (!data) return null
  const storefront = await storefrontOf(admin, data as unknown as PartnerBits)
  return storefront.enabled && storefront.carsOn ? storefront : null
}

async function publicCars(admin: Admin, rows: Record<string, unknown>[]): Promise<PublicCar[]> {
  if (rows.length === 0) return []
  const ids = rows.map((r) => String(r.id))
  const partnerIds = Array.from(new Set(rows.map((r) => String(r.partner_id))))
  const [{ data: photos }, { data: fronts }, { data: partners }] = await Promise.all([
    admin.from("car_vehicle_photos").select("vehicle_id, url, position, created_at").in("vehicle_id", ids).order("position").order("created_at"),
    admin.from("car_storefronts").select("partner_id, commercial_name, phone, whatsapp").in("partner_id", partnerIds),
    admin.from("partners").select("id, contact_phone, whatsapp_number").in("id", partnerIds),
  ])
  const byCar = new Map<string, string[]>()
  for (const p of (photos ?? []) as { vehicle_id: string; url: string }[]) {
    byCar.set(p.vehicle_id, [...(byCar.get(p.vehicle_id) ?? []), p.url])
  }
  const front = new Map(((fronts ?? []) as { partner_id: string; commercial_name: string | null; phone: string | null; whatsapp: string | null }[]).map((f) => [f.partner_id, f]))
  const partner = new Map(((partners ?? []) as { id: string; contact_phone: string | null; whatsapp_number: string | null }[]).map((p) => [p.id, p]))
  return rows.map((r) => {
    const pid = String(r.partner_id)
    const f = front.get(pid)
    const p = partner.get(pid)
    return {
      id: String(r.id),
      partnerId: pid,
      partnerSlug: String(r.partner_slug),
      partnerName: f?.commercial_name || String(r.partner_name),
      partnerCountry: (r.partner_country as string | null) ?? null,
      brand: String(r.brand),
      model: String(r.model),
      year: Number(r.year),
      color: (r.color as string | null) ?? null,
      category: r.category as CarCategory,
      transmission: r.transmission as CarTransmission,
      fuel: r.fuel as CarFuel,
      seats: Number(r.seats),
      doors: Number(r.doors),
      bags: Number(r.bags),
      airConditioning: Boolean(r.air_conditioning),
      currency: String(r.currency),
      priceDay: Number(r.price_day),
      minDays: Number(r.min_days),
      deposit: num(r.deposit),
      kmUnlimited: Boolean(r.km_unlimited),
      kmPerDay: num(r.km_per_day),
      minDriverAge: Number(r.min_driver_age),
      shopName: String(r.shop_name),
      shopRegion: String(r.shop_region),
      shopIsAirport: Boolean(r.shop_is_airport),
      photos: byCar.get(String(r.id)) ?? [],
      whatsapp: f?.whatsapp || p?.whatsapp_number || f?.phone || p?.contact_phone || null,
      phone: f?.phone || p?.contact_phone || null,
    }
  })
}

/** CAR1-05 · os carros de uma empresa marcados "Na minha montra". */
export async function listStorefrontCars(partnerId: string): Promise<PublicCar[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const { data } = await admin.from("car_public").select("*").eq("partner_id", partnerId).eq("on_storefront", true).order("price_day")
  return publicCars(admin, (data ?? []) as Record<string, unknown>[])
}

/** CAR1-06 · os carros "Na WeeFly" de todas as empresas, menos as de teste (CAR1-07). */
export async function listWeeflyCars(): Promise<PublicCar[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const { data } = await admin.from("car_public").select("*").eq("on_weefly", true).eq("partner_is_test", false).order("price_day").limit(500)
  return publicCars(admin, (data ?? []) as Record<string, unknown>[])
}

/** Um carro público, numa das duas montras. `partnerId`: a montra de uma empresa; sem ele, o `/carros`. */
export async function loadPublicCar(id: string, partnerId?: string): Promise<PublicCar | null> {
  const admin = createAdminClient()
  if (!admin || !UUID.test(id)) return null
  let query = admin.from("car_public").select("*").eq("id", id)
  query = partnerId ? query.eq("partner_id", partnerId).eq("on_storefront", true) : query.eq("on_weefly", true).eq("partner_is_test", false)
  const { data } = await query.maybeSingle()
  if (!data) return null
  return (await publicCars(admin, [data as Record<string, unknown>]))[0] ?? null
}
