"use server"

/**
 * WeeFly · EMD · Emissão direta — as ações.
 *
 * Todas começam por `directIssueActor()`: sem a empresa operadora e sem a
 * permissão "Emissão direta" não se lê nem se escreve nada (EMD-01). Emitir,
 * anular e marcar como pago são funções da base de dados (0048), cada uma numa
 * transação só: ou fica tudo registado, ou não fica nada.
 */

import { revalidatePath } from "next/cache"

import { createAdminClient } from "@/utils/supabase/admin"
import { boIdentity } from "@/lib/bo-access"
import { mintToken } from "@/lib/booking-cases"
import { logCaseEvent } from "@/lib/case-events"
import { ticketPrefix } from "@/lib/airlines-catalog"
import { loadAirlines } from "@/lib/airlines-server"
import { getBoI18n } from "@/i18n/bo-server"
import {
  DIRECT_PROOF_BUCKET,
  directIssueActor,
  draftSnapshot,
  knownPassengers,
  loadDirectIssue,
  logDirectIssue,
  searchDirectClients,
  ticketsInUse,
  type DirectActor,
  type DirectClientHit,
  type DirectKnownPassenger,
} from "@/lib/direct-issue"
import {
  PAYMENT_METHODS,
  directProblems,
  normalizePayload,
  type DirectPaymentMethod,
  type DirectProblem,
} from "@/lib/direct-issue-shared"

export type DirectResult<T = {}> =
  | ({ ok: true; notice?: string } & T)
  | { ok: false; error: string; problems?: DirectProblem[] }

const LIST = "/agente/emissao-direta"

function touch(id?: string) {
  revalidatePath(LIST)
  if (id) revalidatePath(`${LIST}/${id}`)
  revalidatePath("/agente/financas")
}

/* O que a base de dados respondeu, na frase certa. */
function dbError(t: (key: string) => string, error: { code?: string; message: string }): string {
  const m = error.message
  if (error.code === "23505" || /ticket_used/.test(m)) return t("bo.direct.errors.ticketUsed")
  if (/ticket_duplicate/.test(m)) return t("bo.direct.errors.ticketUsed")
  if (/ticket_format/.test(m)) return t("bo.direct.errors.incomplete")
  if (/not_draft/.test(m)) return t("bo.direct.errors.notDraft")
  if (/not_issued/.test(m)) return t("bo.direct.errors.notIssued")
  if (/not_receivable/.test(m)) return t("bo.direct.errors.notReceivable")
  if (/void_reason/.test(m)) return t("bo.direct.errors.voidReason")
  if (/direct_issue_vip/.test(m)) return t("bo.direct.errors.vipGone")
  if (/direct_issue_/.test(m)) return t("bo.direct.errors.incomplete")
  console.error("[direct-issue] base de dados:", error.code, m)
  return t("bo.direct.errors.failed")
}

// ── Rascunho ─────────────────────────────────────────────────────────────────

/**
 * Um rascunho novo. Com `replacesId`, nasce com os dados da emissão anulada
 * que vem corrigir e fica ligado a ela (EMD-06).
 */
export async function createDirectDraft(replacesId?: string): Promise<DirectResult<{ id: string }>> {
  const { t } = await getBoI18n()
  const actor = await directIssueActor()
  if (!actor) return { ok: false, error: t("bo.direct.errors.notAllowed") }

  let payload: unknown = {}
  let replaces: string | null = null
  if (replacesId) {
    const old = await loadDirectIssue(actor, replacesId)
    if (!old || old.status !== "voided") return { ok: false, error: t("bo.direct.errors.notFound") }
    /* O comprovativo é do pagamento antigo: a emissão nova diz o seu. */
    payload = { ...old.payload, payment: { ...old.payload.payment, proofPath: "", proofName: "" } }
    replaces = old.id
  }
  const clean = normalizePayload(payload)

  const { data, error } = await actor.admin
    .from("direct_issues")
    .insert({
      partner_id: actor.partnerId,
      payload: clean,
      created_by: actor.identity.userId,
      created_by_email: actor.identity.email,
      replaces_id: replaces,
    })
    .select("id")
    .single()
  if (error || !data) return { ok: false, error: dbError(t, error ?? { message: "sem linha" }) }

  await logDirectIssue(actor, {
    issueId: data.id as string,
    action: "draft_created",
    after: draftSnapshot(clean),
    detail: replaces ? `corrige ${replaces}` : null,
  })
  touch()
  return { ok: true, id: data.id as string }
}

async function writeDraft(actor: DirectActor, id: string, raw: unknown) {
  const current = await loadDirectIssue(actor, id)
  if (!current) return { ok: false as const, reason: "notFound" as const }
  /* EMD-06 · depois de emitido não se edita. */
  if (current.status !== "draft") return { ok: false as const, reason: "notDraft" as const }

  const clean = normalizePayload(raw)
  const before = draftSnapshot(current.payload)
  const after = draftSnapshot(clean)
  const { error } = await actor.admin
    .from("direct_issues")
    .update({ payload: clean })
    .eq("id", id)
    .eq("partner_id", actor.partnerId)
    .eq("status", "draft")
  if (error) return { ok: false as const, reason: "failed" as const }

  /* O formulário guarda sozinho de poucos em poucos segundos: a auditoria só
     ganha uma linha quando um valor que conta mudou. */
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    await logDirectIssue(actor, { issueId: id, action: "draft_saved", before, after })
  }
  return { ok: true as const, payload: clean, issue: current }
}

export async function saveDirectDraft(id: string, payload: unknown): Promise<DirectResult> {
  const { t } = await getBoI18n()
  const actor = await directIssueActor()
  if (!actor) return { ok: false, error: t("bo.direct.errors.notAllowed") }
  const saved = await writeDraft(actor, id, payload)
  if (!saved.ok) return { ok: false, error: t(`bo.direct.errors.${saved.reason}`) }
  return { ok: true }
}

/**
 * Guarda e confere: é o passo antes da pré-visualização. Devolve o que falta,
 * para o formulário o dizer junto de cada campo (teste 3 e 4).
 */
export async function checkDirectDraft(id: string, payload: unknown): Promise<DirectResult> {
  const { t } = await getBoI18n()
  const actor = await directIssueActor()
  if (!actor) return { ok: false, error: t("bo.direct.errors.notAllowed") }
  const saved = await writeDraft(actor, id, payload)
  if (!saved.ok) return { ok: false, error: t(`bo.direct.errors.${saved.reason}`) }

  await loadAirlines()
  const problems = directProblems(saved.payload, ticketPrefix)
  if (problems.length) return { ok: false, error: t("bo.direct.errors.incomplete"), problems }

  const used = await ticketsInUse(actor, saved.payload.passengers.map((p) => p.ticketNumber), id)
  if (used.length) return { ok: false, error: t("bo.direct.errors.ticketUsedList", { numbers: used.join(", ") }) }
  return { ok: true }
}

// ── Emitir e registar (EMD-04) ───────────────────────────────────────────────

export async function emitDirectIssue(id: string): Promise<DirectResult<{ reference: string }>> {
  const { t } = await getBoI18n()
  const actor = await directIssueActor()
  if (!actor) return { ok: false, error: t("bo.direct.errors.notAllowed") }

  const issue = await loadDirectIssue(actor, id)
  if (!issue) return { ok: false, error: t("bo.direct.errors.notFound") }
  if (issue.status !== "draft") return { ok: false, error: t("bo.direct.errors.notDraft") }

  await loadAirlines()
  const problems = directProblems(issue.payload, ticketPrefix)
  if (problems.length) return { ok: false, error: t("bo.direct.errors.incomplete"), problems }
  const used = await ticketsInUse(actor, issue.payload.passengers.map((p) => p.ticketNumber), id)
  if (used.length) return { ok: false, error: t("bo.direct.errors.ticketUsedList", { numbers: used.join(", ") }) }

  const { data, error } = await actor.admin.rpc("direct_issue_emit", {
    p_issue: id,
    p_token: mintToken(),
    p_actor: actor.identity.userId,
    p_actor_email: actor.identity.email,
    p_actor_label: actor.identity.label,
  })
  if (error) return { ok: false, error: dbError(t, error) }
  const row = (Array.isArray(data) ? data[0] : data) as { case_id: string; reference: string } | null
  if (!row?.case_id) return { ok: false, error: t("bo.direct.errors.failed") }

  /* O PDF que o cliente recebe: o mesmo gerador da emissão normal, a ler do
     pedido que acabou de nascer. Se falhar, a emissão está registada na mesma
     e o botão de descarregar volta a gerá-lo. */
  const { generateTicketDocuments } = await import("@/lib/tickets/generate")
  const generated = await generateTicketDocuments({ caseId: row.case_id, generatedBy: actor.identity.userId })
  if (!generated.ok) console.error("[direct-issue] PDF não gerado:", row.reference, generated.reason)

  touch(id)
  return {
    ok: true,
    reference: row.reference,
    notice: generated.ok
      ? t("bo.direct.notice.issued", { reference: row.reference })
      : t("bo.direct.notice.issuedNoPdf", { reference: row.reference }),
  }
}

// ── Anular (EMD-06) ──────────────────────────────────────────────────────────

export async function voidDirectIssue(id: string, reason: string): Promise<DirectResult> {
  const { t } = await getBoI18n()
  const actor = await directIssueActor()
  if (!actor) return { ok: false, error: t("bo.direct.errors.notAllowed") }
  const clean = String(reason ?? "").trim().slice(0, 500)
  if (clean.length < 3) return { ok: false, error: t("bo.direct.errors.voidReason") }

  const issue = await loadDirectIssue(actor, id)
  if (!issue) return { ok: false, error: t("bo.direct.errors.notFound") }

  const { error } = await actor.admin.rpc("direct_issue_void", {
    p_issue: id,
    p_reason: clean,
    p_actor: actor.identity.userId,
    p_actor_email: actor.identity.email,
  })
  if (error) return { ok: false, error: dbError(t, error) }

  touch(id)
  return { ok: true, notice: t("bo.direct.notice.voided") }
}

// ── Comprovativo e pagamento (EMD-02, EMD-07) ────────────────────────────────

const PROOF_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
}
const PROOF_MAX = 8 * 1024 * 1024

async function storeProof(
  actor: DirectActor,
  issueId: string,
  file: File
): Promise<{ ok: true; path: string; name: string } | { ok: false; reason: "proofType" | "proofSize" | "proofFailed" }> {
  const ext = PROOF_TYPES[file.type]
  if (!ext) return { ok: false, reason: "proofType" }
  if (file.size > PROOF_MAX) return { ok: false, reason: "proofSize" }
  const path = `direct/${issueId}/${Date.now()}.${ext}`
  const { error } = await actor.admin.storage
    .from(DIRECT_PROOF_BUCKET)
    .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false })
  if (error) {
    console.error("[direct-issue] comprovativo não guardado:", error.message)
    return { ok: false, reason: "proofFailed" }
  }
  return { ok: true, path, name: file.name.slice(0, 160) || `comprovativo.${ext}` }
}

/** O comprovativo de um rascunho: fica guardado e o formulário leva o caminho. */
export async function uploadDirectProof(formData: FormData): Promise<DirectResult<{ path: string; name: string }>> {
  const { t } = await getBoI18n()
  const actor = await directIssueActor()
  if (!actor) return { ok: false, error: t("bo.direct.errors.notAllowed") }
  const issue = await loadDirectIssue(actor, String(formData.get("id") ?? ""))
  if (!issue) return { ok: false, error: t("bo.direct.errors.notFound") }
  if (issue.status !== "draft") return { ok: false, error: t("bo.direct.errors.notDraft") }
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: t("bo.direct.errors.proofType") }
  const stored = await storeProof(actor, issue.id, file)
  if (!stored.ok) return { ok: false, error: t(`bo.direct.errors.${stored.reason}`) }
  return { ok: true, path: stored.path, name: stored.name }
}

export async function markDirectIssuePaid(formData: FormData): Promise<DirectResult> {
  const { t } = await getBoI18n()
  const actor = await directIssueActor()
  if (!actor) return { ok: false, error: t("bo.direct.errors.notAllowed") }

  const id = String(formData.get("id") ?? "")
  const issue = await loadDirectIssue(actor, id)
  if (!issue) return { ok: false, error: t("bo.direct.errors.notFound") }
  if (issue.status !== "issued" || issue.paymentStatus !== "receivable") {
    return { ok: false, error: t("bo.direct.errors.notReceivable") }
  }

  const method = String(formData.get("method") ?? "") as DirectPaymentMethod
  const date = String(formData.get("date") ?? "")
  if (!PAYMENT_METHODS.includes(method)) return { ok: false, error: t("bo.direct.problems.paymentMethod") }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return { ok: false, error: t("bo.direct.problems.paymentDate") }
  }

  let proof: { path: string; name: string } | null = null
  const file = formData.get("file")
  if (file instanceof File && file.size > 0) {
    const stored = await storeProof(actor, issue.id, file)
    if (!stored.ok) return { ok: false, error: t(`bo.direct.errors.${stored.reason}`) }
    proof = stored
  }

  const { error } = await actor.admin.rpc("direct_issue_mark_paid", {
    p_issue: id,
    p_method: method,
    p_date: date,
    p_reference: String(formData.get("reference") ?? "").trim().slice(0, 80),
    p_proof_path: proof?.path ?? null,
    p_proof_name: proof?.name ?? null,
    p_actor: actor.identity.userId,
    p_actor_email: actor.identity.email,
  })
  if (error) return { ok: false, error: dbError(t, error) }

  touch(id)
  return { ok: true, notice: t("bo.direct.notice.paid") }
}

// ── Envio ao cliente (EMD-05) ────────────────────────────────────────────────

export async function sendDirectIssueEmail(id: string): Promise<DirectResult> {
  const { t } = await getBoI18n()
  const actor = await directIssueActor()
  if (!actor) return { ok: false, error: t("bo.direct.errors.notAllowed") }
  const issue = await loadDirectIssue(actor, id)
  if (!issue?.caseId) return { ok: false, error: t("bo.direct.errors.notFound") }
  if (issue.status !== "issued") return { ok: false, error: t("bo.direct.errors.notIssued") }

  const { loadTicketDocument } = await import("@/lib/tickets/store")
  let combined = await loadTicketDocument(issue.caseId, null)
  if (!combined) {
    const { generateTicketDocuments } = await import("@/lib/tickets/generate")
    const generated = await generateTicketDocuments({ caseId: issue.caseId, generatedBy: actor.identity.userId })
    if (!generated.ok) return { ok: false, error: t("bo.direct.errors.pdfFailed") }
    combined = await loadTicketDocument(issue.caseId, null)
  }
  if (!combined) return { ok: false, error: t("bo.direct.errors.pdfFailed") }

  /* O email de emissão que já existe, com o PDF e o guia em anexo. */
  const { renderTicketGuidePdf, ticketGuideFileName } = await import("@/lib/tickets/pdf")
  const { caseClientLocale } = await import("@/lib/tickets/data")
  const { sendTicketsIssuedEmail } = await import("@/lib/emails/send")
  const clientLocale = await caseClientLocale(issue.caseId)
  const sent = await sendTicketsIssuedEmail({
    caseId: issue.caseId,
    attachments: [
      { filename: combined.fileName, content: combined.bytes },
      { filename: ticketGuideFileName(clientLocale), content: Buffer.from(await renderTicketGuidePdf(clientLocale)) },
    ],
  })

  await logDirectIssue(actor, {
    issueId: id,
    action: "sent_email",
    detail: sent.ok ? issue.clientEmail : `falhou: ${sent.reason ?? sent.status}`,
  })
  await logCaseEvent({
    caseId: issue.caseId,
    kind: "tickets_resent",
    title: sent.ok ? "Bilhete enviado ao cliente por email" : "Envio do bilhete por email falhou",
    detail: `${combined.documentNumber} · por ${actor.identity.email}`,
    actorId: actor.identity.userId,
    actorEmail: actor.identity.email,
    actorKind: "staff",
  })
  touch(id)
  return sent.ok
    ? { ok: true, notice: t("bo.direct.notice.emailSent", { email: issue.clientEmail ?? "" }) }
    : { ok: false, error: t("bo.direct.errors.emailFailed") }
}

/** "Copiar link": o registo de que foi copiado (o descarregar regista-se na rota). */
export async function logDirectLinkCopied(id: string): Promise<DirectResult> {
  const { t } = await getBoI18n()
  const actor = await directIssueActor()
  if (!actor) return { ok: false, error: t("bo.direct.errors.notAllowed") }
  const issue = await loadDirectIssue(actor, id)
  if (!issue || issue.status !== "issued") return { ok: false, error: t("bo.direct.errors.notIssued") }
  await logDirectIssue(actor, { issueId: id, action: "link_copied" })
  revalidatePath(`${LIST}/${id}`)
  return { ok: true }
}

// ── Pesquisa de clientes (EMD-02) ────────────────────────────────────────────

export async function searchDirectIssueClients(query: string): Promise<DirectClientHit[]> {
  const actor = await directIssueActor()
  if (!actor) return []
  return searchDirectClients(actor, String(query ?? ""))
}

export async function directIssueClientPassengers(
  kind: "vip" | "lead",
  id: string
): Promise<DirectKnownPassenger[]> {
  const actor = await directIssueActor()
  if (!actor || !/^[0-9a-f-]{36}$/i.test(id)) return []
  return knownPassengers(actor, { kind: kind === "vip" ? "vip" : "lead", id })
}

// ── A permissão (EMD-01) ─────────────────────────────────────────────────────

/** Só o Admin WeeFly, e só em contas da empresa operadora. */
export async function setDirectIssuePermission(email: string, enabled: boolean): Promise<DirectResult> {
  const { t } = await getBoI18n()
  const identity = await boIdentity()
  if (!identity?.profile || identity.profile.manageUsers !== "all" || !identity.profile.crossPartner) {
    return { ok: false, error: t("bo.direct.errors.notAllowed") }
  }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.direct.errors.failed") }

  /* O email tal como está na lista (a tabela pode tê-lo com maiúsculas). */
  const target = String(email ?? "").trim()
  const { data: row } = await admin
    .from("bo_allowlist")
    .select("email, direct_issue, partner_id, partner:partners (is_operator)")
    .eq("email", target)
    .maybeSingle()
  const partner = row ? (Array.isArray((row as any).partner) ? (row as any).partner[0] : (row as any).partner) : null
  if (!row || !partner?.is_operator) return { ok: false, error: t("bo.direct.errors.permissionOperatorOnly") }

  const before = (row as any).direct_issue === true
  if (before === enabled) return { ok: true }
  const { error } = await admin
    .from("bo_allowlist")
    .update({ direct_issue: enabled, changed_by_email: identity.email })
    .eq("email", target)
  if (error) return { ok: false, error: dbError(t, error) }

  await admin.from("access_audit").insert({
    actor_user_id: identity.userId,
    actor_email: identity.email,
    action: "user_updated",
    partner_id: (row as any).partner_id,
    target,
    before: { direct_issue: before },
    after: { direct_issue: enabled },
  })
  revalidatePath("/gestao/utilizadores")
  revalidatePath("/", "layout")
  return { ok: true, notice: t(enabled ? "bo.direct.permission.on" : "bo.direct.permission.off", { email: target }) }
}
