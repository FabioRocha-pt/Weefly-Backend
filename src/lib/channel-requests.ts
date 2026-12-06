/**
 * WeeFly · P-05 (CTY-04) · os pedidos do canal Ministérios.
 *
 * Lidos pelo cliente da sessão: o RLS da 0047 mostra a cada empresa os dela e
 * à WeeFly os de todas.
 *
 * SÓ SERVIDOR.
 */

import type { BoScope } from "@/lib/bo-scope"

export interface ChannelRequest {
  id: string
  partnerId: string
  partnerName: string | null
  channel: "B2G"
  status: "pending" | "approved" | "rejected"
  note: string | null
  reason: string | null
  requestedByEmail: string
  decidedByEmail: string | null
  decidedAt: string | null
  createdAt: string
}

export async function listChannelRequests(
  scope: BoScope | null,
  options: { partnerId?: string | null; status?: ChannelRequest["status"] } = {}
): Promise<ChannelRequest[]> {
  if (!scope) return []
  let q = scope.db
    .from("channel_requests")
    .select(
      "id, partner_id, channel, status, note, reason, requested_by_email, decided_by_email, decided_at, created_at, partner:partners(commercial_name)"
    )
    .order("created_at", { ascending: false })
    .limit(200)
  if (options.partnerId) q = q.eq("partner_id", options.partnerId)
  if (options.status) q = q.eq("status", options.status)
  const { data, error } = await q
  if (error) {
    /* Numa base sem a 0047 não há pedidos: a página abre na mesma. */
    if (error.code !== "PGRST205" && error.code !== "42P01") console.error("[canais] pedidos:", error.message)
    return []
  }
  return ((data ?? []) as Record<string, any>[]).map((r) => {
    const partner = Array.isArray(r.partner) ? r.partner[0] : r.partner
    return {
      id: r.id,
      partnerId: r.partner_id,
      partnerName: partner?.commercial_name ?? null,
      channel: r.channel,
      status: r.status,
      note: r.note ?? null,
      reason: r.reason ?? null,
      requestedByEmail: r.requested_by_email,
      decidedByEmail: r.decided_by_email ?? null,
      decidedAt: r.decided_at ?? null,
      createdAt: r.created_at,
    }
  })
}
