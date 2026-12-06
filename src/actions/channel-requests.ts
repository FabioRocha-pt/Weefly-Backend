"use server"

/**
 * WeeFly · P-05 (CTY-04) · pedir o canal Ministérios.
 *
 * Pedir: qualquer conta do back-office de uma empresa que ainda não tem o
 * canal, na empresa da sessão. Decidir: só a WeeFly (`cross_partner`).
 * Aprovar acrescenta `B2G` aos canais da empresa: o menu Ministérios aparece
 * no acesso seguinte. A empresa recebe a decisão por email e vê-a no ecrã.
 */

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { createAdminClient } from "@/utils/supabase/admin"
import { boIdentity, type BoIdentity } from "@/lib/bo-access"
import { partnerHasChannel } from "@/lib/channel-gate"
import { normaliseChannels } from "@/lib/channels"
import { sendChannelRequestDecision } from "@/lib/emails/channel-request-decision"
import { getBoI18n } from "@/i18n/bo-server"

export type ChannelRequestResult = { ok: true; notice?: string } | { ok: false; error: string }

type Admin = NonNullable<ReturnType<typeof createAdminClient>>

function touch() {
  revalidatePath("/agente", "layout")
  revalidatePath("/gestao/b2g", "layout")
}

async function audit(
  admin: Admin,
  identity: BoIdentity,
  partnerId: string,
  action: "channel_requested" | "channel_request_approved" | "channel_request_rejected",
  target: string,
  after?: Record<string, unknown>,
  reason?: string | null
) {
  const { error } = await admin.from("access_audit").insert({
    actor_user_id: identity.userId,
    actor_email: identity.email,
    action,
    partner_id: partnerId,
    target,
    reason: reason ?? null,
    after: after ?? null,
  })
  if (error) console.error("[pedidos de canal] registo falhou:", error.message)
}

/** A empresa pede o canal Ministérios, com uma nota opcional para o master. */
export async function requestMinistriesChannel(input: { note?: string }): Promise<ChannelRequestResult> {
  const { t } = await getBoI18n()
  const identity = await boIdentity()
  const partnerId = identity?.tenant?.partnerId
  if (!identity || !partnerId || !identity.profile?.backoffice) {
    return { ok: false, error: t("bo.channelRequests.errors.notAllowed") }
  }
  if (await partnerHasChannel(partnerId, "B2G")) return { ok: false, error: t("bo.channelRequests.errors.alreadyOn") }

  const note = String(input.note ?? "").trim().slice(0, 500) || null
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.channelRequests.errors.unavailable") }

  const { data, error } = await admin
    .from("channel_requests")
    .insert({ partner_id: partnerId, channel: "B2G", note, requested_by_email: identity.email })
    .select("id")
    .single()
  if (error || !data) {
    if (error?.code !== "23505") console.error("[pedidos de canal] gravar falhou:", error?.code, error?.message)
    return {
      ok: false,
      error: error?.code === "23505" ? t("bo.channelRequests.errors.duplicate") : t("bo.channelRequests.errors.saveFailed"),
    }
  }

  await audit(admin, identity, partnerId, "channel_requested", (data as { id: string }).id, { channel: "B2G", note })
  touch()
  return { ok: true, notice: t("bo.channelRequests.notice.requested") }
}

/** Só a WeeFly decide. */
async function master(): Promise<BoIdentity | null> {
  const identity = await boIdentity()
  return identity?.profile?.crossPartner ? identity : null
}

async function pendingRequest(admin: Admin, id: string) {
  if (!z.string().uuid().safeParse(id).success) return null
  const { data } = await admin
    .from("channel_requests")
    .select("id, partner_id, channel, requested_by_email, status, partner:partners(commercial_name, channels)")
    .eq("id", id)
    .maybeSingle()
  const row = data as Record<string, any> | null
  if (!row || row.status !== "pending") return null
  const partner = Array.isArray(row.partner) ? row.partner[0] : row.partner
  return {
    id: row.id as string,
    partnerId: row.partner_id as string,
    requestedByEmail: row.requested_by_email as string,
    partnerName: (partner?.commercial_name as string | undefined) ?? "",
    channels: normaliseChannels(partner?.channels as string[] | null),
  }
}

/** Aprovar: o canal liga-se na empresa e o pedido fecha-se como aprovado. */
export async function approveChannelRequest(requestId: string): Promise<ChannelRequestResult> {
  const { t } = await getBoI18n()
  const identity = await master()
  const admin = createAdminClient()
  if (!identity || !admin) return { ok: false, error: t("bo.channelRequests.errors.onlyMaster") }

  const request = await pendingRequest(admin, requestId)
  if (!request) return { ok: false, error: t("bo.channelRequests.errors.notPending") }

  /* Primeiro fecha-se o pedido (só um decide), depois liga-se o canal. */
  const { data: closed } = await admin
    .from("channel_requests")
    .update({ status: "approved", decided_by_email: identity.email, decided_at: new Date().toISOString() })
    .eq("id", request.id)
    .eq("status", "pending")
    .select("id")
  if (!closed || closed.length === 0) return { ok: false, error: t("bo.channelRequests.errors.notPending") }

  const channels = normaliseChannels([...request.channels, "B2G"])
  const { error } = await admin.from("partners").update({ channels }).eq("id", request.partnerId)
  if (error) {
    console.error("[pedidos de canal] ligar o canal falhou:", error.message)
    /* O canal não ficou ligado: o pedido volta a pendente, para se tentar de novo. */
    await admin
      .from("channel_requests")
      .update({ status: "pending", decided_by_email: null, decided_at: null })
      .eq("id", request.id)
    return { ok: false, error: t("bo.channelRequests.errors.saveFailed") }
  }

  await audit(admin, identity, request.partnerId, "channel_request_approved", request.id, { channel: "B2G", channels })
  const sent = await sendChannelRequestDecision({ to: request.requestedByEmail, partnerName: request.partnerName, approved: true })
  touch()
  return {
    ok: true,
    notice: t("bo.channelRequests.notice.approved") + (sent.ok ? ` ${t("bo.channelRequests.notice.notified")}` : ""),
  }
}

const rejectSchema = z.object({
  requestId: z.string().uuid(),
  reason: z.string().trim().min(3, "bo.channelRequests.errors.reasonMissing").max(500),
})

export async function rejectChannelRequest(input: z.input<typeof rejectSchema>): Promise<ChannelRequestResult> {
  const { t } = await getBoI18n()
  const identity = await master()
  const admin = createAdminClient()
  if (!identity || !admin) return { ok: false, error: t("bo.channelRequests.errors.onlyMaster") }

  const parsed = rejectSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: t(parsed.error.issues[0]?.message ?? "bo.channelRequests.errors.saveFailed") }
  const v = parsed.data

  const request = await pendingRequest(admin, v.requestId)
  if (!request) return { ok: false, error: t("bo.channelRequests.errors.notPending") }

  const { data: closed } = await admin
    .from("channel_requests")
    .update({ status: "rejected", reason: v.reason, decided_by_email: identity.email, decided_at: new Date().toISOString() })
    .eq("id", request.id)
    .eq("status", "pending")
    .select("id")
  if (!closed || closed.length === 0) return { ok: false, error: t("bo.channelRequests.errors.notPending") }

  await audit(admin, identity, request.partnerId, "channel_request_rejected", request.id, { channel: "B2G" }, v.reason)
  const sent = await sendChannelRequestDecision({
    to: request.requestedByEmail,
    partnerName: request.partnerName,
    approved: false,
    reason: v.reason,
  })
  touch()
  return {
    ok: true,
    notice: t("bo.channelRequests.notice.rejected") + (sent.ok ? ` ${t("bo.channelRequests.notice.notified")}` : ""),
  }
}
