"use server"

/**
 * WeeFly Pro · CAR1-00, CAR1-01, CAR1-07 · parceiros locais e produtos.
 *
 * "Um parceiro local é criado pelo Dominik ou pelo agente do país; só o
 * Dominik aprova." O agente de país cria o pedido e vê o estado; o Admin
 * WeeFly aprova (escolhendo os produtos), recusa com motivo ou pede mais
 * dados. Ao aprovar, a empresa é criada pelo mesmo caminho de todas as outras
 * (`createPartner`), com o responsável como primeiro administrador: o convite
 * é o de sempre.
 *
 * Cada decisão e cada mudança de produtos fica em `local_partner_log`, com
 * data e autor.
 */

import { revalidatePath } from "next/cache"

import { createClient } from "@/utils/supabase/server"
import { createAdminClient } from "@/utils/supabase/admin"
import { getBoI18n } from "@/i18n/bo-server"
import { getProAccount } from "@/lib/pro-account"
import { createPartner } from "@/actions/partners"
import { localPartnerRegistrar, weeflyAdmin } from "@/lib/cars/access"
import { LOCAL_PARTNER_DOCS_BUCKET, loadLocalPartnerRequest, type RequestScope } from "@/lib/cars/local-partners"
import {
  LOCAL_PARTNER_DOC_KINDS,
  LOCAL_PARTNER_DOC_MAX_BYTES,
  LOCAL_PARTNER_DOC_MIME,
  PARTNER_PRODUCTS,
  REQUESTABLE_PRODUCTS,
  UUID,
  type LocalPartnerDocKind,
} from "@/lib/cars/shared"
import { sendLocalPartnerDecision } from "@/lib/emails/local-partners"
import { siteUrl } from "@/lib/site-url"
import { subdomainProblem } from "@/lib/subdomain"

export type LocalPartnerResult =
  | { ok: true; notice?: string; id?: string; url?: string }
  | { ok: false; error: string; fields?: string[] }

type Admin = NonNullable<ReturnType<typeof createAdminClient>>
const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max)
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const E164 = /^\+[1-9]\d{6,14}$/
const EXT: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" }

function looksLike(mime: string, body: Buffer): boolean {
  if (mime === "application/pdf") return body.subarray(0, 5).toString("latin1") === "%PDF-"
  if (mime === "image/png") return body.subarray(0, 4).toString("hex") === "89504e47"
  if (mime === "image/jpeg") return body.subarray(0, 3).toString("hex") === "ffd8ff"
  return false
}

function touch() {
  revalidatePath("/agente/parceiros-locais", "layout")
  revalidatePath("/gestao/parceiros-locais", "layout")
  revalidatePath("/gestao/parceiros")
}

/** Quem está a pedir: o Admin WeeFly, ou o agente de país (e a empresa dele). */
async function actor(): Promise<{ email: string; master: boolean; partnerId: string | null; partnerCountry: string | null; scope: RequestScope } | null> {
  const master = await weeflyAdmin()
  if (master) return { email: master.email, master: true, partnerId: null, partnerCountry: null, scope: { kind: "all" } }
  const account = await getProAccount()
  if (!account?.partner || !(await localPartnerRegistrar(account))) return null
  const admin = createAdminClient()
  const { data } = admin ? await admin.from("partners").select("country").eq("id", account.partner.id).maybeSingle() : { data: null }
  return {
    email: account.email,
    master: false,
    partnerId: account.partner.id,
    partnerCountry: ((data as { country: string | null } | null)?.country ?? null)?.toUpperCase() ?? null,
    scope: { kind: "partner", partnerId: account.partner.id },
  }
}

function log(admin: Admin, row: { requestId?: string | null; partnerId?: string | null; action: string; note?: string | null; detail?: unknown; actorEmail: string }) {
  return admin.from("local_partner_log").insert({
    request_id: row.requestId ?? null,
    partner_id: row.partnerId ?? null,
    action: row.action,
    note: row.note ?? null,
    detail: row.detail ?? null,
    actor_email: row.actorEmail,
  })
}

interface RequestFields {
  country: string
  commercial_name: string
  legal_name: string
  nif: string
  city: string
  address: string
  contact_name: string
  contact_email: string
  contact_phone: string
  products: string[]
  notes: string | null
}

function readFields(formData: FormData, forcedCountry: string | null): { ok: true; row: RequestFields } | { ok: false; fields: string[] } {
  const fields: string[] = []
  const need = (key: string, min: number, max: number) => {
    const v = clean(formData.get(key), max)
    if (v.length < min) fields.push(key)
    return v
  }
  const commercialName = need("commercialName", 2, 120)
  const legalName = need("legalName", 2, 200)
  const nif = need("nif", 3, 40)
  const city = need("city", 2, 80)
  const address = need("address", 3, 300)
  const contactName = need("contactName", 2, 120)
  const contactEmail = clean(formData.get("contactEmail"), 120).toLowerCase()
  if (!EMAIL.test(contactEmail)) fields.push("contactEmail")
  const contactPhone = clean(formData.get("contactPhone"), 20)
  if (!E164.test(contactPhone)) fields.push("contactPhone")
  const country = (forcedCountry ?? clean(formData.get("country"), 2)).toUpperCase()
  if (!/^[A-Z]{2}$/.test(country)) fields.push("country")
  const products = formData.getAll("products").map(String).filter((p) => (REQUESTABLE_PRODUCTS as readonly string[]).includes(p))
  if (products.length === 0) fields.push("products")
  if (fields.length) return { ok: false, fields }
  return {
    ok: true,
    row: {
      country,
      commercial_name: commercialName,
      legal_name: legalName,
      nif,
      city,
      address,
      contact_name: contactName,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      products: Array.from(new Set(products)),
      notes: clean(formData.get("notes"), 1000) || null,
    },
  }
}

/** Os documentos são opcionais: registo comercial, licença e seguro. Devolve o primeiro erro, se houver. */
async function storeDocuments(admin: Admin, requestId: string, formData: FormData, email: string): Promise<"type" | "size" | "upload" | null> {
  for (const kind of LOCAL_PARTNER_DOC_KINDS) {
    const file = formData.get(`doc_${kind}`)
    if (!(file instanceof File) || file.size === 0) continue
    if (file.size > LOCAL_PARTNER_DOC_MAX_BYTES) return "size"
    const body = Buffer.from(await file.arrayBuffer())
    if (!LOCAL_PARTNER_DOC_MIME.includes(file.type) || !looksLike(file.type, body)) return "type"
    const path = `${requestId}/${kind}-${Date.now()}.${EXT[file.type]}`
    const { error: upError } = await admin.storage.from(LOCAL_PARTNER_DOCS_BUCKET).upload(path, body, { contentType: file.type, upsert: false })
    if (upError) {
      console.error("[parceiros locais] documento falhou:", upError.message)
      return "upload"
    }
    const { error } = await admin.from("local_partner_documents").insert({
      request_id: requestId,
      kind: kind satisfies LocalPartnerDocKind,
      path,
      file_name: file.name.slice(0, 160),
      mime: file.type,
      size_bytes: file.size,
      uploaded_by_email: email,
    })
    if (error) {
      await admin.storage.from(LOCAL_PARTNER_DOCS_BUCKET).remove([path])
      return "upload"
    }
  }
  return null
}

/** CAR1-00 · criar o pedido. Fica Pendente. */
export async function createLocalPartnerRequest(formData: FormData): Promise<LocalPartnerResult> {
  const { t } = await getBoI18n()
  const me = await actor()
  const admin = createAdminClient()
  if (!me || !admin) return { ok: false, error: t("bo.localPartners.errors.notAllowed") }

  /* O agente de país pede para o país dele; o Admin WeeFly escolhe. */
  const parsed = readFields(formData, me.master ? null : me.partnerCountry)
  if (!parsed.ok) return { ok: false, error: t("bo.localPartners.errors.fields"), fields: parsed.fields }

  const { data, error } = await admin
    .from("local_partner_requests")
    .insert({ ...parsed.row, status: "pending", registered_by_partner: me.partnerId, registered_by_email: me.email })
    .select("id")
    .single()
  if (error || !data) {
    console.error("[parceiros locais] pedido falhou:", error?.message)
    return { ok: false, error: t("bo.localPartners.errors.saveFailed") }
  }
  const id = (data as { id: string }).id
  const docProblem = await storeDocuments(admin, id, formData, me.email)
  await log(admin, { requestId: id, action: "created", actorEmail: me.email, detail: { products: parsed.row.products, country: parsed.row.country } })
  touch()
  return {
    ok: true,
    id,
    notice: docProblem ? t(`bo.localPartners.errors.doc.${docProblem}`) : t("bo.localPartners.created"),
  }
}

/** Depois de "Pedir mais dados": quem fez o pedido completa-o e volta a enviar. Fica outra vez Pendente. */
export async function resubmitLocalPartnerRequest(formData: FormData): Promise<LocalPartnerResult> {
  const { t } = await getBoI18n()
  const me = await actor()
  const admin = createAdminClient()
  if (!me || !admin) return { ok: false, error: t("bo.localPartners.errors.notAllowed") }
  const request = await loadLocalPartnerRequest(String(formData.get("id") ?? ""), me.scope)
  if (!request) return { ok: false, error: t("bo.localPartners.errors.notFound") }
  if (request.status !== "more_data") return { ok: false, error: t("bo.localPartners.errors.notEditable") }

  const parsed = readFields(formData, me.master ? null : request.country)
  if (!parsed.ok) return { ok: false, error: t("bo.localPartners.errors.fields"), fields: parsed.fields }
  const { error } = await admin
    .from("local_partner_requests")
    .update({ ...parsed.row, status: "pending", decision_note: null, reminded_at: null })
    .eq("id", request.id)
    .eq("status", "more_data")
  if (error) return { ok: false, error: t("bo.localPartners.errors.saveFailed") }
  const docProblem = await storeDocuments(admin, request.id, formData, me.email)
  await log(admin, { requestId: request.id, action: "resubmitted", actorEmail: me.email })
  touch()
  return { ok: true, id: request.id, notice: docProblem ? t(`bo.localPartners.errors.doc.${docProblem}`) : t("bo.localPartners.resubmitted") }
}

/** Um link assinado (5 minutos) para um documento do pedido, a quem o pode ver. */
export async function localPartnerDocumentUrl(documentId: string): Promise<LocalPartnerResult> {
  const { t } = await getBoI18n()
  const me = await actor()
  const admin = createAdminClient()
  if (!me || !admin || !UUID.test(documentId)) return { ok: false, error: t("bo.localPartners.errors.notAllowed") }
  const { data } = await admin.from("local_partner_documents").select("request_id, path").eq("id", documentId).maybeSingle()
  const doc = data as { request_id: string; path: string } | null
  if (!doc || !(await loadLocalPartnerRequest(doc.request_id, me.scope))) return { ok: false, error: t("bo.localPartners.errors.notFound") }
  const { data: signed, error } = await admin.storage.from(LOCAL_PARTNER_DOCS_BUCKET).createSignedUrl(doc.path, 300)
  if (error || !signed) return { ok: false, error: t("bo.localPartners.errors.saveFailed") }
  return { ok: true, url: signed.signedUrl }
}

// ── as decisões do Admin WeeFly ──────────────────────────────────────────────

async function notifyRegistrant(request: { id: string; registeredByEmail: string; registeredByPartner: string | null; commercialName: string }, decision: "approved" | "rejected" | "more_data", note: string | null) {
  /* Um pedido criado pelo próprio Admin não precisa de aviso. */
  if (!request.registeredByPartner) return
  const base = siteUrl()
  const sent = await sendLocalPartnerDecision({
    to: request.registeredByEmail,
    companyName: request.commercialName,
    decision,
    note,
    url: base ? `${base}/agente/parceiros-locais/${request.id}` : null,
  })
  if (!sent.ok) console.error("[parceiros locais] aviso não enviado:", sent.reason)
}

/** CAR1-00 · recusar (com motivo) ou pedir mais dados (dizendo o que falta). */
export async function decideLocalPartnerRequest(input: { id: string; decision: "rejected" | "more_data"; note: string }): Promise<LocalPartnerResult> {
  const { t } = await getBoI18n()
  const me = await weeflyAdmin()
  const admin = createAdminClient()
  if (!me || !admin) return { ok: false, error: t("bo.localPartners.errors.onlyAdmin") }
  if (input.decision !== "rejected" && input.decision !== "more_data") return { ok: false, error: t("bo.localPartners.errors.saveFailed") }
  const note = clean(input.note, 1000)
  if (note.length < 3) return { ok: false, error: t("bo.localPartners.errors.noteMissing"), fields: ["note"] }
  const request = await loadLocalPartnerRequest(input.id, { kind: "all" })
  if (!request) return { ok: false, error: t("bo.localPartners.errors.notFound") }
  if (request.status !== "pending" && request.status !== "more_data") return { ok: false, error: t("bo.localPartners.errors.alreadyDecided") }

  const { error } = await admin
    .from("local_partner_requests")
    .update({ status: input.decision, decision_note: note, decided_by_email: me.email, decided_at: new Date().toISOString() })
    .eq("id", request.id)
    .in("status", ["pending", "more_data"])
  if (error) return { ok: false, error: t("bo.localPartners.errors.saveFailed") }
  await log(admin, { requestId: request.id, action: input.decision, note, actorEmail: me.email })
  await notifyRegistrant(request, input.decision, note)
  touch()
  return { ok: true, notice: t(`bo.localPartners.decided.${input.decision}`) }
}

/**
 * CAR1-00 · aprovar: o Admin escolhe os produtos e o endereço. A empresa fica
 * ativa, ligada ao país e a quem a criou, e o responsável recebe o convite.
 */
export async function approveLocalPartnerRequest(input: { id: string; products: string[]; slug: string }): Promise<LocalPartnerResult> {
  const { t } = await getBoI18n()
  const me = await weeflyAdmin()
  const admin = createAdminClient()
  if (!me || !admin) return { ok: false, error: t("bo.localPartners.errors.onlyAdmin") }
  const request = await loadLocalPartnerRequest(input.id, { kind: "all" })
  if (!request) return { ok: false, error: t("bo.localPartners.errors.notFound") }
  if (request.status !== "pending" && request.status !== "more_data") return { ok: false, error: t("bo.localPartners.errors.alreadyDecided") }

  const products = PARTNER_PRODUCTS.filter((p) => input.products.includes(p))
  if (products.length === 0) return { ok: false, error: t("bo.localPartners.errors.productsMissing"), fields: ["products"] }
  const slug = clean(input.slug, 30).toLowerCase()
  const problem = subdomainProblem(slug)
  if (problem) return { ok: false, error: t(`bo.localPartners.errors.slug.${problem}`), fields: ["slug"] }

  /* O email do responsável não pode já ser de outra conta: o convite falhava a meio. */
  const { data: taken } = await admin.from("bo_allowlist").select("email").ilike("email", request.contactEmail).maybeSingle()
  if (taken) return { ok: false, error: t("bo.localPartners.errors.contactHasAccount", { email: request.contactEmail }) }

  const created = await createPartner({
    slug,
    commercialName: request.commercialName,
    legalName: request.legalName,
    nif: request.nif,
    country: request.country,
    address: `${request.address}, ${request.city}`.slice(0, 300),
    contactName: request.contactName,
    contactEmail: request.contactEmail,
    contactPhone: request.contactPhone,
    supplyEnabled: false,
    /* "Mesmo backoffice de agente": o módulo Agente só abre a quem vende. Os
       canais de passagens ficam todos desligados. */
    sellEnabled: true,
    sellMode: "reseller",
    channels: [],
    customerFront: "weefly",
    agentMenus: [...products],
    poweredByWeefly: true,
    whatsappNumber: request.contactPhone,
    firstAdminEmail: request.contactEmail,
    firstAdminName: request.contactName,
  })

  const { data: partner } = await admin.from("partners").select("id").eq("slug", slug).maybeSingle()
  const partnerId = (partner as { id: string } | null)?.id ?? null
  /* A empresa não chegou a ser criada (endereço ocupado, por exemplo). */
  if (!partnerId) return { ok: false, error: created.ok ? t("bo.localPartners.errors.saveFailed") : created.error, fields: ["slug"] }

  const { error } = await admin
    .from("local_partner_requests")
    .update({
      status: "approved",
      partner_id: partnerId,
      approved_products: products,
      decision_note: null,
      decided_by_email: me.email,
      decided_at: new Date().toISOString(),
    })
    .eq("id", request.id)
  if (error) {
    console.error("[parceiros locais] aprovação por registar:", error.message)
    return { ok: false, error: t("bo.localPartners.errors.saveFailed") }
  }
  await log(admin, {
    requestId: request.id,
    partnerId,
    action: "approved",
    actorEmail: me.email,
    detail: { products, slug, invite: created.ok ? "sent" : created.error },
  })
  await notifyRegistrant(request, "approved", null)
  touch()
  /* A empresa existe; se o convite falhou, diz-se, e reenvia-se em Utilizadores. */
  return created.ok
    ? { ok: true, id: partnerId, notice: t("bo.localPartners.decided.approved", { email: request.contactEmail }) }
    : { ok: true, id: partnerId, notice: t("bo.localPartners.decided.approvedInviteFailed", { error: created.error }) }
}

// ── CAR1-01 · os produtos de uma empresa ─────────────────────────────────────

/** Liga e desliga produtos de uma empresa. Só o Admin WeeFly, e cada mudança fica registada. */
export async function setPartnerProducts(input: { partnerId: string; products: string[] }): Promise<LocalPartnerResult> {
  const { t } = await getBoI18n()
  const me = await weeflyAdmin()
  const admin = createAdminClient()
  if (!me || !admin || !UUID.test(input.partnerId)) return { ok: false, error: t("bo.localPartners.errors.onlyAdmin") }
  const products = PARTNER_PRODUCTS.filter((p) => input.products.includes(p))

  const { data } = await admin.from("partners").select("id, agent_menus, is_operator").eq("id", input.partnerId).maybeSingle()
  const partner = data as { id: string; agent_menus: string[] | null; is_operator: boolean } | null
  if (!partner) return { ok: false, error: t("bo.localPartners.errors.notFound") }
  /* A WeeFly Global não se mexe aqui: os menus dela continuam em Parceiros. */
  if (partner.is_operator) return { ok: false, error: t("bo.localPartners.errors.operator") }
  const before = PARTNER_PRODUCTS.filter((p) => (partner.agent_menus ?? []).includes(p))
  if (before.join() === products.join()) return { ok: true, notice: t("bo.localPartners.products.unchanged") }

  /* Pelo cliente da sessão: é o RLS de `partners` que confirma que é um Admin, e o trigger da 0026 regista. */
  const { data: updated, error } = await createClient()
    .from("partners")
    .update({ agent_menus: products, changed_by_email: me.email })
    .eq("id", partner.id)
    .select("id")
  if (error || !updated?.length) return { ok: false, error: t("bo.localPartners.errors.saveFailed") }
  await log(admin, { partnerId: partner.id, action: "products_changed", actorEmail: me.email, detail: { before, after: products } })
  touch()
  revalidatePath("/agente", "layout")
  return { ok: true, notice: t("bo.localPartners.products.saved") }
}

/** CAR1-07 · marcar uma empresa como de teste: fora do `/carros`, montra com `noindex` e faixa. */
export async function setPartnerTest(input: { partnerId: string; isTest: boolean }): Promise<LocalPartnerResult> {
  const { t } = await getBoI18n()
  const me = await weeflyAdmin()
  const admin = createAdminClient()
  if (!me || !admin || !UUID.test(input.partnerId)) return { ok: false, error: t("bo.localPartners.errors.onlyAdmin") }
  const { data, error } = await admin.from("partners").update({ is_test: Boolean(input.isTest) }).eq("id", input.partnerId).select("id")
  if (error || !data?.length) return { ok: false, error: t("bo.localPartners.errors.saveFailed") }
  await log(admin, { partnerId: input.partnerId, action: input.isTest ? "test_on" : "test_off", actorEmail: me.email })
  touch()
  revalidatePath("/carros", "layout")
  revalidatePath("/montra", "layout")
  return { ok: true, notice: t("bo.localPartners.test.saved") }
}
