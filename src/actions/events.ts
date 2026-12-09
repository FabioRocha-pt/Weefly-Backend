"use server"

/**
 * WeeFly · Eventos VIP · as acções do back-office (EVT-01 a EVT-04, EVT-12).
 *
 * Quem pode:
 *   · criar e gerir eventos — o administrador da empresa (EVT-01 · "novo item
 *     no menu do administrador"), só com o canal Eventos VIP ligado (EVT-14);
 *   · entregar pulseiras — qualquer conta do back-office dessa empresa: quem
 *     está no balcão do levantamento não é forçosamente o administrador.
 *
 * A empresa é sempre a da sessão, nunca a do browser. A escrita vai pela
 * service role, depois desta verificação — as tabelas não têm política de
 * escrita (migração 0045).
 */

import { revalidatePath } from "next/cache"
import sharp from "sharp"
import { z } from "zod"

import { createAdminClient } from "@/utils/supabase/admin"
import { boIdentity, type BoIdentity } from "@/lib/bo-access"
import { partnerHasChannel } from "@/lib/channel-gate"
import { isKnownIata } from "@/lib/airports"
import { CURRENCIES } from "@/lib/pc/catalog"
import { parseMoney } from "@/lib/proposal-math"
import { canManageEvents, coverFileStem, eventsNotMigrated, mediaFileStem } from "@/lib/events"
import {
  EVENT_PHOTO_CAPTION_MAX,
  EVENT_PHOTO_TITLE_MAX,
  EVENT_PHOTOS_MAX,
  EVENT_SLUG,
  normalisePickup,
  normaliseTicketCode,
  slugify,
  type EventStatus,
} from "@/lib/events-shared"
import { getBoI18n } from "@/i18n/bo-server"

export type EventResult =
  | { ok: true; id?: string; notice?: string }
  | { ok: false; error: string }

type Admin = NonNullable<ReturnType<typeof createAdminClient>>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function touch(id?: string) {
  revalidatePath("/agente/eventos")
  if (id) {
    revalidatePath(`/agente/eventos/${id}`)
    revalidatePath(`/agente/eventos/${id}/levantamentos`)
  }
}

function touchPublic(slug?: string | null) {
  if (slug) revalidatePath(`/eventos/${slug}`)
}

async function eventsIdentity(need: "admin" | "staff"): Promise<{ identity: BoIdentity; partnerId: string } | null> {
  const identity = await boIdentity()
  const partnerId = identity?.tenant?.partnerId
  if (!identity || !partnerId) return null
  if (identity.profile && !identity.profile.backoffice) return null
  if (need === "admin" && !canManageEvents(identity)) return null
  if (!(await partnerHasChannel(partnerId, "EVT"))) return null
  return { identity, partnerId }
}

/** O evento, se for da empresa da sessão. */
async function ownEvent(admin: Admin, partnerId: string, id: string) {
  if (!UUID.test(id)) return null
  const { data, error } = await admin
    .from("events")
    .select("id, partner_id, name, slug, status, currency, starts_on, ends_on, city, airport, venue_name, cover_large, cover_small, cover_wide, poster_url")
    .eq("id", id)
    .maybeSingle()
  if (error || !data) return null
  const row = data as Record<string, any>
  return row.partner_id === partnerId ? row : null
}

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null)

const day = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || null)
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "bo.events.errors.date")

const eventSchema = z
  .object({
    name: z.string().trim().min(2, "bo.events.errors.name").max(160, "bo.events.errors.name"),
    slug: z.string().trim().toLowerCase().max(80).optional().transform((v) => v || ""),
    lineup: text(240),
    description: text(1200),
    programme: text(1500),
    startsOn: day,
    endsOn: day,
    doorsTime: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || null)
      .refine((v) => v === null || /^\d{2}:\d{2}$/.test(v), "bo.events.errors.time"),
    city: text(120),
    airport: z
      .string()
      .trim()
      .toUpperCase()
      .optional()
      .transform((v) => v || null)
      .refine((v) => v === null || isKnownIata(v), "bo.events.errors.airport"),
    venueName: text(160),
    venueAddress: text(240),
    venueMapUrl: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((v) => v || null)
      .refine((v) => v === null || /^https?:\/\//i.test(v), "bo.events.errors.mapUrl"),
    organiserName: text(160),
    organiserContact: text(240),
    minAge: z
      .union([z.number(), z.string()])
      .optional()
      .transform((v) => (v === undefined || v === "" || v === null ? null : Number(v)))
      .refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 99), "bo.events.errors.minAge"),
    currency: z.string().trim().toUpperCase().refine((v) => CURRENCIES.includes(v), "bo.events.errors.currency"),
    refundPolicy: text(1500),
  })
  .refine((v) => !v.startsOn || !v.endsOn || v.endsOn >= v.startsOn, { message: "bo.events.errors.dateOrder" })

export type EventInput = z.input<typeof eventSchema>

/** Um slug livre a partir do nome: `festival-praia`, `festival-praia-2`… */
async function freeSlug(admin: Admin, base: string): Promise<string | null> {
  const root = slugify(base)
  if (!root || root.length < 2) return null
  for (let n = 1; n <= 30; n += 1) {
    const candidate = n === 1 ? root : `${root.slice(0, 76)}-${n}`
    const { data, error } = await admin.from("events").select("id").eq("slug", candidate).maybeSingle()
    if (error) return null
    if (!data) return candidate
  }
  return null
}

/** O que falta para publicar (EVT-01). Devolve as chaves das frases. */
function missingToPublish(row: Record<string, any>, activeTypes: number): string[] {
  const missing: string[] = []
  if (!row.name) missing.push("name")
  if (!row.starts_on || !row.ends_on) missing.push("dates")
  if (!row.city) missing.push("city")
  if (!row.airport) missing.push("airport")
  if (!row.venue_name) missing.push("venue")
  if (activeTypes === 0) missing.push("ticketType")
  return missing
}

/** EVT-01 · criar ou editar um evento. Nasce sempre Rascunho. */
export async function saveEvent(id: string | null, input: EventInput): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }

  const parsed = eventSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: t(parsed.error.issues[0]?.message ?? "bo.events.errors.invalid") }
  const v = parsed.data

  const existing = id ? await ownEvent(admin, who.partnerId, id) : null
  if (id && !existing) return { ok: false, error: t("bo.events.errors.notFound") }

  /* O slug: escrito à mão tem de ser válido e livre; vazio, gera-se do nome. */
  let slug = existing?.slug as string | undefined
  if (v.slug && v.slug !== existing?.slug) {
    if (!EVENT_SLUG.test(v.slug) || v.slug.length < 2) return { ok: false, error: t("bo.events.errors.slug") }
    const { data: taken } = await admin.from("events").select("id").eq("slug", v.slug).maybeSingle()
    if (taken && (taken as { id: string }).id !== id) return { ok: false, error: t("bo.events.errors.slugTaken") }
    slug = v.slug
  } else if (!slug) {
    const free = await freeSlug(admin, v.name)
    if (!free) return { ok: false, error: t("bo.events.errors.slug") }
    slug = free
  }

  const row: Record<string, unknown> = {
    name: v.name,
    slug,
    lineup: v.lineup,
    description: v.description,
    programme: v.programme,
    starts_on: v.startsOn,
    ends_on: v.endsOn ?? v.startsOn,
    doors_time: v.doorsTime,
    city: v.city,
    airport: v.airport,
    venue_name: v.venueName,
    venue_address: v.venueAddress,
    venue_map_url: v.venueMapUrl,
    organiser_name: v.organiserName,
    organiser_contact: v.organiserContact,
    min_age: v.minAge,
    currency: v.currency,
    refund_policy: v.refundPolicy,
  }

  if (existing) {
    /* Um evento publicado não pode ficar sem o que o deixou publicar. */
    if (existing.status !== "draft") {
      const missing = missingToPublish({ ...row }, 1)
      if (missing.length) {
        return {
          ok: false,
          error: t("bo.events.errors.publishedIncomplete", {
            missing: missing.map((key) => t(`bo.events.missing.${key}`)).join(", "),
          }),
        }
      }
    }
    /* A moeda é a das entradas já pedidas: com entradas, não muda (R-2). */
    if (String(existing.currency).trim() !== v.currency) {
      const { count } = await admin
        .from("event_tickets")
        .select("id", { count: "exact", head: true })
        .eq("event_id", existing.id)
      if ((count ?? 0) > 0) return { ok: false, error: t("bo.events.errors.currencyLocked") }
    }
    const { error } = await admin.from("events").update(row).eq("id", existing.id)
    if (error) {
      console.error("[events] guardar falhou:", error.message)
      return { ok: false, error: t(error.code === "23505" ? "bo.events.errors.slugTaken" : "bo.events.errors.saveFailed") }
    }
    touch(existing.id)
    touchPublic(existing.slug)
    touchPublic(slug)
    return { ok: true, id: existing.id, notice: t("bo.events.notice.saved") }
  }

  const { data, error } = await admin
    .from("events")
    .insert({
      ...row,
      partner_id: who.partnerId,
      status: "draft",
      created_by: who.identity.userId,
      created_by_email: who.identity.email,
    })
    .select("id")
    .single()
  if (error || !data) {
    console.error("[events] criar falhou:", error?.message)
    return {
      ok: false,
      error: t(
        eventsNotMigrated(error)
          ? "bo.events.errors.migration"
          : error?.code === "23505"
            ? "bo.events.errors.slugTaken"
            : "bo.events.errors.saveFailed"
      ),
    }
  }
  const newId = (data as { id: string }).id
  touch(newId)
  return { ok: true, id: newId, notice: t("bo.events.notice.created") }
}

/** EVT-03 · publicar, pausar, voltar a rascunho. */
export async function setEventStatus(id: string, status: EventStatus): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  if (!["draft", "published", "paused"].includes(status)) return { ok: false, error: t("bo.events.errors.invalid") }

  const event = await ownEvent(admin, who.partnerId, id)
  if (!event) return { ok: false, error: t("bo.events.errors.notFound") }

  if (status !== "draft") {
    const { count } = await admin
      .from("event_ticket_types")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id)
      .eq("active", true)
    const missing = missingToPublish(event, count ?? 0)
    if (missing.length) {
      return {
        ok: false,
        error: t("bo.events.errors.cannotPublish", {
          missing: missing.map((key) => t(`bo.events.missing.${key}`)).join(", "),
        }),
      }
    }
  } else {
    /* Um evento com pedidos não volta a esconder-se: pausa-se. */
    const { count } = await admin
      .from("event_tickets")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id)
      .in("status", ["held", "paid", "issued", "collected"])
    if ((count ?? 0) > 0) return { ok: false, error: t("bo.events.errors.draftWithTickets") }
  }

  const { error } = await admin.from("events").update({ status }).eq("id", event.id)
  if (error) {
    console.error("[events] estado falhou:", error.message)
    return { ok: false, error: t("bo.events.errors.saveFailed") }
  }
  touch(event.id)
  touchPublic(event.slug)
  return { ok: true, id: event.id, notice: t(`bo.events.notice.status.${status}`) }
}

// ── EVT-02 · tipos de entrada ────────────────────────────────────────────────

const typeSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(1, "bo.events.errors.typeName").max(80, "bo.events.errors.typeName"),
  description: text(240),
  /* Escrito como o agente o escreve ("60", "60,00"); guardado em cêntimos. */
  price: z.string().trim().min(1, "bo.events.errors.typePrice").max(20),
  capacity: z
    .union([z.number(), z.string()])
    .transform((v) => Number(v))
    .refine((v) => Number.isInteger(v) && v >= 0 && v <= 1_000_000, "bo.events.errors.typeCapacity"),
  active: z.boolean().optional().default(true),
})

export type TicketTypeInput = z.input<typeof typeSchema>

/** As que ocupam lugar num tipo: retidas dentro do prazo, pagas, emitidas, levantadas. */
async function takenOf(admin: Admin, eventId: string, typeId: string): Promise<number> {
  const { data } = await admin.rpc("event_ticket_counts", { p_event: eventId })
  const row = ((data ?? []) as Record<string, any>[]).find((r) => r.ticket_type_id === typeId)
  return Number(row?.taken ?? 0)
}

export async function saveTicketType(eventId: string, input: TicketTypeInput): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  const event = await ownEvent(admin, who.partnerId, eventId)
  if (!event) return { ok: false, error: t("bo.events.errors.notFound") }

  const parsed = typeSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: t(parsed.error.issues[0]?.message ?? "bo.events.errors.invalid") }
  const v = parsed.data
  const price = parseMoney(v.price)
  if (!Number.isFinite(price) || price < 0) return { ok: false, error: t("bo.events.errors.typePrice") }

  if (v.id) {
    const { data: current } = await admin
      .from("event_ticket_types")
      .select("id, event_id, active")
      .eq("id", v.id)
      .maybeSingle()
    if (!current || (current as { event_id: string }).event_id !== event.id) {
      return { ok: false, error: t("bo.events.errors.notFound") }
    }
    /* EVT-02 · "a capacidade não pode descer abaixo do número de entradas já
       retidas ou emitidas desse tipo. O ecrã diz quantas há." */
    const taken = await takenOf(admin, event.id, v.id)
    if (v.capacity < taken) return { ok: false, error: t("bo.events.errors.capacityBelow", { count: taken }) }

    /* Um evento à venda não fica sem nenhum tipo activo. */
    if (!v.active && event.status !== "draft") {
      const { count } = await admin
        .from("event_ticket_types")
        .select("id", { count: "exact", head: true })
        .eq("event_id", event.id)
        .eq("active", true)
        .neq("id", v.id)
      if ((count ?? 0) === 0) return { ok: false, error: t("bo.events.errors.lastType") }
    }
    const { error } = await admin
      .from("event_ticket_types")
      .update({ name: v.name, description: v.description, price, capacity: v.capacity, active: v.active })
      .eq("id", v.id)
    if (error) {
      console.error("[events] tipo por guardar:", error.message)
      return { ok: false, error: t("bo.events.errors.saveFailed") }
    }
  } else {
    const { data: last } = await admin
      .from("event_ticket_types")
      .select("position")
      .eq("event_id", event.id)
      .order("position", { ascending: false })
      .limit(1)
    const position = Number((last?.[0] as { position?: number } | undefined)?.position ?? 0) + 1
    const { error } = await admin.from("event_ticket_types").insert({
      event_id: event.id,
      name: v.name,
      description: v.description,
      price,
      capacity: v.capacity,
      active: v.active,
      position,
    })
    if (error) {
      console.error("[events] tipo por criar:", error.message)
      return { ok: false, error: t("bo.events.errors.saveFailed") }
    }
  }
  touch(event.id)
  touchPublic(event.slug)
  return { ok: true, id: event.id, notice: t("bo.events.notice.typeSaved") }
}

/** Apagar só um tipo que nunca teve entradas; os outros desligam-se. */
export async function deleteTicketType(eventId: string, typeId: string): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  const event = await ownEvent(admin, who.partnerId, eventId)
  if (!event || !UUID.test(typeId)) return { ok: false, error: t("bo.events.errors.notFound") }

  const { count } = await admin
    .from("event_tickets")
    .select("id", { count: "exact", head: true })
    .eq("ticket_type_id", typeId)
  if ((count ?? 0) > 0) return { ok: false, error: t("bo.events.errors.typeHasTickets") }

  if (event.status !== "draft") {
    const { count: others } = await admin
      .from("event_ticket_types")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id)
      .eq("active", true)
      .neq("id", typeId)
    if ((others ?? 0) === 0) return { ok: false, error: t("bo.events.errors.lastType") }
  }

  const { error } = await admin.from("event_ticket_types").delete().eq("id", typeId).eq("event_id", event.id)
  if (error) {
    console.error("[events] tipo por apagar:", error.message)
    return { ok: false, error: t("bo.events.errors.saveFailed") }
  }
  touch(event.id)
  touchPublic(event.slug)
  return { ok: true, id: event.id, notice: t("bo.events.notice.typeDeleted") }
}

// ── EVT-04 · levantamento ────────────────────────────────────────────────────

export async function saveEventPickup(eventId: string, input: unknown): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  const event = await ownEvent(admin, who.partnerId, eventId)
  if (!event) return { ok: false, error: t("bo.events.errors.notFound") }

  const pickup = normalisePickup(input)
  if (pickup.mapUrl && !/^https?:\/\//i.test(pickup.mapUrl)) return { ok: false, error: t("bo.events.errors.mapUrl") }
  if (pickup.hours.some((slot) => slot.to && !/^\d{2}:\d{2}$/.test(slot.to))) {
    return { ok: false, error: t("bo.events.errors.time") }
  }

  const { error } = await admin.from("events").update({ pickup }).eq("id", event.id)
  if (error) {
    console.error("[events] levantamento por guardar:", error.message)
    return { ok: false, error: t("bo.events.errors.saveFailed") }
  }
  touch(event.id)
  return { ok: true, id: event.id, notice: t("bo.events.notice.pickupSaved") }
}

// ── EVT-01 · a imagem de capa ────────────────────────────────────────────────

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"]
const BUCKET = "brand"

function storagePath(publicUrl: string | null): string | null {
  if (!publicUrl) return null
  const marker = `/object/public/${BUCKET}/`
  const at = publicUrl.indexOf(marker)
  return at >= 0 ? decodeURIComponent(publicUrl.slice(at + marker.length)) : null
}

/**
 * A capa: 1200 × 630 (a proporção que o WhatsApp e as redes mostram ao
 * partilhar, EVT-05) e 800 × 420 para telemóveis. JPEG e não WebP: a
 * pré-visualização do link em várias aplicações ainda não abre WebP.
 *
 * Desde a 0050 guarda-se também a capa larga (até 1920 px, sem corte fixo),
 * que é a que a página pública mostra em ecrã inteiro.
 */
export async function saveEventCover(formData: FormData): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  const event = await ownEvent(admin, who.partnerId, String(formData.get("eventId") ?? ""))
  if (!event) return { ok: false, error: t("bo.events.errors.notFound") }

  const bucket = admin.storage.from(BUCKET)
  const stale = [storagePath(event.cover_large), storagePath(event.cover_small), storagePath(event.cover_wide)].filter(Boolean) as string[]

  if (formData.get("remove") === "1") {
    const { error } = await admin.from("events").update({ cover_large: null, cover_small: null, cover_wide: null }).eq("id", event.id)
    if (error) return { ok: false, error: t("bo.events.errors.saveFailed") }
    if (stale.length) await bucket.remove(stale)
    touch(event.id)
    touchPublic(event.slug)
    return { ok: true, id: event.id, notice: t("bo.events.notice.coverRemoved") }
  }

  const file = formData.get("image")
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: t("bo.events.errors.imageMissing") }
  if (!ACCEPTED.includes(file.type)) return { ok: false, error: t("bo.events.errors.imageType") }
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: t("bo.events.errors.imageSize") }

  let large: Buffer
  let small: Buffer
  let wide: Buffer
  try {
    const base = sharp(Buffer.from(await file.arrayBuffer()), { failOn: "none" }).rotate()
    large = await base.clone().resize(1200, 630, { fit: "cover", position: "centre" }).jpeg({ quality: 82, mozjpeg: true }).toBuffer()
    small = await base.clone().resize(800, 420, { fit: "cover", position: "centre" }).jpeg({ quality: 76, mozjpeg: true }).toBuffer()
    wide = await base.clone().resize(1920, 1280, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer()
  } catch (err) {
    console.error("[events] imagem ilegível:", (err as Error).message)
    return { ok: false, error: t("bo.events.errors.imageUnreadable") }
  }

  const stem = coverFileStem(event.id)
  const paths = { large: `${stem}-1200.jpg`, small: `${stem}-800.jpg`, wide: `${stem}-1920.jpg` }
  const all = [paths.large, paths.small, paths.wide]
  for (const [path, body] of [
    [paths.large, large],
    [paths.small, small],
    [paths.wide, wide],
  ] as const) {
    const { error } = await bucket.upload(path, body, {
      contentType: "image/jpeg",
      cacheControl: "31536000",
      upsert: false,
    })
    if (error) {
      console.error("[events] upload falhou:", error.message)
      await bucket.remove(all)
      return { ok: false, error: t("bo.events.errors.uploadFailed") }
    }
  }

  const { error } = await admin
    .from("events")
    .update({
      cover_large: bucket.getPublicUrl(paths.large).data.publicUrl,
      cover_small: bucket.getPublicUrl(paths.small).data.publicUrl,
      cover_wide: bucket.getPublicUrl(paths.wide).data.publicUrl,
    })
    .eq("id", event.id)
  if (error) {
    await bucket.remove(all)
    return { ok: false, error: t("bo.events.errors.saveFailed") }
  }
  if (stale.length) await bucket.remove(stale)
  touch(event.id)
  touchPublic(event.slug)
  return { ok: true, id: event.id, notice: t("bo.events.notice.coverSaved") }
}

// ── EVT-12 · entregar a pulseira ─────────────────────────────────────────────

export type CollectResult =
  | { ok: true; notice: string; collectedAt: string; collectedBy: string }
  | { ok: false; error: string; already?: { at: string; by: string | null } }

/**
 * "Botão «Entregar pulseira» que muda para Levantada, com hora e nome de quem
 * entregou. Se a entrada já estiver Levantada, mostra em vermelho quando e
 * por quem."
 *
 * A mudança só acontece a partir de Emitida, e a condição vai na própria
 * escrita: dois balcões a entregar a mesma pulseira ao mesmo tempo dão uma
 * entrega e um aviso, nunca duas entregas.
 */
export async function collectTicket(eventId: string, ticket: string): Promise<CollectResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("staff")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  const event = await ownEvent(admin, who.partnerId, eventId)
  if (!event) return { ok: false, error: t("bo.events.errors.notFound") }

  const code = UUID.test(ticket) ? null : normaliseTicketCode(ticket)
  if (!UUID.test(ticket) && !code) return { ok: false, error: t("bo.events.errors.ticketNotFound") }

  const at = new Date().toISOString()
  let update = admin
    .from("event_tickets")
    .update({ status: "collected", collected_at: at, collected_by_email: who.identity.email })
    .eq("event_id", event.id)
    .eq("status", "issued")
  update = code ? update.eq("code", code) : update.eq("id", ticket)
  const { data: done, error } = await update.select("id")
  if (error) {
    console.error("[events] entrega falhou:", error.message)
    return { ok: false, error: t("bo.events.errors.saveFailed") }
  }
  if (done && done.length > 0) {
    touch(event.id)
    return { ok: true, notice: t("bo.events.notice.collected"), collectedAt: at, collectedBy: who.identity.email }
  }

  /* Não mudou: ou já foi levantada, ou ainda não está emitida, ou não existe. */
  let read = admin.from("event_tickets").select("status, collected_at, collected_by_email").eq("event_id", event.id)
  read = code ? read.eq("code", code) : read.eq("id", ticket)
  const { data: current } = await read.maybeSingle()
  const row = current as { status: string; collected_at: string | null; collected_by_email: string | null } | null
  if (!row) return { ok: false, error: t("bo.events.errors.ticketNotFound") }
  if (row.status === "collected") {
    return {
      ok: false,
      error: t("bo.events.errors.alreadyCollected"),
      already: { at: row.collected_at ?? at, by: row.collected_by_email },
    }
  }
  return { ok: false, error: t(`bo.events.errors.notCollectable.${row.status}`) }
}

// ── o cartaz e a galeria (0050) ──────────────────────────────────────────────

type ImageCheck = { ok: true; file: File } | { ok: false; error: string }

function checkImage(value: FormDataEntryValue | null): ImageCheck {
  if (!(value instanceof File) || value.size === 0) return { ok: false, error: "bo.events.errors.imageMissing" }
  if (!ACCEPTED.includes(value.type)) return { ok: false, error: "bo.events.errors.imageType" }
  if (value.size > MAX_UPLOAD_BYTES) return { ok: false, error: "bo.events.errors.imageSize" }
  return { ok: true, file: value }
}

async function putJpeg(admin: Admin, path: string, body: Buffer): Promise<boolean> {
  const { error } = await admin.storage.from(BUCKET).upload(path, body, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
    upsert: false,
  })
  if (error) console.error("[events] upload falhou:", error.message)
  return !error
}

/**
 * O cartaz: independente da capa, guardado inteiro (sem corte), com o lado
 * maior até 1600 px. Abre-se à parte na página pública.
 */
export async function saveEventPoster(formData: FormData): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  const event = await ownEvent(admin, who.partnerId, String(formData.get("eventId") ?? ""))
  if (!event) return { ok: false, error: t("bo.events.errors.notFound") }

  const bucket = admin.storage.from(BUCKET)
  const stale = storagePath(event.poster_url)

  if (formData.get("remove") === "1") {
    const { error } = await admin.from("events").update({ poster_url: null }).eq("id", event.id)
    if (error) return { ok: false, error: t("bo.events.errors.saveFailed") }
    if (stale) await bucket.remove([stale])
    touch(event.id)
    touchPublic(event.slug)
    return { ok: true, id: event.id, notice: t("bo.events.notice.posterRemoved") }
  }

  const checked = checkImage(formData.get("image"))
  if (!checked.ok) return { ok: false, error: t(checked.error) }

  let body: Buffer
  try {
    body = await sharp(Buffer.from(await checked.file.arrayBuffer()), { failOn: "none" })
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer()
  } catch (err) {
    console.error("[events] imagem ilegível:", (err as Error).message)
    return { ok: false, error: t("bo.events.errors.imageUnreadable") }
  }

  const path = `${mediaFileStem(event.id, "poster")}.jpg`
  if (!(await putJpeg(admin, path, body))) return { ok: false, error: t("bo.events.errors.uploadFailed") }
  const { error } = await admin.from("events").update({ poster_url: bucket.getPublicUrl(path).data.publicUrl }).eq("id", event.id)
  if (error) {
    await bucket.remove([path])
    return { ok: false, error: t("bo.events.errors.saveFailed") }
  }
  if (stale) await bucket.remove([stale])
  touch(event.id)
  touchPublic(event.slug)
  return { ok: true, id: event.id, notice: t("bo.events.notice.posterSaved") }
}

/**
 * Uma fotografia para a galeria (uma por chamada, para caber no limite do
 * pedido): a imagem inteira até 1600 px e uma miniatura 4:3. Entra no fim.
 */
export async function addEventPhoto(formData: FormData): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  const event = await ownEvent(admin, who.partnerId, String(formData.get("eventId") ?? ""))
  if (!event) return { ok: false, error: t("bo.events.errors.notFound") }

  const checked = checkImage(formData.get("image"))
  if (!checked.ok) return { ok: false, error: t(checked.error) }

  const { data: existing, error: readError } = await admin
    .from("event_photos")
    .select("position")
    .eq("event_id", event.id)
    .order("position", { ascending: false })
  if (readError) {
    return { ok: false, error: t(eventsNotMigrated(readError) ? "bo.events.errors.migration" : "bo.events.errors.saveFailed") }
  }
  const rows = (existing ?? []) as { position: number }[]
  if (rows.length >= EVENT_PHOTOS_MAX) return { ok: false, error: t("bo.events.errors.galleryFull", { max: EVENT_PHOTOS_MAX }) }

  let full: Buffer
  let thumb: Buffer
  try {
    const base = sharp(Buffer.from(await checked.file.arrayBuffer()), { failOn: "none" }).rotate()
    full = await base.clone().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toBuffer()
    thumb = await base.clone().resize(640, 480, { fit: "cover", position: "centre" }).jpeg({ quality: 76, mozjpeg: true }).toBuffer()
  } catch (err) {
    console.error("[events] imagem ilegível:", (err as Error).message)
    return { ok: false, error: t("bo.events.errors.imageUnreadable") }
  }

  const bucket = admin.storage.from(BUCKET)
  const stem = mediaFileStem(event.id, "photo")
  const paths = { full: `${stem}-1600.jpg`, thumb: `${stem}-640.jpg` }
  if (!(await putJpeg(admin, paths.full, full)) || !(await putJpeg(admin, paths.thumb, thumb))) {
    await bucket.remove([paths.full, paths.thumb])
    return { ok: false, error: t("bo.events.errors.uploadFailed") }
  }

  /* O título nasce do nome do ficheiro, como na proposta; muda-se depois. */
  const title = checked.file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, EVENT_PHOTO_TITLE_MAX) || null
  const { error } = await admin.from("event_photos").insert({
    event_id: event.id,
    url: bucket.getPublicUrl(paths.full).data.publicUrl,
    thumb_url: bucket.getPublicUrl(paths.thumb).data.publicUrl,
    title,
    position: (rows[0]?.position ?? -1) + 1,
  })
  if (error) {
    console.error("[events] fotografia por guardar:", error.message)
    await bucket.remove([paths.full, paths.thumb])
    return { ok: false, error: t("bo.events.errors.saveFailed") }
  }
  touch(event.id)
  touchPublic(event.slug)
  return { ok: true, id: event.id, notice: t("bo.events.notice.photoAdded") }
}

const photoSchema = z.object({
  title: text(EVENT_PHOTO_TITLE_MAX),
  caption: text(EVENT_PHOTO_CAPTION_MAX),
})

/** As fotografias de um evento da empresa da sessão, pela ordem. */
async function ownPhotos(admin: Admin, eventId: string) {
  const { data } = await admin
    .from("event_photos")
    .select("id, url, thumb_url, position")
    .eq("event_id", eventId)
    .order("position")
    .order("created_at")
  return (data ?? []) as { id: string; url: string; thumb_url: string; position: number }[]
}

/** O título e a legenda de uma fotografia. */
export async function saveEventPhoto(eventId: string, photoId: string, input: { title?: string; caption?: string }): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  const event = await ownEvent(admin, who.partnerId, eventId)
  if (!event || !UUID.test(photoId)) return { ok: false, error: t("bo.events.errors.notFound") }
  const parsed = photoSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: t("bo.events.errors.invalid") }

  const { data, error } = await admin
    .from("event_photos")
    .update({ title: parsed.data.title, caption: parsed.data.caption })
    .eq("id", photoId)
    .eq("event_id", event.id)
    .select("id")
  if (error) return { ok: false, error: t("bo.events.errors.saveFailed") }
  if (!data?.length) return { ok: false, error: t("bo.events.errors.notFound") }
  touch(event.id)
  touchPublic(event.slug)
  return { ok: true, id: event.id, notice: t("bo.events.notice.photoSaved") }
}

/** Trocar uma fotografia com a vizinha: `-1` sobe, `1` desce. */
export async function moveEventPhoto(eventId: string, photoId: string, direction: -1 | 1): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  const event = await ownEvent(admin, who.partnerId, eventId)
  if (!event) return { ok: false, error: t("bo.events.errors.notFound") }

  const photos = await ownPhotos(admin, event.id)
  const from = photos.findIndex((photo) => photo.id === photoId)
  const to = from + (direction === -1 ? -1 : 1)
  if (from < 0) return { ok: false, error: t("bo.events.errors.notFound") }
  if (to < 0 || to >= photos.length) return { ok: true, id: event.id }
  const order = [...photos]
  ;[order[from], order[to]] = [order[to], order[from]]
  /* Reescreve a ordem toda: as posições ficam 0, 1, 2… mesmo depois de apagar. */
  for (let position = 0; position < order.length; position += 1) {
    const photo = order[position]
    if (photo.position === position) continue
    const { error } = await admin.from("event_photos").update({ position }).eq("id", photo.id)
    if (error) return { ok: false, error: t("bo.events.errors.saveFailed") }
  }
  touch(event.id)
  touchPublic(event.slug)
  return { ok: true, id: event.id }
}

export async function deleteEventPhoto(eventId: string, photoId: string): Promise<EventResult> {
  const { t } = await getBoI18n()
  const who = await eventsIdentity("admin")
  if (!who) return { ok: false, error: t("bo.events.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.events.errors.unavailable") }
  const event = await ownEvent(admin, who.partnerId, eventId)
  if (!event) return { ok: false, error: t("bo.events.errors.notFound") }

  const photo = (await ownPhotos(admin, event.id)).find((row) => row.id === photoId)
  if (!photo) return { ok: false, error: t("bo.events.errors.notFound") }
  const { error } = await admin.from("event_photos").delete().eq("id", photo.id)
  if (error) return { ok: false, error: t("bo.events.errors.saveFailed") }
  const files = [storagePath(photo.url), storagePath(photo.thumb_url)].filter(Boolean) as string[]
  if (files.length) await admin.storage.from(BUCKET).remove(files)
  touch(event.id)
  touchPublic(event.slug)
  return { ok: true, id: event.id, notice: t("bo.events.notice.photoRemoved") }
}
