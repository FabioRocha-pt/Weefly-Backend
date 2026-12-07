/**
 * WeeFly Pro Cars · Fase 1 · o que o servidor e o browser partilham.
 *
 * Tipos, listas fixas e as regras de um carro: o que é obrigatório, quando
 * pode ficar público e o estado dos documentos. Sem imports de servidor.
 */

export const CAR_CATEGORIES = ["economy", "compact", "suv", "4x4", "van", "luxury"] as const
export type CarCategory = (typeof CAR_CATEGORIES)[number]
export const CAR_TRANSMISSIONS = ["manual", "automatic"] as const
export type CarTransmission = (typeof CAR_TRANSMISSIONS)[number]
export const CAR_FUELS = ["petrol", "diesel", "hybrid", "electric"] as const
export type CarFuel = (typeof CAR_FUELS)[number]
export const CAR_STATUSES = ["available", "hidden", "maintenance"] as const
export type CarStatus = (typeof CAR_STATUSES)[number]
export const CAR_CURRENCIES = ["CVE", "EUR", "USD"] as const
export type CarCurrency = (typeof CAR_CURRENCIES)[number]
export const CAR_DOC_KINDS = ["insurance", "inspection"] as const
export type CarDocKind = (typeof CAR_DOC_KINDS)[number]

export const CAR_PHOTOS_MIN = 3
export const CAR_PHOTOS_MAX = 12
export const CAR_DOC_ALERT_DAYS = 30
export const CAR_IMAGE_MAX_BYTES = 4 * 1024 * 1024
export const CAR_PHOTO_MIME = ["image/png", "image/jpeg", "image/webp"]

/** CAR1-00 · os produtos que uma empresa pode vender, e os que se podem pedir nesta fase. */
export const PARTNER_PRODUCTS = ["flights", "cars", "houses", "experiences", "food"] as const
export type PartnerProduct = (typeof PARTNER_PRODUCTS)[number]
export const REQUESTABLE_PRODUCTS: readonly PartnerProduct[] = ["cars"]
export const LOCAL_PARTNER_DOC_KINDS = ["commercial_registry", "licence", "insurance"] as const
export type LocalPartnerDocKind = (typeof LOCAL_PARTNER_DOC_KINDS)[number]
export const LOCAL_PARTNER_DOC_MIME = ["application/pdf", "image/png", "image/jpeg"]
export const LOCAL_PARTNER_DOC_MAX_BYTES = 8 * 1024 * 1024
export const LOCAL_PARTNER_REMINDER_DAYS = 7
export type LocalPartnerStatus = "pending" | "more_data" | "approved" | "rejected"

export interface CarShop {
  id: string
  name: string
  address: string | null
  region: string
  phone: string | null
  openingHours: string | null
  isAirport: boolean
  active: boolean
  cars: number
}

export interface CarPhoto {
  id: string
  url: string
  position: number
}

export interface CarDocument {
  kind: CarDocKind
  validUntil: string
}

export interface CarVehicle {
  id: string
  shopId: string
  shopName: string
  brand: string
  model: string
  year: number
  plate: string
  color: string | null
  category: CarCategory
  transmission: CarTransmission
  fuel: CarFuel
  seats: number
  doors: number
  bags: number
  airConditioning: boolean
  currency: CarCurrency
  priceDay: number | null
  minDays: number
  deposit: number | null
  kmUnlimited: boolean
  kmPerDay: number | null
  minDriverAge: number
  status: CarStatus
  onStorefront: boolean
  onWeefly: boolean
  photos: CarPhoto[]
  documents: CarDocument[]
}

export interface CarVehicleInput {
  shopId: string
  brand: string
  model: string
  year: string
  plate: string
  color: string
  category: string
  transmission: string
  fuel: string
  seats: string
  doors: string
  bags: string
  airConditioning: boolean
  currency: string
  priceDay: string
  minDays: string
  deposit: string
  kmUnlimited: boolean
  kmPerDay: string
  minDriverAge: string
  status: string
  onStorefront: boolean
  onWeefly: boolean
}

export const EMPTY_VEHICLE: CarVehicleInput = {
  shopId: "",
  brand: "",
  model: "",
  year: "",
  plate: "",
  color: "",
  category: "economy",
  transmission: "manual",
  fuel: "petrol",
  seats: "5",
  doors: "5",
  bags: "2",
  airConditioning: true,
  currency: "CVE",
  priceDay: "",
  minDays: "1",
  deposit: "",
  kmUnlimited: true,
  kmPerDay: "",
  minDriverAge: "21",
  status: "hidden",
  onStorefront: false,
  onWeefly: false,
}

export function vehicleToInput(v: CarVehicle): CarVehicleInput {
  return {
    shopId: v.shopId,
    brand: v.brand,
    model: v.model,
    year: String(v.year),
    plate: v.plate,
    color: v.color ?? "",
    category: v.category,
    transmission: v.transmission,
    fuel: v.fuel,
    seats: String(v.seats),
    doors: String(v.doors),
    bags: String(v.bags),
    airConditioning: v.airConditioning,
    currency: v.currency,
    priceDay: v.priceDay === null ? "" : String(v.priceDay),
    minDays: String(v.minDays),
    deposit: v.deposit === null ? "" : String(v.deposit),
    kmUnlimited: v.kmUnlimited,
    kmPerDay: v.kmPerDay === null ? "" : String(v.kmPerDay),
    minDriverAge: String(v.minDriverAge),
    status: v.status,
    onStorefront: v.onStorefront,
    onWeefly: v.onWeefly,
  }
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A matrícula como se guarda: maiúsculas, só letras e algarismos. */
export function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "")
}

function int(raw: string): number | null {
  const s = raw.trim()
  return /^\d{1,6}$/.test(s) ? Number(s) : null
}

/** "1 500,50" ou "1500.5" → 1500.5; vazio → null; outra coisa → NaN. */
export function money(raw: string): number | null {
  const s = raw.trim().replace(/\s/g, "").replace(",", ".")
  if (!s) return null
  return /^\d{1,9}(\.\d{1,2})?$/.test(s) ? Number(s) : Number.NaN
}

export interface CarVehicleRow {
  shop_id: string
  brand: string
  model: string
  year: number
  plate: string
  color: string | null
  category: CarCategory
  transmission: CarTransmission
  fuel: CarFuel
  seats: number
  doors: number
  bags: number
  air_conditioning: boolean
  currency: CarCurrency
  price_day: number | null
  min_days: number
  deposit: number | null
  km_unlimited: boolean
  km_per_day: number | null
  min_driver_age: number
  status: CarStatus
  on_storefront: boolean
  on_weefly: boolean
}

/**
 * O carro pronto a gravar, ou os campos errados. As chaves de `fields` são as
 * de `CarVehicleInput`; o texto de cada erro é `bo.cars.fleet.errors.<campo>`.
 */
export function validateVehicle(input: CarVehicleInput): { ok: true; row: CarVehicleRow } | { ok: false; fields: string[] } {
  const fields: string[] = []
  const bad = (name: string) => {
    if (!fields.includes(name)) fields.push(name)
  }
  const inList = <T extends string>(list: readonly T[], v: string): v is T => (list as readonly string[]).includes(v)

  if (!UUID.test(input.shopId)) bad("shopId")
  const brand = input.brand.trim().slice(0, 60)
  const model = input.model.trim().slice(0, 60)
  if (!brand) bad("brand")
  if (!model) bad("model")
  const year = int(input.year)
  if (year === null || year < 1980 || year > new Date().getFullYear() + 1) bad("year")
  const plate = normalizePlate(input.plate)
  if (!/^[A-Z0-9]{3,12}$/.test(plate)) bad("plate")
  if (!inList(CAR_CATEGORIES, input.category)) bad("category")
  if (!inList(CAR_TRANSMISSIONS, input.transmission)) bad("transmission")
  if (!inList(CAR_FUELS, input.fuel)) bad("fuel")
  const seats = int(input.seats)
  if (seats === null || seats < 1 || seats > 60) bad("seats")
  const doors = int(input.doors)
  if (doors === null || doors < 1 || doors > 6) bad("doors")
  const bags = int(input.bags)
  if (bags === null || bags > 20) bad("bags")
  if (!inList(CAR_CURRENCIES, input.currency)) bad("currency")
  const priceDay = money(input.priceDay)
  if (Number.isNaN(priceDay)) bad("priceDay")
  const minDays = int(input.minDays)
  if (minDays === null || minDays < 1 || minDays > 365) bad("minDays")
  const deposit = money(input.deposit)
  if (Number.isNaN(deposit)) bad("deposit")
  const kmPerDay = input.kmUnlimited ? null : int(input.kmPerDay)
  if (!input.kmUnlimited && (kmPerDay === null || kmPerDay < 1)) bad("kmPerDay")
  const age = int(input.minDriverAge)
  if (age === null || age < 16 || age > 99) bad("minDriverAge")
  if (!inList(CAR_STATUSES, input.status)) bad("status")

  if (fields.length) return { ok: false, fields }
  return {
    ok: true,
    row: {
      shop_id: input.shopId,
      brand,
      model,
      year: year as number,
      plate,
      color: input.color.trim().slice(0, 40) || null,
      category: input.category as CarCategory,
      transmission: input.transmission as CarTransmission,
      fuel: input.fuel as CarFuel,
      seats: seats as number,
      doors: doors as number,
      bags: bags as number,
      air_conditioning: input.airConditioning,
      currency: input.currency as CarCurrency,
      price_day: priceDay,
      min_days: minDays as number,
      deposit,
      km_unlimited: input.kmUnlimited,
      km_per_day: kmPerDay,
      min_driver_age: age as number,
      status: input.status as CarStatus,
      on_storefront: input.onStorefront,
      on_weefly: input.onWeefly,
    },
  }
}

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export function isIsoDate(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
}

export type DocState = "missing" | "expired" | "expiring" | "valid"

/** O estado de um documento hoje: em falta, caducado, a caducar (30 dias) ou válido. */
export function docState(validUntil: string | null | undefined, today = todayIso()): DocState {
  if (!validUntil) return "missing"
  if (validUntil < today) return "expired"
  const limit = new Date(`${today}T00:00:00Z`)
  limit.setUTCDate(limit.getUTCDate() + CAR_DOC_ALERT_DAYS)
  return validUntil <= limit.toISOString().slice(0, 10) ? "expiring" : "valid"
}

export function documentOf(v: Pick<CarVehicle, "documents">, kind: CarDocKind): string | null {
  return v.documents.find((d) => d.kind === kind)?.validUntil ?? null
}

export type PublicGap = "photos" | "price" | "insurance" | "inspection" | "status"

/**
 * "Só fica público com 3 fotos, preço e documentos válidos." O que falta a
 * este carro para aparecer numa montra; vazio quando está tudo.
 */
export function publicGaps(v: Pick<CarVehicle, "photos" | "priceDay" | "documents" | "status">, today = todayIso()): PublicGap[] {
  const gaps: PublicGap[] = []
  if (v.status !== "available") gaps.push("status")
  if (v.photos.length < CAR_PHOTOS_MIN) gaps.push("photos")
  if (!v.priceDay || v.priceDay <= 0) gaps.push("price")
  for (const kind of CAR_DOC_KINDS) {
    const state = docState(documentOf(v, kind), today)
    if (state === "missing" || state === "expired") gaps.push(kind)
  }
  return gaps
}

export function vehicleName(v: { brand: string; model: string }): string {
  return `${v.brand} ${v.model}`.trim()
}

export function formatMoney(amount: number, currency: string, localeTag = "pt-PT"): string {
  const digits = Number.isInteger(amount) ? 0 : 2
  const n = new Intl.NumberFormat(localeTag, { minimumFractionDigits: digits, maximumFractionDigits: 2 }).format(amount)
  return currency === "EUR" ? `${n} €` : currency === "USD" ? `$ ${n}` : `${n} ${currency}`
}

/** Só algarismos, para `wa.me/<número>`. */
export function whatsappNumber(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "")
  return digits.length >= 7 ? digits : null
}

export function whatsappLink(number: string | null | undefined, text: string): string | null {
  const n = whatsappNumber(number)
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null
}

// ── o carro público e os filtros ─────────────────────────────────────────────

export interface PublicCar {
  id: string
  partnerId: string
  partnerSlug: string
  partnerName: string
  partnerCountry: string | null
  brand: string
  model: string
  year: number
  color: string | null
  category: CarCategory
  transmission: CarTransmission
  fuel: CarFuel
  seats: number
  doors: number
  bags: number
  airConditioning: boolean
  currency: string
  priceDay: number
  minDays: number
  deposit: number | null
  kmUnlimited: boolean
  kmPerDay: number | null
  minDriverAge: number
  shopName: string
  shopRegion: string
  shopIsAirport: boolean
  photos: string[]
  /** O contacto da empresa: o da montra, ou o da empresa. */
  whatsapp: string | null
  phone: string | null
}

export interface CarFilters {
  country: string
  city: string
  category: string
  transmission: string
  seats: string
  priceMax: string
}

export function readCarFilters(params: Record<string, string | string[] | undefined>): CarFilters {
  const one = (k: string) => {
    const v = params[k]
    return (Array.isArray(v) ? v[0] : v ?? "").trim().slice(0, 60)
  }
  return {
    country: one("pais").toUpperCase(),
    city: one("cidade"),
    category: one("categoria"),
    transmission: one("transmissao"),
    seats: one("lugares"),
    priceMax: one("preco"),
  }
}

export function matchesCarFilters(car: PublicCar, f: CarFilters): boolean {
  if (f.country && (car.partnerCountry ?? "") !== f.country) return false
  if (f.city && car.shopRegion.toLowerCase() !== f.city.toLowerCase()) return false
  if (f.category && car.category !== f.category) return false
  if (f.transmission && car.transmission !== f.transmission) return false
  const seats = Number(f.seats)
  if (f.seats && Number.isFinite(seats) && car.seats < seats) return false
  const max = Number(f.priceMax)
  if (f.priceMax && Number.isFinite(max) && max > 0 && car.priceDay > max) return false
  return true
}

/** A referência curta de um carro, para a mensagem de WhatsApp (D-2). */
export function carReference(id: string): string {
  return `WFC-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`
}

/** Preto ou branco, o que se lê melhor por cima desta cor. */
export function readableOn(hex: string): "#0F172A" | "#FFFFFF" {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) return "#FFFFFF"
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => {
    const c = parseInt(h, 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#0F172A" : "#FFFFFF"
}
