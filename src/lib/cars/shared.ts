/**
 * WeeFly Pro Cars · Fase A · o que os ecrãs e o servidor partilham.
 *
 * Tipos, as quatro funções da equipa (A5) e o que cada uma pode, as regras do
 * registo (A1) e o contraste das cores da marca (A3). A autoridade é a base de
 * dados (0049) e as server actions; isto serve para o ecrã não oferecer o que
 * o servidor vai recusar.
 *
 * Sem imports de servidor.
 */

export type CarRole = "admin" | "fleet" | "desk" | "reader"
export const CAR_ROLES: readonly CarRole[] = ["admin", "fleet", "desk", "reader"]

export function isCarRole(value: unknown): value is CarRole {
  return typeof value === "string" && (CAR_ROLES as readonly string[]).includes(value)
}

/** As áreas do backoffice da empresa (o menu da Fase A). */
export type CarArea = "fleet" | "shops" | "team" | "customers" | "brand" | "company"
export const CAR_AREAS: readonly CarArea[] = ["fleet", "shops", "team", "customers", "brand", "company"]

/**
 * A5 · quem edita o quê.
 *
 *   Administrador    tudo
 *   Gestor de frota  frota e lojas
 *   Balcão           clientes
 *   Leitura          vê tudo, não edita
 */
const EDITS: Record<CarRole, readonly CarArea[]> = {
  admin: CAR_AREAS,
  fleet: ["fleet", "shops"],
  desk: ["customers"],
  reader: [],
}

export function carCanEdit(role: CarRole, area: CarArea): boolean {
  return EDITS[role].includes(area)
}

/** Ver: o Administrador e a Leitura veem tudo; os outros, o que editam. */
export function carCanView(role: CarRole, area: CarArea): boolean {
  return role === "admin" || role === "reader" || EDITS[role].includes(area)
}

export const CAR_AREA_PATH: Record<CarArea, string> = {
  fleet: "/backoffice/frota",
  shops: "/backoffice/lojas",
  team: "/backoffice/equipa",
  customers: "/backoffice/clientes",
  brand: "/backoffice/marca",
  company: "/backoffice/empresa",
}

/** A primeira área que a função vê: é para onde o login leva. */
export function carHomePath(role: CarRole): string {
  const first = CAR_AREAS.find((area) => carCanView(role, area)) ?? "fleet"
  return CAR_AREA_PATH[first]
}

export type CarPlan = "base" | "pro" | "app"
export const CAR_PLANS: readonly CarPlan[] = ["base", "pro", "app"]

export type CarRequestStatus = "pending" | "more_docs" | "approved" | "rejected"

export type CarDocKind = "commercial_registry" | "licence" | "fleet_insurance" | "contact_id" | "other"
export const CAR_DOC_KINDS: readonly CarDocKind[] = [
  "commercial_registry",
  "licence",
  "fleet_insurance",
  "contact_id",
  "other",
]
/** Os documentos sem os quais o registo não se aprova (a licença só onde o país a exige). */
export const CAR_DOC_REQUIRED: readonly CarDocKind[] = ["commercial_registry", "fleet_insurance", "contact_id"]

export const CAR_DOC_MAX_BYTES = 8 * 1024 * 1024
export const CAR_DOC_MIME: readonly string[] = ["application/pdf", "image/png", "image/jpeg"]
export const CAR_IMAGE_MAX_BYTES = 4 * 1024 * 1024
export const CAR_IMAGE_MIME: readonly string[] = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"]

/** A password temporária vale 72 horas (A2). */
export const TEMP_PASSWORD_HOURS = 72

export interface CarRequestInput {
  commercialName: string
  legalName: string
  nif: string
  commercialRegistry: string
  licenceNumber: string
  licenceValidUntil: string
  country: string
  region: string
  city: string
  address: string
  contactName: string
  contactRole: string
  contactEmail: string
  contactPhone: string
  publicEmail: string
  publicPhone: string
  publicWhatsapp: string
  carsCount: string
  shopsCount: string
  desiredSlug: string
  notes: string
}

export const EMPTY_CAR_REQUEST: CarRequestInput = {
  commercialName: "",
  legalName: "",
  nif: "",
  commercialRegistry: "",
  licenceNumber: "",
  licenceValidUntil: "",
  country: "CV",
  region: "",
  city: "",
  address: "",
  contactName: "",
  contactRole: "",
  contactEmail: "",
  contactPhone: "",
  publicEmail: "",
  publicPhone: "",
  publicWhatsapp: "",
  carsCount: "",
  shopsCount: "",
  desiredSlug: "",
  notes: "",
}

export interface CarRequest extends CarRequestInput {
  id: string
  status: CarRequestStatus
  registeredByPartner: string | null
  registeredByPartnerName: string | null
  registeredByEmail: string
  decisionNote: string | null
  decidedByEmail: string | null
  decidedAt: string | null
  companyId: string | null
  createdAt: string
}

export interface CarDocument {
  id: string
  kind: CarDocKind
  fileName: string
  sizeBytes: number
  uploadedByEmail: string
  createdAt: string
}

export interface CarLogEntry {
  id: string
  action: string
  note: string | null
  actorEmail: string
  createdAt: string
}

export interface CarCompany {
  id: string
  slug: string
  status: "active" | "suspended"
  suspendReason: string | null
  plan: CarPlan | null
  parentPartnerId: string | null
  isDemo: boolean
  commercialName: string
  legalName: string | null
  nif: string | null
  commercialRegistry: string | null
  licenceNumber: string | null
  licenceValidUntil: string | null
  country: string | null
  region: string | null
  city: string | null
  address: string | null
  contactName: string | null
  contactRole: string | null
  contactEmail: string | null
  contactPhone: string | null
  publicEmail: string | null
  publicPhone: string | null
  publicWhatsapp: string | null
  logoUrl: string | null
  iconUrl: string | null
  coverUrl: string | null
  colorPrimary: string
  colorSecondary: string
  about: string | null
  openingHours: string | null
  socials: CarSocials
  defaultLocale: "pt" | "en" | "fr"
  poweredByWeefly: boolean
  createdAt: string
}

export const CAR_SOCIAL_KEYS = ["facebook", "instagram", "tiktok", "website"] as const
export type CarSocialKey = (typeof CAR_SOCIAL_KEYS)[number]
export type CarSocials = Partial<Record<CarSocialKey, string>>

export interface CarShop {
  id: string
  name: string
  address: string | null
  region: string | null
  phone: string | null
  openingHours: string | null
  isAirport: boolean
  active: boolean
}

export interface CarStaffMember {
  id: string
  userId: string
  email: string
  name: string
  role: CarRole
  shopIds: string[]
  active: boolean
  mustChangePassword: boolean
  tempPasswordExpiresAt: string | null
  lastLoginAt: string | null
  createdAt: string
}

export interface CarAuditEntry {
  id: string
  actorEmail: string
  action: string
  target: string | null
  createdAt: string
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function isEmail(value: string): boolean {
  return EMAIL.test(value.trim())
}

export const HEX = /^#[0-9a-fA-F]{6}$/

/* ── A3 · contraste (WCAG 2.x) ────────────────────────────────────────────── */

function channel(value: number): number {
  const v = value / 255
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

/** A razão de contraste entre duas cores `#rrggbb` (1 a 21). */
export function contrastRatio(a: string, b: string): number {
  if (!HEX.test(a) || !HEX.test(b)) return 1
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** O texto que se lê melhor por cima de `background`: branco ou quase preto. */
export function readableOn(background: string): "#FFFFFF" | "#0F172A" {
  return contrastRatio(background, "#FFFFFF") >= contrastRatio(background, "#0F172A") ? "#FFFFFF" : "#0F172A"
}

/**
 * Os avisos de contraste fraco da marca. As duas cores aparecem sobre o fundo
 * branco da montra (títulos, links, contornos, botões): abaixo de 3:1 quase
 * não se distinguem dele. O texto por cima de um botão escolhe-se sozinho
 * (`readableOn`), por isso esse nunca falha.
 */
export function brandContrastWarnings(primary: string, secondary: string): ("primary" | "secondary")[] {
  const out: ("primary" | "secondary")[] = []
  if (HEX.test(primary) && contrastRatio(primary, "#FFFFFF") < 3) out.push("primary")
  if (HEX.test(secondary) && contrastRatio(secondary, "#FFFFFF") < 3) out.push("secondary")
  return out
}
