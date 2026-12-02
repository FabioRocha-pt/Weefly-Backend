import { NextResponse, type NextRequest } from "next/server"

import { releaseExpiredHolds } from "@/lib/events"

/**
 * EVT-07 · "Um processo corre de 5 em 5 minutos para libertar retenções
 * vencidas."
 *
 * A contagem já não depende disto — uma retenção vencida deixa de ocupar
 * lugar no próprio instante em que vence (`event_ticket_counts` olha para
 * `held_until`). O que este processo faz é escrever o estado: a entrada passa
 * a Libertada, com a hora e o motivo, para a ficha e a lista o mostrarem.
 *
 * Protegido pelo mesmo segredo do `/api/pc/expire` (`PC_CRON_TOKEN`); sem ele
 * configurado responde 404.
 */

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  const secret = process.env.PC_CRON_TOKEN
  if (!secret) return new NextResponse("Not found", { status: 404 })

  const provided =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? request.nextUrl.searchParams.get("token")
  if (provided !== secret) return new NextResponse("Unauthorized", { status: 401 })

  const released = await releaseExpiredHolds()
  if (released === null) {
    return NextResponse.json({ ok: false, reason: "unavailable" }, { status: 503 })
  }
  return NextResponse.json({ ok: true, released })
}
