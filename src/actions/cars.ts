"use server"

/**
 * WeeFly Pro Cars · Fase 1 · CAR1-03, CAR1-04, CAR1-05 · lojas, frota e montra.
 *
 * A empresa vem sempre da sessão (`carsContext`): nenhuma ação recebe o `id`
 * da empresa do browser, e cada linha é lida e escrita com esse `partner_id`.
 * Quem escreve é a service role, depois de a sessão dizer quem é.
 */

import { revalidatePath } from "next/cache"

import { createAdminClient } from "@/utils/supabase/admin"
import { getBoI18n } from "@/i18n/bo-server"
import { carsContext, type CarsContext } from "@/lib/cars/access"
import {
  CAR_DOC_KINDS,
  CAR_IMAGE_MAX_BYTES,
  CAR_PHOTOS_MAX,
  CAR_PHOTO_MIME,
  UUID,
  isIsoDate,
  validateVehicle,
  type CarDocKind,
  type CarVehicleInput,
} from "@/lib/cars/shared"

export type CarResult = { ok: true; notice?: string; id?: string; url?: string } | { ok: false; error: string; fields?: string[] }

type Admin = NonNullable<ReturnType<typeof createAdminClient>>
const BUCKET = "cars"
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }
const HEX = /^#[0-9a-fA-F]{6}$/
const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max)
const orNull = (v: string) => (v ? v : null)

function looksLike(mime: string, body: Buffer): boolean {
  if (mime === "image/png") return body.subarray(0, 4).toString("hex") === "89504e47"
  if (mime === "image/jpeg") return body.subarray(0, 3).toString("hex") === "ffd8ff"
  if (mime === "image/webp") return body.subarray(0, 4).toString("latin1") === "RIFF" && body.subarray(8, 12).toString("latin1") === "WEBP"
  return false
}

function touch() {
  revalidatePath("/agente/carros", "layout")
  revalidatePath("/montra", "layout")
  revalidatePath("/carros", "layout")
}

async function ctx(): Promise<{ me: CarsContext | null; admin: Admin; t: Awaited<ReturnType<typeof getBoI18n>>["t"] }> {
  const [{ t }, me] = await Promise.all([getBoI18n(), carsContext()])
  const admin = createAdminClient()
  return { me: admin ? me : null, admin: admin as Admin, t }
}

// ── CAR1-03 · lojas ──────────────────────────────────────────────────────────

export interface CarShopInput {
  id?: string
  name: string
  address: string
  region: string
  phone: string
  openingHours: string
  isAirport: boolean
}

export async function saveCarShop(input: CarShopInput): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const name = clean(input.name, 80)
  const region = clean(input.region, 80)
  const fields = [...(name.length < 2 ? ["name"] : []), ...(region.length < 2 ? ["region"] : [])]
  if (fields.length) return { ok: false, error: t("bo.cars.shops.errors.required"), fields }
  const row = {
    name,
    region,
    address: orNull(clean(input.address, 200)),
    phone: orNull(clean(input.phone, 40)),
    opening_hours: orNull(clean(input.openingHours, 200)),
    is_airport: Boolean(input.isAirport),
  }
  if (input.id) {
    if (!UUID.test(input.id)) return { ok: false, error: t("bo.cars.errors.notFound") }
    const { data, error } = await admin.from("car_shops").update(row).eq("id", input.id).eq("partner_id", me.partnerId).select("id")
    if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
    if (!data?.length) return { ok: false, error: t("bo.cars.errors.notFound") }
  } else {
    const { error } = await admin.from("car_shops").insert({ ...row, partner_id: me.partnerId })
    if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  }
  touch()
  return { ok: true, notice: t("bo.cars.shops.saved") }
}

/** Uma loja com carros não se apaga: desativa-se. Sem carros, apaga-se. */
export async function removeCarShop(id: string): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  if (!UUID.test(id)) return { ok: false, error: t("bo.cars.errors.notFound") }
  const { count } = await admin.from("car_vehicles").select("id", { count: "exact", head: true }).eq("partner_id", me.partnerId).eq("shop_id", id)
  if ((count ?? 0) > 0) return { ok: false, error: t("bo.cars.shops.errors.hasCars", { n: count ?? 0 }) }
  const { error } = await admin.from("car_shops").delete().eq("id", id).eq("partner_id", me.partnerId)
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  touch()
  return { ok: true, notice: t("bo.cars.shops.removed") }
}

// ── CAR1-04 · frota ──────────────────────────────────────────────────────────

export async function saveCarVehicle(id: string | null, input: CarVehicleInput): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const checked = validateVehicle(input)
  if (!checked.ok) return { ok: false, error: t("bo.cars.fleet.errors.fields"), fields: checked.fields }

  const { data: shop } = await admin.from("car_shops").select("id").eq("id", checked.row.shop_id).eq("partner_id", me.partnerId).maybeSingle()
  if (!shop) return { ok: false, error: t("bo.cars.fleet.errors.shopId"), fields: ["shopId"] }

  const taken = (error: { code?: string } | null): CarResult | null =>
    error?.code === "23505" ? { ok: false, error: t("bo.cars.fleet.errors.plateTaken"), fields: ["plate"] } : null

  if (id) {
    if (!UUID.test(id)) return { ok: false, error: t("bo.cars.errors.notFound") }
    const { data, error } = await admin.from("car_vehicles").update(checked.row).eq("id", id).eq("partner_id", me.partnerId).select("id")
    if (error) return taken(error) ?? { ok: false, error: t("bo.cars.errors.saveFailed") }
    if (!data?.length) return { ok: false, error: t("bo.cars.errors.notFound") }
    touch()
    return { ok: true, notice: t("bo.cars.fleet.saved"), id }
  }
  const { data, error } = await admin
    .from("car_vehicles")
    .insert({ ...checked.row, partner_id: me.partnerId, created_by_email: me.email })
    .select("id")
    .single()
  if (error || !data) return taken(error) ?? { ok: false, error: t("bo.cars.errors.saveFailed") }
  touch()
  return { ok: true, notice: t("bo.cars.fleet.created"), id: (data as { id: string }).id }
}

async function vehicleOf(admin: Admin, me: CarsContext, id: string): Promise<{ id: string } | null> {
  if (!UUID.test(id)) return null
  const { data } = await admin.from("car_vehicles").select("id").eq("id", id).eq("partner_id", me.partnerId).maybeSingle()
  return (data as { id: string } | null) ?? null
}

/** Os três interruptores da lista: estado, "Na minha montra" e "Na WeeFly". */
export async function setCarVehicleFlags(
  id: string,
  patch: { status?: string; onStorefront?: boolean; onWeefly?: boolean }
): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  if (!(await vehicleOf(admin, me, id))) return { ok: false, error: t("bo.cars.errors.notFound") }
  const row: Record<string, unknown> = {}
  if (patch.status !== undefined) {
    if (!["available", "hidden", "maintenance"].includes(patch.status)) return { ok: false, error: t("bo.cars.errors.saveFailed") }
    row.status = patch.status
  }
  if (patch.onStorefront !== undefined) row.on_storefront = Boolean(patch.onStorefront)
  if (patch.onWeefly !== undefined) row.on_weefly = Boolean(patch.onWeefly)
  if (Object.keys(row).length === 0) return { ok: true }
  const { error } = await admin.from("car_vehicles").update(row).eq("id", id).eq("partner_id", me.partnerId)
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  touch()
  return { ok: true, notice: t("bo.cars.fleet.saved") }
}

export async function removeCarVehicle(id: string): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  if (!(await vehicleOf(admin, me, id))) return { ok: false, error: t("bo.cars.errors.notFound") }
  const { data: photos } = await admin.from("car_vehicle_photos").select("path").eq("vehicle_id", id)
  const { error } = await admin.from("car_vehicles").delete().eq("id", id).eq("partner_id", me.partnerId)
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  const paths = ((photos ?? []) as { path: string }[]).map((p) => p.path)
  if (paths.length) await admin.storage.from(BUCKET).remove(paths)
  touch()
  return { ok: true, notice: t("bo.cars.fleet.removed") }
}

async function readImage(formData: FormData, t: (k: string, v?: Record<string, string | number>) => string) {
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { error: t("bo.cars.errors.fileMissing") }
  if (file.size > CAR_IMAGE_MAX_BYTES) return { error: t("bo.cars.errors.imageSize") }
  const body = Buffer.from(await file.arrayBuffer())
  if (!CAR_PHOTO_MIME.includes(file.type) || !looksLike(file.type, body)) return { error: t("bo.cars.errors.imageType") }
  return { body, type: file.type }
}

export async function uploadCarPhoto(formData: FormData): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const vehicle = await vehicleOf(admin, me, String(formData.get("vehicleId") ?? ""))
  if (!vehicle) return { ok: false, error: t("bo.cars.errors.notFound") }
  const image = await readImage(formData, t)
  if ("error" in image) return { ok: false, error: image.error as string }

  const { data: existing } = await admin.from("car_vehicle_photos").select("position").eq("vehicle_id", vehicle.id).order("position", { ascending: false })
  const list = (existing ?? []) as { position: number }[]
  if (list.length >= CAR_PHOTOS_MAX) return { ok: false, error: t("bo.cars.fleet.errors.photosMax", { max: CAR_PHOTOS_MAX }) }

  const path = `${me.partnerId}/vehicles/${vehicle.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${EXT[image.type]}`
  const bucket = admin.storage.from(BUCKET)
  const { error: upError } = await bucket.upload(path, image.body, { contentType: image.type, cacheControl: "31536000", upsert: false })
  if (upError) {
    console.error("[cars] foto falhou:", upError.message)
    return { ok: false, error: t("bo.cars.errors.uploadFailed") }
  }
  const { error } = await admin.from("car_vehicle_photos").insert({
    vehicle_id: vehicle.id,
    url: bucket.getPublicUrl(path).data.publicUrl,
    path,
    position: list.length > 0 ? Number(list[0].position) + 1 : 0,
  })
  if (error) {
    await bucket.remove([path])
    return { ok: false, error: t("bo.cars.errors.saveFailed") }
  }
  touch()
  return { ok: true, notice: t("bo.cars.fleet.photoAdded") }
}

async function photoOf(admin: Admin, me: CarsContext, photoId: string) {
  if (!UUID.test(photoId)) return null
  const { data } = await admin.from("car_vehicle_photos").select("id, vehicle_id, path, position").eq("id", photoId).maybeSingle()
  const photo = data as { id: string; vehicle_id: string; path: string; position: number } | null
  if (!photo || !(await vehicleOf(admin, me, photo.vehicle_id))) return null
  return photo
}

export async function removeCarPhoto(photoId: string): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const photo = await photoOf(admin, me, photoId)
  if (!photo) return { ok: false, error: t("bo.cars.errors.notFound") }
  const { error } = await admin.from("car_vehicle_photos").delete().eq("id", photo.id)
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  await admin.storage.from(BUCKET).remove([photo.path])
  touch()
  return { ok: true, notice: t("bo.cars.fleet.photoRemoved") }
}

/** "A primeira é a capa": a foto escolhida passa para a frente. */
export async function setCarCover(photoId: string): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const photo = await photoOf(admin, me, photoId)
  if (!photo) return { ok: false, error: t("bo.cars.errors.notFound") }
  const { data } = await admin.from("car_vehicle_photos").select("position").eq("vehicle_id", photo.vehicle_id).order("position").limit(1)
  const first = ((data ?? []) as { position: number }[])[0]?.position ?? 0
  const { error } = await admin.from("car_vehicle_photos").update({ position: first - 1 }).eq("id", photo.id)
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  touch()
  return { ok: true, notice: t("bo.cars.fleet.coverSet") }
}

export async function saveCarDocument(vehicleId: string, kind: CarDocKind, validUntil: string): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  if (!(CAR_DOC_KINDS as readonly string[]).includes(kind) || !isIsoDate(validUntil)) {
    return { ok: false, error: t("bo.cars.fleet.errors.docDate") }
  }
  if (!(await vehicleOf(admin, me, vehicleId))) return { ok: false, error: t("bo.cars.errors.notFound") }
  const { error } = await admin
    .from("car_vehicle_documents")
    .upsert({ vehicle_id: vehicleId, kind, valid_until: validUntil, updated_at: new Date().toISOString() }, { onConflict: "vehicle_id,kind" })
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  touch()
  return { ok: true, notice: t("bo.cars.fleet.docSaved") }
}

// ── CAR1-05 · montra ─────────────────────────────────────────────────────────

export interface CarStorefrontInput {
  enabled: boolean
  commercialName: string
  colorPrimary: string
  about: string
  phone: string
  whatsapp: string
  email: string
  openingHours: string
}

export async function saveCarStorefront(input: CarStorefrontInput): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const fields: string[] = []
  const color = clean(input.colorPrimary, 7)
  if (!HEX.test(color)) fields.push("colorPrimary")
  const email = clean(input.email, 120).toLowerCase()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.push("email")
  const whatsapp = clean(input.whatsapp, 40)
  /* Com indicativo do país: sem ele o link wa.me não chega à empresa. */
  if (whatsapp && !/^\+\d{8,15}$/.test(whatsapp)) fields.push("whatsapp")
  /* Uma montra ligada sem WhatsApp não tem botão de contacto. */
  if (input.enabled && !whatsapp) fields.push("whatsapp")
  if (fields.length) return { ok: false, error: t("bo.cars.storefront.errors.fields"), fields }

  const { error } = await admin.from("car_storefronts").upsert(
    {
      partner_id: me.partnerId,
      enabled: Boolean(input.enabled),
      commercial_name: orNull(clean(input.commercialName, 80)),
      color_primary: color,
      about: orNull(clean(input.about, 1500)),
      phone: orNull(clean(input.phone, 40)),
      whatsapp: orNull(whatsapp),
      email: orNull(email),
      opening_hours: orNull(clean(input.openingHours, 200)),
    },
    { onConflict: "partner_id" }
  )
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  touch()
  return { ok: true, notice: t("bo.cars.storefront.saved") }
}

/** O logótipo ou a capa da montra. `kind`: `logo` | `cover`. */
export async function uploadCarStorefrontImage(formData: FormData): Promise<CarResult> {
  const { me, admin, t } = await ctx()
  if (!me) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const kind = String(formData.get("kind") ?? "")
  if (kind !== "logo" && kind !== "cover") return { ok: false, error: t("bo.cars.errors.saveFailed") }
  const image = await readImage(formData, t)
  if ("error" in image) return { ok: false, error: image.error as string }

  const path = `${me.partnerId}/storefront/${kind}-${Date.now()}.${EXT[image.type]}`
  const bucket = admin.storage.from(BUCKET)
  const { error: upError } = await bucket.upload(path, image.body, { contentType: image.type, cacheControl: "31536000", upsert: false })
  if (upError) return { ok: false, error: t("bo.cars.errors.uploadFailed") }
  const url = bucket.getPublicUrl(path).data.publicUrl
  const column = kind === "logo" ? "logo_url" : "cover_url"
  const { error } = await admin.from("car_storefronts").upsert({ partner_id: me.partnerId, [column]: url }, { onConflict: "partner_id" })
  if (error) {
    await bucket.remove([path])
    return { ok: false, error: t("bo.cars.errors.saveFailed") }
  }
  touch()
  return { ok: true, notice: t("bo.cars.storefront.imageSaved"), url }
}
