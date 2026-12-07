"use server"

/**
 * WeeFly Pro Cars · A3 a A6 · o backoffice da empresa.
 *
 * A empresa vem do endereço e a pessoa da sessão (`lib/cars/session`); nenhuma
 * ação recebe o `id` da empresa do browser. Cada alteração confirma a função
 * (A5: Administrador tudo; Gestor de frota frota e lojas; Balcão clientes;
 * Leitura nada) e fica na auditoria da empresa.
 */

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"

import { createClient } from "@/utils/supabase/server"
import { createAdminClient } from "@/utils/supabase/admin"
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from "@/i18n/config"
import { isBoLocale } from "@/i18n/bo"
import { carAudit, carCompanyUrl, hostCarCompany } from "@/lib/cars/company"
import { getCarI18n } from "@/lib/cars/i18n"
import { ensureStaffUser, resetStaffPassword } from "@/lib/cars/provision"
import { carEditor, carSession, tempPasswordExpired, type CarSession } from "@/lib/cars/session"
import { sendCarStaffInvite } from "@/lib/emails/cars"
import {
  CAR_IMAGE_MAX_BYTES,
  CAR_IMAGE_MIME,
  CAR_SOCIAL_KEYS,
  HEX,
  carHomePath,
  isCarRole,
  isEmail,
  type CarRole,
  type CarSocials,
} from "@/lib/cars/shared"

export interface CarStaffCredentials {
  email: string
  password: string | null
  expiresAt: string | null
}

export type CarResult =
  | { ok: true; notice?: string; credentials?: CarStaffCredentials }
  | { ok: false; error: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PHONE = /^\+[1-9]\d{6,14}$/
const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max)
const orNull = (v: string) => (v ? v : null)

function touch() {
  revalidatePath("/backoffice", "layout")
  revalidatePath("/montra", "layout")
}

/* ── A4 · entrar, sair, trocar a password ─────────────────────────────────── */

export type CarSignInState = { error?: string } | undefined

export async function carSignIn(_prev: CarSignInState, formData: FormData): Promise<CarSignInState> {
  const company = await hostCarCompany()
  if (!company || company.status !== "active") return { error: "bo.cars.login.unavailable" }

  const email = clean(formData.get("email"), 160).toLowerCase()
  const password = String(formData.get("password") ?? "")
  if (!email || !password) return { error: "bo.cars.login.fill" }

  const supabase = createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error || !data.user) {
    if (error?.status === 429) return { error: "bo.cars.login.rateLimited" }
    return { error: "bo.cars.login.invalid" }
  }

  /* A conta existe, mas é desta empresa? A resposta para quem não é tem de
     ser a mesma de uma password errada: não se diz quem é cliente de quem. */
  const admin = createAdminClient()
  const { data: row } = admin
    ? await admin
        .from("car_staff")
        .select("id, role, active, must_change_password, temp_password_expires_at")
        .eq("company_id", company.id)
        .eq("user_id", data.user.id)
        .maybeSingle()
    : { data: null }
  const staff = row as {
    id: string
    role: string
    active: boolean
    must_change_password: boolean
    temp_password_expires_at: string | null
  } | null
  if (!admin || !staff || !staff.active || !isCarRole(staff.role)) {
    await supabase.auth.signOut()
    return { error: "bo.cars.login.invalid" }
  }
  if (
    staff.must_change_password &&
    staff.temp_password_expires_at &&
    new Date(staff.temp_password_expires_at).getTime() < Date.now()
  ) {
    await supabase.auth.signOut()
    return { error: "bo.cars.login.expired" }
  }

  await admin.from("car_staff").update({ last_login_at: new Date().toISOString() }).eq("id", staff.id)
  revalidatePath("/backoffice", "layout")
  redirect(staff.must_change_password ? "/backoffice/password" : carHomePath(staff.role))
}

export async function carSignOut(): Promise<void> {
  try {
    await createClient().auth.signOut()
  } catch {
    /* mesmo que falhe do lado do servidor, o ecrã volta ao login */
  }
  redirect("/backoffice/entrar")
}

export type CarPasswordState = { error?: string } | undefined

/** A-T4 · o primeiro login obriga a trocar a password temporária. */
export async function changeCarPassword(_prev: CarPasswordState, formData: FormData): Promise<CarPasswordState> {
  const session = await carSession()
  if (!session) redirect("/backoffice/entrar")
  if (tempPasswordExpired(session.staff)) {
    await createClient().auth.signOut()
    return { error: "bo.cars.login.expired" }
  }

  const password = String(formData.get("password") ?? "")
  const confirm = String(formData.get("confirm") ?? "")
  if (password.length < 10) return { error: "bo.cars.password.tooShort" }
  if (password !== confirm) return { error: "bo.cars.password.mismatch" }

  const supabase = createClient()
  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    if (/different from the old|same as the old|same_password/i.test(`${error.code} ${error.message}`)) {
      return { error: "bo.cars.password.same" }
    }
    if (/weak/i.test(`${error.code} ${error.message}`)) return { error: "bo.cars.password.weak" }
    console.error("[cars] trocar password falhou:", error.message)
    return { error: "bo.cars.password.failed" }
  }

  const admin = createAdminClient()
  if (admin) {
    /* A password é da conta: deixa de ser temporária em todas as empresas dela. */
    await admin
      .from("car_staff")
      .update({ must_change_password: false, temp_password_expires_at: null })
      .eq("user_id", session.userId)
    await carAudit(admin, {
      companyId: session.company.id,
      actorUserId: session.userId,
      actorEmail: session.email,
      action: "password_changed",
      target: session.email,
    })
  }
  revalidatePath("/backoffice", "layout")
  redirect(carHomePath(session.staff.role))
}

export async function setCarLocale(locale: string): Promise<void> {
  if (!isBoLocale(locale)) return
  cookies().set(LOCALE_COOKIE, locale, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax" })
  revalidatePath("/", "layout")
}

async function ctx(area: Parameters<typeof carEditor>[0]) {
  const session = await carEditor(area)
  const company = session?.company ?? (await hostCarCompany())
  const { t } = getCarI18n(company)
  const admin = createAdminClient()
  return { session: admin ? session : null, admin: admin!, t }
}

function audit(admin: NonNullable<ReturnType<typeof createAdminClient>>, session: CarSession, action: string, target: string | null, before?: unknown, after?: unknown) {
  return carAudit(admin, {
    companyId: session.company.id,
    actorUserId: session.userId,
    actorEmail: session.email,
    action,
    target,
    before,
    after,
  })
}

/* ── A3 · a marca ─────────────────────────────────────────────────────────── */

export interface CarBrandInput {
  colorPrimary: string
  colorSecondary: string
  about: string
  openingHours: string
  publicEmail: string
  publicPhone: string
  publicWhatsapp: string
  socials: CarSocials
  defaultLocale: string
}

function socialUrl(value: string | undefined): string | null | false {
  const v = clean(value, 300)
  if (!v) return null
  try {
    const url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`)
    if (url.protocol !== "https:" && url.protocol !== "http:") return false
    return url.toString()
  } catch {
    return false
  }
}

export async function saveCarBrand(input: CarBrandInput): Promise<CarResult> {
  const { session, admin, t } = await ctx("brand")
  if (!session) return { ok: false, error: t("bo.cars.errors.notAllowed") }

  const primary = clean(input.colorPrimary, 7)
  const secondary = clean(input.colorSecondary, 7)
  if (!HEX.test(primary) || !HEX.test(secondary)) return { ok: false, error: t("bo.cars.errors.colour") }
  const publicEmail = clean(input.publicEmail, 160).toLowerCase()
  const publicPhone = clean(input.publicPhone, 20).replace(/\s+/g, "")
  const publicWhatsapp = clean(input.publicWhatsapp, 20).replace(/\s+/g, "")
  if (publicEmail && !isEmail(publicEmail)) return { ok: false, error: t("bo.cars.errors.email") }
  if ((publicPhone && !PHONE.test(publicPhone)) || (publicWhatsapp && !PHONE.test(publicWhatsapp))) {
    return { ok: false, error: t("bo.cars.errors.phone") }
  }
  const socials: CarSocials = {}
  for (const key of CAR_SOCIAL_KEYS) {
    const url = socialUrl(input.socials?.[key])
    if (url === false) return { ok: false, error: t("bo.cars.errors.url") }
    if (url) socials[key] = url
  }

  const after = {
    color_primary: primary.toUpperCase(),
    color_secondary: secondary.toUpperCase(),
    about: orNull(clean(input.about, 2000)),
    opening_hours: orNull(clean(input.openingHours, 600)),
    public_email: orNull(publicEmail),
    public_phone: orNull(publicPhone),
    public_whatsapp: orNull(publicWhatsapp),
    socials,
    default_locale: isBoLocale(input.defaultLocale) ? input.defaultLocale : session.company.defaultLocale,
  }
  const { error } = await admin.from("car_companies").update(after).eq("id", session.company.id)
  if (error) {
    console.error("[cars] marca falhou:", error.message)
    return { ok: false, error: t("bo.cars.errors.saveFailed") }
  }
  await audit(admin, session, "brand_updated", null, {
    color_primary: session.company.colorPrimary,
    color_secondary: session.company.colorSecondary,
    about: session.company.about,
    opening_hours: session.company.openingHours,
    public_email: session.company.publicEmail,
    public_phone: session.company.publicPhone,
    public_whatsapp: session.company.publicWhatsapp,
    socials: session.company.socials,
    default_locale: session.company.defaultLocale,
  }, after)
  touch()
  return { ok: true, notice: t("bo.cars.notice.saved") }
}

const IMAGE_SLOT = { logo: "logo_url", icon: "icon_url", cover: "cover_url" } as const
type ImageSlot = keyof typeof IMAGE_SLOT
const IMAGE_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
}

function imageLooksLike(mime: string, body: Buffer): boolean {
  if (mime === "image/png") return body.subarray(0, 4).toString("hex") === "89504e47"
  if (mime === "image/jpeg") return body.subarray(0, 3).toString("hex") === "ffd8ff"
  if (mime === "image/webp") return body.subarray(0, 4).toString("latin1") === "RIFF" && body.subarray(8, 12).toString("latin1") === "WEBP"
  if (mime === "image/svg+xml") {
    const head = body.subarray(0, 2048).toString("utf8").toLowerCase()
    return head.includes("<svg") && !/<script|javascript:|onload=/.test(body.toString("utf8").toLowerCase())
  }
  return false
}

/** O caminho dentro do bucket `cars` de um URL público, para apagar o anterior. */
function bucketPath(url: string | null): string | null {
  const marker = "/storage/v1/object/public/cars/"
  const i = url ? url.indexOf(marker) : -1
  return i >= 0 && url ? decodeURIComponent(url.slice(i + marker.length).split("?")[0]) : null
}

export async function uploadCarBrandImage(formData: FormData): Promise<CarResult> {
  const { session, admin, t } = await ctx("brand")
  if (!session) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const slot = String(formData.get("slot") ?? "") as ImageSlot
  if (!(slot in IMAGE_SLOT)) return { ok: false, error: t("bo.cars.errors.saveFailed") }

  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: t("bo.cars.errors.fileMissing") }
  if (file.size > CAR_IMAGE_MAX_BYTES) return { ok: false, error: t("bo.cars.errors.imageSize") }
  const body = Buffer.from(await file.arrayBuffer())
  if (!CAR_IMAGE_MIME.includes(file.type) || !imageLooksLike(file.type, body)) {
    return { ok: false, error: t("bo.cars.errors.imageType") }
  }

  const path = `${session.company.id}/brand/${slot}-${Date.now()}.${IMAGE_EXT[file.type]}`
  const bucket = admin.storage.from("cars")
  const { error: upError } = await bucket.upload(path, body, { contentType: file.type, cacheControl: "31536000", upsert: false })
  if (upError) {
    console.error("[cars] imagem falhou:", upError.message)
    return { ok: false, error: t("bo.cars.errors.uploadFailed") }
  }
  const url = bucket.getPublicUrl(path).data.publicUrl
  const column = IMAGE_SLOT[slot]
  const previous = slot === "logo" ? session.company.logoUrl : slot === "icon" ? session.company.iconUrl : session.company.coverUrl
  const { error } = await admin.from("car_companies").update({ [column]: url }).eq("id", session.company.id)
  if (error) {
    await bucket.remove([path])
    return { ok: false, error: t("bo.cars.errors.saveFailed") }
  }
  const old = bucketPath(previous)
  if (old && old.startsWith(`${session.company.id}/`)) await bucket.remove([old])
  await audit(admin, session, "brand_image_updated", slot)
  touch()
  return { ok: true, notice: t("bo.cars.notice.imageSaved") }
}

export async function removeCarBrandImage(slot: string): Promise<CarResult> {
  const { session, admin, t } = await ctx("brand")
  if (!session || !(slot in IMAGE_SLOT)) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const s = slot as ImageSlot
  const previous = s === "logo" ? session.company.logoUrl : s === "icon" ? session.company.iconUrl : session.company.coverUrl
  const { error } = await admin.from("car_companies").update({ [IMAGE_SLOT[s]]: null }).eq("id", session.company.id)
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  const old = bucketPath(previous)
  if (old && old.startsWith(`${session.company.id}/`)) await admin.storage.from("cars").remove([old])
  await audit(admin, session, "brand_image_removed", s)
  touch()
  return { ok: true, notice: t("bo.cars.notice.imageRemoved") }
}

/* ── Perfil da empresa ────────────────────────────────────────────────────── */

export interface CarProfileInput {
  commercialName: string
  region: string
  city: string
  address: string
  licenceNumber: string
  licenceValidUntil: string
  contactName: string
  contactRole: string
  contactEmail: string
  contactPhone: string
}

/** O nome legal, o NIF e o país são os do registo aprovado: só a WeeFly os muda. */
export async function saveCarProfile(input: CarProfileInput): Promise<CarResult> {
  const { session, admin, t } = await ctx("company")
  if (!session) return { ok: false, error: t("bo.cars.errors.notAllowed") }

  const commercialName = clean(input.commercialName, 120)
  const contactEmail = clean(input.contactEmail, 160).toLowerCase()
  const contactPhone = clean(input.contactPhone, 20).replace(/\s+/g, "")
  const licenceValidUntil = clean(input.licenceValidUntil, 10)
  if (commercialName.length < 2) return { ok: false, error: t("bo.cars.errors.name") }
  if (contactEmail && !isEmail(contactEmail)) return { ok: false, error: t("bo.cars.errors.email") }
  if (contactPhone && !PHONE.test(contactPhone)) return { ok: false, error: t("bo.cars.errors.phone") }
  if (licenceValidUntil && !/^\d{4}-\d{2}-\d{2}$/.test(licenceValidUntil)) return { ok: false, error: t("bo.cars.errors.date") }

  const after = {
    commercial_name: commercialName,
    region: orNull(clean(input.region, 80)),
    city: orNull(clean(input.city, 80)),
    address: orNull(clean(input.address, 240)),
    licence_number: orNull(clean(input.licenceNumber, 80)),
    licence_valid_until: orNull(licenceValidUntil),
    contact_name: orNull(clean(input.contactName, 120)),
    contact_role: orNull(clean(input.contactRole, 80)),
    contact_email: orNull(contactEmail),
    contact_phone: orNull(contactPhone),
  }
  const { error } = await admin.from("car_companies").update(after).eq("id", session.company.id)
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  await audit(admin, session, "profile_updated", null, {
    commercial_name: session.company.commercialName,
    region: session.company.region,
    city: session.company.city,
    address: session.company.address,
    licence_number: session.company.licenceNumber,
    licence_valid_until: session.company.licenceValidUntil,
    contact_name: session.company.contactName,
    contact_role: session.company.contactRole,
    contact_email: session.company.contactEmail,
    contact_phone: session.company.contactPhone,
  }, after)
  touch()
  return { ok: true, notice: t("bo.cars.notice.saved") }
}

/* ── A6 · as lojas ────────────────────────────────────────────────────────── */

export interface CarShopInput {
  id?: string | null
  name: string
  address: string
  region: string
  phone: string
  openingHours: string
  isAirport: boolean
}

/** Quem está limitado a lojas só mexe nas dele, e não cria lojas novas. */
function mayTouchShop(session: CarSession, shopId: string | null): boolean {
  if (session.staff.role === "admin" || session.staff.shopIds.length === 0) return true
  return shopId !== null && session.staff.shopIds.includes(shopId)
}

export async function saveCarShop(input: CarShopInput): Promise<CarResult> {
  const { session, admin, t } = await ctx("shops")
  if (!session) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const id = input.id && UUID.test(input.id) ? input.id : null
  if (!mayTouchShop(session, id)) return { ok: false, error: t("bo.cars.errors.shopScope") }

  const name = clean(input.name, 120)
  const phone = clean(input.phone, 20).replace(/\s+/g, "")
  if (name.length < 2) return { ok: false, error: t("bo.cars.errors.name") }
  if (phone && !PHONE.test(phone)) return { ok: false, error: t("bo.cars.errors.phone") }
  const row = {
    name,
    address: orNull(clean(input.address, 240)),
    region: orNull(clean(input.region, 80)),
    phone: orNull(phone),
    opening_hours: orNull(clean(input.openingHours, 400)),
    is_airport: Boolean(input.isAirport),
  }

  if (id) {
    const { data: before } = await admin.from("car_shops").select("name, address, region, phone, opening_hours, is_airport").eq("id", id).eq("company_id", session.company.id).maybeSingle()
    if (!before) return { ok: false, error: t("bo.cars.errors.notFound") }
    const { error } = await admin.from("car_shops").update(row).eq("id", id).eq("company_id", session.company.id)
    if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
    await audit(admin, session, "shop_updated", name, before, row)
  } else {
    const { error } = await admin.from("car_shops").insert({ ...row, company_id: session.company.id })
    if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
    await audit(admin, session, "shop_created", name, null, row)
  }
  touch()
  return { ok: true, notice: t("bo.cars.notice.saved") }
}

export async function setCarShopActive(input: { id: string; active: boolean }): Promise<CarResult> {
  const { session, admin, t } = await ctx("shops")
  if (!session || !UUID.test(input.id)) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  if (!mayTouchShop(session, input.id)) return { ok: false, error: t("bo.cars.errors.shopScope") }
  const { data, error } = await admin
    .from("car_shops")
    .update({ active: Boolean(input.active) })
    .eq("id", input.id)
    .eq("company_id", session.company.id)
    .select("name")
  if (error || !data?.length) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  await audit(admin, session, input.active ? "shop_reactivated" : "shop_deactivated", (data[0] as { name: string }).name)
  touch()
  return { ok: true, notice: t("bo.cars.notice.saved") }
}

/* ── A5 · a equipa ────────────────────────────────────────────────────────── */

export interface CarStaffInput {
  id?: string | null
  name: string
  email?: string
  role: string
  shopIds: string[]
}

async function companyShopIds(admin: NonNullable<ReturnType<typeof createAdminClient>>, companyId: string, wanted: string[]): Promise<string[]> {
  const ids = Array.from(new Set((wanted ?? []).filter((id) => UUID.test(id))))
  if (!ids.length) return []
  const { data } = await admin.from("car_shops").select("id").eq("company_id", companyId).in("id", ids)
  return ((data ?? []) as { id: string }[]).map((r) => r.id)
}

async function activeAdmins(admin: NonNullable<ReturnType<typeof createAdminClient>>, companyId: string): Promise<string[]> {
  const { data } = await admin.from("car_staff").select("id").eq("company_id", companyId).eq("role", "admin").eq("active", true)
  return ((data ?? []) as { id: string }[]).map((r) => r.id)
}

/** Convidar: cria a conta (ou usa a que existe) e devolve a password temporária uma só vez. */
export async function inviteCarStaff(input: CarStaffInput): Promise<CarResult> {
  const { session, admin, t } = await ctx("team")
  if (!session) return { ok: false, error: t("bo.cars.errors.notAllowed") }

  const name = clean(input.name, 120)
  const email = clean(input.email, 160).toLowerCase()
  if (name.length < 2) return { ok: false, error: t("bo.cars.errors.name") }
  if (!isEmail(email)) return { ok: false, error: t("bo.cars.errors.email") }
  if (!isCarRole(input.role)) return { ok: false, error: t("bo.cars.errors.role") }
  const role: CarRole = input.role

  const { data: dup } = await admin.from("car_staff").select("id").eq("company_id", session.company.id).eq("email", email).maybeSingle()
  if (dup) return { ok: false, error: t("bo.cars.errors.staffExists") }

  const shopIds = role === "admin" ? [] : await companyShopIds(admin, session.company.id, input.shopIds)
  const user = await ensureStaffUser(admin, { email, name })
  if (!user.ok) return { ok: false, error: t("bo.cars.errors.accountFailed") }

  const { error } = await admin.from("car_staff").insert({
    company_id: session.company.id,
    user_id: user.userId,
    email,
    name,
    role,
    shop_ids: shopIds,
    must_change_password: Boolean(user.password),
    temp_password_expires_at: user.expiresAt,
    invited_by_email: session.email,
  })
  if (error) {
    console.error("[cars] convidar falhou:", error.code, error.message)
    return { ok: false, error: t(error.code === "23505" ? "bo.cars.errors.staffExists" : "bo.cars.errors.saveFailed") }
  }
  await audit(admin, session, "staff_invited", email, null, { name, role, shop_ids: shopIds })
  const url = carCompanyUrl(session.company.slug)
  const sent = url
    ? await sendCarStaffInvite({ to: email, name, companyName: session.company.commercialName, url, newAccount: Boolean(user.password) })
    : { ok: false as const }
  touch()
  return {
    ok: true,
    notice: t(sent.ok ? "bo.cars.notice.invitedEmail" : "bo.cars.notice.invited"),
    credentials: { email, password: user.password, expiresAt: user.expiresAt },
  }
}

export async function updateCarStaff(input: CarStaffInput): Promise<CarResult> {
  const { session, admin, t } = await ctx("team")
  if (!session || !input.id || !UUID.test(input.id)) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const name = clean(input.name, 120)
  if (name.length < 2) return { ok: false, error: t("bo.cars.errors.name") }
  if (!isCarRole(input.role)) return { ok: false, error: t("bo.cars.errors.role") }
  const role: CarRole = input.role

  const { data: before } = await admin
    .from("car_staff")
    .select("id, email, name, role, shop_ids, active")
    .eq("id", input.id)
    .eq("company_id", session.company.id)
    .maybeSingle()
  const row = before as { id: string; email: string; name: string; role: string; shop_ids: string[]; active: boolean } | null
  if (!row) return { ok: false, error: t("bo.cars.errors.notFound") }

  /* A empresa não pode ficar sem Administrador. */
  if (row.role === "admin" && role !== "admin" && row.active) {
    const admins = await activeAdmins(admin, session.company.id)
    if (admins.length <= 1) return { ok: false, error: t("bo.cars.errors.lastAdmin") }
  }
  const shopIds = role === "admin" ? [] : await companyShopIds(admin, session.company.id, input.shopIds)
  const after = { name, role, shop_ids: shopIds }
  const { error } = await admin.from("car_staff").update(after).eq("id", row.id)
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  await audit(admin, session, "staff_updated", row.email, { name: row.name, role: row.role, shop_ids: row.shop_ids }, after)
  touch()
  return { ok: true, notice: t("bo.cars.notice.saved") }
}

/** Desativar mantém a linha e o histórico; a pessoa deixa de entrar no pedido seguinte. */
export async function setCarStaffActive(input: { id: string; active: boolean }): Promise<CarResult> {
  const { session, admin, t } = await ctx("team")
  if (!session || !UUID.test(input.id)) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const { data: before } = await admin
    .from("car_staff")
    .select("id, email, role, active")
    .eq("id", input.id)
    .eq("company_id", session.company.id)
    .maybeSingle()
  const row = before as { id: string; email: string; role: string; active: boolean } | null
  if (!row) return { ok: false, error: t("bo.cars.errors.notFound") }
  if (!input.active) {
    if (row.id === session.staff.id) return { ok: false, error: t("bo.cars.errors.self") }
    if (row.role === "admin" && row.active) {
      const admins = await activeAdmins(admin, session.company.id)
      if (admins.length <= 1) return { ok: false, error: t("bo.cars.errors.lastAdmin") }
    }
  }
  const { error } = await admin.from("car_staff").update({ active: Boolean(input.active) }).eq("id", row.id)
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  await audit(admin, session, input.active ? "staff_reactivated" : "staff_deactivated", row.email)
  touch()
  return { ok: true, notice: t("bo.cars.notice.saved") }
}

export async function resetCarStaffPassword(staffId: string): Promise<CarResult> {
  const { session, admin, t } = await ctx("team")
  if (!session || !UUID.test(staffId)) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const { data } = await admin
    .from("car_staff")
    .select("id, user_id, email")
    .eq("id", staffId)
    .eq("company_id", session.company.id)
    .maybeSingle()
  const row = data as { id: string; user_id: string; email: string } | null
  if (!row) return { ok: false, error: t("bo.cars.errors.notFound") }
  if (row.id === session.staff.id) return { ok: false, error: t("bo.cars.errors.self") }

  const reset = await resetStaffPassword(admin, row.user_id)
  if (!reset.ok) {
    return { ok: false, error: t(reset.reason === "foreign_account" ? "bo.cars.errors.foreignAccount" : "bo.cars.errors.accountFailed") }
  }
  await admin.from("car_staff").update({ must_change_password: true, temp_password_expires_at: reset.expiresAt }).eq("user_id", row.user_id)
  await admin.rpc("revoke_user_sessions", { p_user: row.user_id })
  await audit(admin, session, "staff_password_reset", row.email)
  touch()
  return {
    ok: true,
    notice: t("bo.cars.notice.passwordReset"),
    credentials: { email: row.email, password: reset.password, expiresAt: reset.expiresAt },
  }
}
