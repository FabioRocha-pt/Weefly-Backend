import { NextResponse, type NextRequest } from "next/server"

import { createAdminClient } from "@/utils/supabase/admin"
import { LOCAL_PARTNER_REMINDER_DAYS } from "@/lib/cars/shared"
import { sendLocalPartnerReminder } from "@/lib/emails/local-partners"
import { siteUrl } from "@/lib/site-url"

/**
 * CAR1-00 · "Lembrete por email ao Dominik ao fim de 7 dias pendente. O pedido
 * nunca caduca."
 *
 * Corre uma vez por dia. Junta os pedidos pendentes há 7 dias ou mais que
 * ainda não tiveram lembrete e manda um só email a cada Admin WeeFly. Um
 * pedido só é marcado como lembrado se o email saiu.
 *
 * Protegido pelo mesmo segredo dos outros processos (`PC_CRON_TOKEN`); sem ele
 * configurado responde 404.
 */

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const secret = process.env.PC_CRON_TOKEN
  if (!secret) return new NextResponse("Not found", { status: 404 })
  const provided =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? request.nextUrl.searchParams.get("token")
  if (provided !== secret) return new NextResponse("Unauthorized", { status: 401 })

  const admin = createAdminClient()
  if (!admin) return NextResponse.json({ ok: false, reason: "unavailable" }, { status: 503 })

  const limit = new Date(Date.now() - LOCAL_PARTNER_REMINDER_DAYS * 86_400_000).toISOString()
  const { data, error } = await admin
    .from("local_partner_requests")
    .select("id, commercial_name, country, created_at")
    .eq("status", "pending")
    .is("reminded_at", null)
    .lte("created_at", limit)
    .order("created_at")
  if (error) return NextResponse.json({ ok: false, reason: "unavailable" }, { status: 503 })
  const due = (data ?? []) as { id: string; commercial_name: string; country: string; created_at: string }[]
  if (due.length === 0) return NextResponse.json({ ok: true, reminded: 0 })

  /* Os Admin WeeFly: as contas ativas que veem todos os parceiros e gerem todos os utilizadores. */
  const { data: admins } = await admin.from("bo_allowlist").select("email").eq("active", true).eq("role_id", "weefly_admin")
  const to = ((admins ?? []) as { email: string }[]).map((a) => a.email)
  if (to.length === 0) return NextResponse.json({ ok: false, reason: "no-admin" }, { status: 503 })

  const requests = due.map((r) => ({
    name: r.commercial_name,
    country: r.country,
    days: Math.floor((Date.now() - new Date(r.created_at).getTime()) / 86_400_000),
  }))
  let sent = 0
  for (const email of to) {
    const result = await sendLocalPartnerReminder({ to: email, requests, url: `${siteUrl()}/gestao/parceiros-locais` })
    if (result.ok) sent += 1
    else console.error("[parceiros locais] lembrete não enviado:", result.reason)
  }
  if (sent === 0) return NextResponse.json({ ok: false, reason: "email", pending: due.length }, { status: 502 })

  await admin.from("local_partner_requests").update({ reminded_at: new Date().toISOString() }).in("id", due.map((r) => r.id))
  return NextResponse.json({ ok: true, reminded: due.length, emails: sent })
}
