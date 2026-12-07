"use server"

/**
 * WeeFly Pro Cars · A1/A2/A13 · registar e decidir empresas de carros.
 *
 * Registar: o Admin WeeFly, para qualquer país, e o parceiro de país a quem o
 * Admin ligou "Empresas de carros" (`partners.cars_registrar`).
 * Decidir (aprovar, recusar com motivo, pedir documentos), o plano, a
 * suspensão e a permissão dos parceiros: só o Admin WeeFly.
 *
 * Aprovar cria a empresa, o subdomínio e o administrador dela, com uma
 * password temporária de 72 horas que é devolvida uma única vez a quem
 * aprovou. Cada passo fica em `car_company_log`.
 */

import { randomUUID } from "crypto"
import { revalidatePath } from "next/cache"

import { createAdminClient } from "@/utils/supabase/admin"
import { boIdentity, type BoIdentity } from "@/lib/bo-access"
import { getBoI18n } from "@/i18n/bo-server"
import { subdomainProblem } from "@/lib/subdomain"
import { carAudit, carCompanyUrl } from "@/lib/cars/company"
import { ensureStaffUser, resetStaffPassword } from "@/lib/cars/provision"
import { CAR_DOCS_BUCKET, isCarsMaster, loadCarRequest, partnerMayRegisterCars } from "@/lib/cars/requests"
import { sendCarRequestDecision, sendCarStaffInvite } from "@/lib/emails/cars"
import {
  CAR_DOC_KINDS,
  CAR_DOC_MAX_BYTES,
  CAR_DOC_MIME,
  CAR_PLANS,
  isEmail,
  type CarDocKind,
  type CarPlan,
  type CarRequestInput,
} from "@/lib/cars/shared"

type Admin = NonNullable<ReturnType<typeof createAdminClient>>

export interface CarCredentials {
  email: string
  /** Nulo: a pessoa já tinha conta WeeFly e entra com a password dela. */
  password: string | null
  expiresAt: string | null
  url: string
}

export type CarAdminResult =
  | { ok: true; notice?: string; id?: string; credentials?: CarCredentials; url?: string }
  | { ok: false; error: string; fields?: string[] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PHONE = /^\+[1-9]\d{6,14}$/

function touch() {
  revalidatePath("/gestao/carros", "layout")
  revalidatePath("/agente/empresas-carros", "layout")
}

async function log(
  admin: Admin,
  entry: { requestId?: string | null; companyId?: string | null; action: string; note?: string | null; detail?: unknown; actor: string }
) {
  const { error } = await admin.from("car_company_log").insert({
    request_id: entry.requestId ?? null,
    company_id: entry.companyId ?? null,
    action: entry.action,
    note: entry.note ?? null,
    detail: entry.detail ?? null,
    actor_email: entry.actor,
  })
  if (error) console.error("[cars] registo falhou:", entry.action, error.message)
}

/** Quem pode registar, e em nome de que parceiro. */
async function registrar(): Promise<{ identity: BoIdentity; master: boolean; partnerId: string | null } | null> {
  const identity = await boIdentity()
  if (!identity) return null
  if (isCarsMaster(identity)) return { identity, master: true, partnerId: identity.tenant?.partnerId ?? null }
  if (await partnerMayRegisterCars(identity)) {
    return { identity, master: false, partnerId: identity.tenant!.partnerId }
  }
  return null
}

const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max)
const orNull = (v: string) => (v ? v : null)

function requestRow(input: CarRequestInput): { row: Record<string, unknown>; missing: string[] } {
  const v = {
    commercialName: clean(input.commercialName, 120),
    legalName: clean(input.legalName, 160),
    nif: clean(input.nif, 40),
    commercialRegistry: clean(input.commercialRegistry, 80),
    licenceNumber: clean(input.licenceNumber, 80),
    licenceValidUntil: clean(input.licenceValidUntil, 10),
    country: clean(input.country, 2).toUpperCase(),
    region: clean(input.region, 80),
    city: clean(input.city, 80),
    address: clean(input.address, 240),
    contactName: clean(input.contactName, 120),
    contactRole: clean(input.contactRole, 80),
    contactEmail: clean(input.contactEmail, 160).toLowerCase(),
    contactPhone: clean(input.contactPhone, 20).replace(/\s+/g, ""),
    publicEmail: clean(input.publicEmail, 160).toLowerCase(),
    publicPhone: clean(input.publicPhone, 20).replace(/\s+/g, ""),
    publicWhatsapp: clean(input.publicWhatsapp, 20).replace(/\s+/g, ""),
    carsCount: clean(input.carsCount, 6),
    shopsCount: clean(input.shopsCount, 6),
    desiredSlug: clean(input.desiredSlug, 30).toLowerCase(),
    notes: clean(input.notes, 1000),
  }
  const missing: string[] = []
  const need = (key: keyof typeof v, ok: boolean) => {
    if (!ok) missing.push(key)
  }
  need("commercialName", v.commercialName.length >= 2)
  need("legalName", v.legalName.length >= 2)
  need("nif", v.nif.length >= 3)
  need("country", /^[A-Z]{2}$/.test(v.country))
  need("city", v.city.length >= 2)
  need("address", v.address.length >= 3)
  need("contactName", v.contactName.length >= 2)
  need("contactEmail", isEmail(v.contactEmail))
  need("contactPhone", PHONE.test(v.contactPhone))
  need("publicEmail", !v.publicEmail || isEmail(v.publicEmail))
  need("publicPhone", !v.publicPhone || PHONE.test(v.publicPhone))
  need("publicWhatsapp", !v.publicWhatsapp || PHONE.test(v.publicWhatsapp))
  need("licenceValidUntil", !v.licenceValidUntil || /^\d{4}-\d{2}-\d{2}$/.test(v.licenceValidUntil))
  need("carsCount", !v.carsCount || /^\d{1,5}$/.test(v.carsCount))
  need("shopsCount", !v.shopsCount || /^\d{1,4}$/.test(v.shopsCount))
  need("desiredSlug", !v.desiredSlug || subdomainProblem(v.desiredSlug) === null)

  return {
    missing,
    row: {
      commercial_name: v.commercialName,
      legal_name: v.legalName,
      nif: v.nif,
      commercial_registry: orNull(v.commercialRegistry),
      licence_number: orNull(v.licenceNumber),
      licence_valid_until: orNull(v.licenceValidUntil),
      country: v.country,
      region: orNull(v.region),
      city: v.city,
      address: v.address,
      contact_name: v.contactName,
      contact_role: orNull(v.contactRole),
      contact_email: v.contactEmail,
      contact_phone: v.contactPhone,
      public_email: orNull(v.publicEmail),
      public_phone: orNull(v.publicPhone),
      public_whatsapp: orNull(v.publicWhatsapp),
      cars_count: v.carsCount ? Number(v.carsCount) : null,
      shops_count: v.shopsCount ? Number(v.shopsCount) : null,
      desired_slug: orNull(v.desiredSlug),
      notes: orNull(v.notes),
    },
  }
}

/** A1 · registar uma empresa. Fica pendente no Admin. */
export async function submitCarRequest(input: CarRequestInput): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const who = await registrar()
  const admin = createAdminClient()
  if (!who || !admin) return { ok: false, error: t("bo.cars.errors.notAllowed") }

  const { row, missing } = requestRow(input)
  if (missing.length) return { ok: false, error: t("bo.cars.errors.fields"), fields: missing }

  const { data, error } = await admin
    .from("car_company_requests")
    .insert({ ...row, registered_by_partner: who.partnerId, registered_by_email: who.identity.email })
    .select("id")
    .single()
  if (error || !data) {
    console.error("[cars] registar falhou:", error?.code, error?.message)
    return { ok: false, error: t("bo.cars.errors.saveFailed") }
  }
  const id = (data as { id: string }).id
  await log(admin, { requestId: id, action: "registered", actor: who.identity.email })
  touch()
  return { ok: true, id, notice: t("bo.cars.notice.registered") }
}

/** O registo ainda aberto (pendente ou à espera de documentos), de quem o pode mexer. */
async function openRequest(id: string) {
  const who = await registrar()
  if (!who || !UUID.test(id)) return null
  const request = await loadCarRequest(id, who.master ? null : who.partnerId)
  if (!request) return null
  return { who, request, open: request.status === "pending" || request.status === "more_docs" }
}

/** Corrigir os dados de um registo ainda não decidido. */
export async function updateCarRequest(id: string, input: CarRequestInput): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const found = await openRequest(id)
  const admin = createAdminClient()
  if (!found || !admin) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  if (!found.open) return { ok: false, error: t("bo.cars.errors.closed") }

  const { row, missing } = requestRow(input)
  if (missing.length) return { ok: false, error: t("bo.cars.errors.fields"), fields: missing }
  const { error } = await admin.from("car_company_requests").update(row).eq("id", id)
  if (error) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  await log(admin, { requestId: id, action: "updated", actor: found.who.identity.email })
  touch()
  return { ok: true, notice: t("bo.cars.notice.saved") }
}

function looksLike(mime: string, body: Buffer): boolean {
  if (mime === "application/pdf") return body.subarray(0, 5).toString("latin1") === "%PDF-"
  if (mime === "image/png") return body.subarray(0, 4).toString("hex") === "89504e47"
  if (mime === "image/jpeg") return body.subarray(0, 3).toString("hex") === "ffd8ff"
  return false
}

/** A1 · juntar um documento ao registo (PDF, PNG ou JPEG, até 8 MB). */
export async function uploadCarDocument(formData: FormData): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const id = String(formData.get("requestId") ?? "")
  const kind = String(formData.get("kind") ?? "") as CarDocKind
  const found = await openRequest(id)
  const admin = createAdminClient()
  if (!found || !admin) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  if (!found.open) return { ok: false, error: t("bo.cars.errors.closed") }
  if (!CAR_DOC_KINDS.includes(kind)) return { ok: false, error: t("bo.cars.errors.docKind") }

  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: t("bo.cars.errors.fileMissing") }
  if (file.size > CAR_DOC_MAX_BYTES) return { ok: false, error: t("bo.cars.errors.fileSize") }
  const body = Buffer.from(await file.arrayBuffer())
  if (!CAR_DOC_MIME.includes(file.type) || !looksLike(file.type, body)) {
    return { ok: false, error: t("bo.cars.errors.fileType") }
  }

  const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg"
  const path = `${id}/${kind}-${randomUUID()}.${ext}`
  const { error: upError } = await admin.storage.from(CAR_DOCS_BUCKET).upload(path, body, { contentType: file.type, upsert: false })
  if (upError) {
    console.error("[cars] upload falhou:", upError.message)
    return { ok: false, error: t("bo.cars.errors.uploadFailed") }
  }
  const { error } = await admin.from("car_company_documents").insert({
    request_id: id,
    kind,
    path,
    file_name: file.name.slice(0, 160) || `${kind}.${ext}`,
    mime: file.type,
    size_bytes: file.size,
    uploaded_by_email: found.who.identity.email,
  })
  if (error) {
    await admin.storage.from(CAR_DOCS_BUCKET).remove([path])
    return { ok: false, error: t("bo.cars.errors.saveFailed") }
  }
  await log(admin, { requestId: id, action: "document_added", note: kind, actor: found.who.identity.email })
  touch()
  return { ok: true, notice: t("bo.cars.notice.documentAdded") }
}

async function documentOf(admin: Admin, docId: string) {
  if (!UUID.test(docId)) return null
  const { data } = await admin.from("car_company_documents").select("id, request_id, kind, path").eq("id", docId).maybeSingle()
  return data as { id: string; request_id: string; kind: string; path: string } | null
}

export async function removeCarDocument(docId: string): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const admin = createAdminClient()
  const doc = admin ? await documentOf(admin, docId) : null
  const found = doc ? await openRequest(doc.request_id) : null
  if (!admin || !doc || !found) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  if (!found.open) return { ok: false, error: t("bo.cars.errors.closed") }
  await admin.from("car_company_documents").delete().eq("id", doc.id)
  await admin.storage.from(CAR_DOCS_BUCKET).remove([doc.path])
  await log(admin, { requestId: doc.request_id, action: "document_removed", note: doc.kind, actor: found.who.identity.email })
  touch()
  return { ok: true, notice: t("bo.cars.notice.documentRemoved") }
}

/** Um link de cinco minutos para ver um documento: só o Admin e quem registou. */
export async function carDocumentUrl(docId: string): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const admin = createAdminClient()
  const doc = admin ? await documentOf(admin, docId) : null
  const found = doc ? await openRequest(doc.request_id) : null
  if (!admin || !doc || !found) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  const { data, error } = await admin.storage.from(CAR_DOCS_BUCKET).createSignedUrl(doc.path, 300)
  if (error || !data?.signedUrl) return { ok: false, error: t("bo.cars.errors.unavailable") }
  return { ok: true, url: data.signedUrl }
}

/** Depois de juntar o que faltava: o registo volta a pendente. */
export async function resubmitCarRequest(id: string): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const found = await openRequest(id)
  const admin = createAdminClient()
  if (!found || !admin) return { ok: false, error: t("bo.cars.errors.notAllowed") }
  if (found.request.status !== "more_docs") return { ok: false, error: t("bo.cars.errors.closed") }
  const { data } = await admin
    .from("car_company_requests")
    .update({ status: "pending" })
    .eq("id", id)
    .eq("status", "more_docs")
    .select("id")
  if (!data?.length) return { ok: false, error: t("bo.cars.errors.closed") }
  await log(admin, { requestId: id, action: "resubmitted", actor: found.who.identity.email })
  touch()
  return { ok: true, notice: t("bo.cars.notice.resubmitted") }
}

async function master(): Promise<BoIdentity | null> {
  const identity = await boIdentity()
  return identity && isCarsMaster(identity) ? identity : null
}

/** A2 · recusar (motivo) ou pedir mais documentos (o que falta). */
export async function decideCarRequest(input: {
  id: string
  decision: "rejected" | "more_docs"
  note: string
}): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const identity = await master()
  const admin = createAdminClient()
  if (!identity || !admin) return { ok: false, error: t("bo.cars.errors.onlyMaster") }
  if (input.decision !== "rejected" && input.decision !== "more_docs") return { ok: false, error: t("bo.cars.errors.saveFailed") }
  const note = clean(input.note, 800)
  if (note.length < 3) return { ok: false, error: t("bo.cars.errors.noteMissing") }

  const request = await loadCarRequest(input.id, null)
  if (!request) return { ok: false, error: t("bo.cars.errors.notFound") }
  const from = input.decision === "rejected" ? ["pending", "more_docs"] : ["pending"]
  const { data } = await admin
    .from("car_company_requests")
    .update({ status: input.decision, decision_note: note, decided_by_email: identity.email, decided_at: new Date().toISOString() })
    .eq("id", request.id)
    .in("status", from)
    .select("id")
  if (!data?.length) return { ok: false, error: t("bo.cars.errors.closed") }

  await log(admin, { requestId: request.id, action: input.decision, note, actor: identity.email })
  const sent = await sendCarRequestDecision({
    to: request.registeredByEmail,
    companyName: request.commercialName,
    decision: input.decision,
    note,
  })
  touch()
  return {
    ok: true,
    notice:
      t(input.decision === "rejected" ? "bo.cars.notice.rejected" : "bo.cars.notice.moreDocs") +
      (sent.ok ? ` ${t("bo.cars.notice.notified")}` : ""),
  }
}

/**
 * A2 · aprovar: cria a empresa, o subdomínio e o administrador.
 *
 * A ordem: fecha-se o registo só no fim, com a empresa já criada, e sempre
 * com `status = pending` no filtro, para dois Admin a aprovar ao mesmo tempo
 * não criarem duas empresas (a segunda falha no subdomínio único).
 */
export async function approveCarRequest(input: { id: string; slug: string; plan: string }): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const identity = await master()
  const admin = createAdminClient()
  if (!identity || !admin) return { ok: false, error: t("bo.cars.errors.onlyMaster") }

  const slug = clean(input.slug, 30).toLowerCase()
  const problem = subdomainProblem(slug)
  if (problem) return { ok: false, error: t(problem === "reserved" ? "bo.cars.errors.slugReserved" : "bo.cars.errors.slugShape") }
  const plan = (CAR_PLANS as readonly string[]).includes(input.plan) ? (input.plan as CarPlan) : null

  const request = await loadCarRequest(input.id, null)
  if (!request) return { ok: false, error: t("bo.cars.errors.notFound") }
  if (request.status !== "pending") return { ok: false, error: t("bo.cars.errors.closed") }

  const { data: created, error: createError } = await admin
    .from("car_companies")
    .insert({
      slug,
      plan,
      parent_partner_id: request.registeredByPartner,
      commercial_name: request.commercialName,
      legal_name: request.legalName || null,
      nif: request.nif || null,
      commercial_registry: request.commercialRegistry || null,
      licence_number: request.licenceNumber || null,
      licence_valid_until: request.licenceValidUntil || null,
      country: request.country || null,
      region: request.region || null,
      city: request.city || null,
      address: request.address || null,
      contact_name: request.contactName || null,
      contact_role: request.contactRole || null,
      contact_email: request.contactEmail || null,
      contact_phone: request.contactPhone || null,
      public_email: request.publicEmail || null,
      public_phone: request.publicPhone || null,
      public_whatsapp: request.publicWhatsapp || null,
      created_by_email: identity.email,
    })
    .select("id")
    .single()
  if (createError || !created) {
    if (createError?.code === "23505") return { ok: false, error: t("bo.cars.errors.slugTaken") }
    console.error("[cars] criar empresa falhou:", createError?.code, createError?.message)
    return { ok: false, error: t("bo.cars.errors.saveFailed") }
  }
  const companyId = (created as { id: string }).id
  const undo = async () => {
    await admin.from("car_companies").delete().eq("id", companyId)
  }

  const user = await ensureStaffUser(admin, { email: request.contactEmail, name: request.contactName })
  if (!user.ok) {
    await undo()
    return { ok: false, error: t("bo.cars.errors.accountFailed") }
  }
  const { error: staffError } = await admin.from("car_staff").insert({
    company_id: companyId,
    user_id: user.userId,
    email: request.contactEmail,
    name: request.contactName,
    role: "admin",
    must_change_password: Boolean(user.password),
    temp_password_expires_at: user.expiresAt,
    invited_by_email: identity.email,
  })
  if (staffError) {
    console.error("[cars] criar administrador falhou:", staffError.message)
    await undo()
    return { ok: false, error: t("bo.cars.errors.saveFailed") }
  }

  const { data: closed } = await admin
    .from("car_company_requests")
    .update({ status: "approved", company_id: companyId, decision_note: null, decided_by_email: identity.email, decided_at: new Date().toISOString() })
    .eq("id", request.id)
    .eq("status", "pending")
    .select("id")
  if (!closed?.length) {
    await undo()
    return { ok: false, error: t("bo.cars.errors.closed") }
  }

  const url = carCompanyUrl(slug)
  await log(admin, { requestId: request.id, companyId, action: "approved", detail: { slug, plan }, actor: identity.email })
  await carAudit(admin, {
    companyId,
    actorUserId: identity.userId,
    actorEmail: identity.email,
    action: "company_created",
    target: slug,
    after: { admin: request.contactEmail, plan },
  })
  await sendCarRequestDecision({ to: request.registeredByEmail, companyName: request.commercialName, decision: "approved", url })
  if (url) {
    await sendCarStaffInvite({
      to: request.contactEmail,
      name: request.contactName,
      companyName: request.commercialName,
      url,
      newAccount: Boolean(user.password),
    })
  }
  touch()
  return {
    ok: true,
    notice: t("bo.cars.notice.approved"),
    credentials: { email: request.contactEmail, password: user.password, expiresAt: user.expiresAt, url: url ? `${url}/backoffice` : "" },
  }
}

/** A1 · ligar ou desligar "Empresas de carros" a um parceiro de país. */
export async function setCarRegistrar(input: { partnerId: string; on: boolean }): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const identity = await master()
  const admin = createAdminClient()
  if (!identity || !admin || !UUID.test(input.partnerId)) return { ok: false, error: t("bo.cars.errors.onlyMaster") }
  const { data, error } = await admin
    .from("partners")
    .update({ cars_registrar: Boolean(input.on), changed_by_email: identity.email })
    .eq("id", input.partnerId)
    .eq("is_operator", false)
    .select("id")
  if (error || !data?.length) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  revalidatePath("/", "layout")
  return { ok: true, notice: t(input.on ? "bo.cars.notice.registrarOn" : "bo.cars.notice.registrarOff") }
}

/** A2/A13 · o plano, a suspensão e o rodapé de uma empresa. */
export async function updateCarCompanyAdmin(input: {
  companyId: string
  plan?: string
  suspend?: boolean
  reason?: string
  poweredByWeefly?: boolean
}): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const identity = await master()
  const admin = createAdminClient()
  if (!identity || !admin || !UUID.test(input.companyId)) return { ok: false, error: t("bo.cars.errors.onlyMaster") }

  const patch: Record<string, unknown> = {}
  if (input.plan !== undefined) patch.plan = (CAR_PLANS as readonly string[]).includes(input.plan) ? input.plan : null
  if (input.poweredByWeefly !== undefined) patch.powered_by_weefly = Boolean(input.poweredByWeefly)
  if (input.suspend !== undefined) {
    const reason = clean(input.reason, 400)
    if (input.suspend && reason.length < 3) return { ok: false, error: t("bo.cars.errors.noteMissing") }
    patch.status = input.suspend ? "suspended" : "active"
    patch.suspend_reason = input.suspend ? reason : null
  }
  if (!Object.keys(patch).length) return { ok: false, error: t("bo.cars.errors.saveFailed") }

  const { data, error } = await admin.from("car_companies").update(patch).eq("id", input.companyId).select("id")
  if (error || !data?.length) return { ok: false, error: t("bo.cars.errors.saveFailed") }
  const action = input.suspend === true ? "suspended" : input.suspend === false ? "reactivated" : "company_updated"
  await log(admin, { companyId: input.companyId, action, note: input.reason ?? null, detail: patch, actor: identity.email })
  await carAudit(admin, { companyId: input.companyId, actorUserId: identity.userId, actorEmail: identity.email, action, after: patch })
  touch()
  return { ok: true, notice: t("bo.cars.notice.saved") }
}

/** Uma password temporária nova para alguém da equipa (o Admin WeeFly, quando o administrador da empresa ficou de fora). */
export async function resetCarStaffPasswordByMaster(staffId: string): Promise<CarAdminResult> {
  const { t } = await getBoI18n()
  const identity = await master()
  const admin = createAdminClient()
  if (!identity || !admin || !UUID.test(staffId)) return { ok: false, error: t("bo.cars.errors.onlyMaster") }
  const { data } = await admin
    .from("car_staff")
    .select("id, company_id, user_id, email, company:car_companies(slug)")
    .eq("id", staffId)
    .maybeSingle()
  const row = data as { id: string; company_id: string; user_id: string; email: string; company: any } | null
  if (!row) return { ok: false, error: t("bo.cars.errors.notFound") }
  const reset = await resetStaffPassword(admin, row.user_id)
  if (!reset.ok) {
    return { ok: false, error: t(reset.reason === "foreign_account" ? "bo.cars.errors.foreignAccount" : "bo.cars.errors.accountFailed") }
  }
  await admin
    .from("car_staff")
    .update({ must_change_password: true, temp_password_expires_at: reset.expiresAt })
    .eq("user_id", row.user_id)
  await admin.rpc("revoke_user_sessions", { p_user: row.user_id })
  await carAudit(admin, {
    companyId: row.company_id,
    actorUserId: identity.userId,
    actorEmail: identity.email,
    action: "staff_password_reset",
    target: row.email,
  })
  const company = Array.isArray(row.company) ? row.company[0] : row.company
  const url = company?.slug ? carCompanyUrl(company.slug) : ""
  touch()
  return {
    ok: true,
    notice: t("bo.cars.notice.passwordReset"),
    credentials: { email: row.email, password: reset.password, expiresAt: reset.expiresAt, url: url ? `${url}/backoffice` : "" },
  }
}
