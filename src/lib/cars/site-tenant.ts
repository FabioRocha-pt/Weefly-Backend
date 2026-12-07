/**
 * WeeFly Pro Cars · Fase 1 · de quem é este subdomínio.
 *
 * `<nome>.weefly.africa` é sempre de uma empresa (`partners`). O que muda é o
 * que a página inicial mostra: o price checker de passagens, como sempre, ou
 * a montra de carros quando a empresa só vende carros (tem o produto Carros e
 * não tem Passagens). A montra de qualquer empresa abre em `/carros`.
 *
 * Corre no middleware (edge), por isso fala com a API REST com a service role
 * e guarda a resposta um minuto, como `lib/partner-exists`. Na dúvida (sem
 * configuração, a API em baixo) responde `partner`, que é o comportamento de
 * antes.
 *
 * Sem imports de servidor.
 */

export type SiteTenant = "partner" | "cars" | "none"

const TTL_MS = 60_000
const cache = new Map<string, { tenant: SiteTenant; at: number }>()

export async function siteTenant(slug: string): Promise<SiteTenant> {
  const hit = cache.get(slug)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.tenant

  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "")
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""
  if (!url || !key) return "partner"

  let tenant: SiteTenant
  try {
    const res = await fetch(`${url}/rest/v1/partners?select=agent_menus&slug=eq.${encodeURIComponent(slug)}&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    })
    if (!res.ok) return "partner"
    const rows = (await res.json()) as { agent_menus: string[] | null }[]
    if (!Array.isArray(rows)) return "partner"
    if (rows.length === 0) tenant = "none"
    else {
      const menus = rows[0].agent_menus ?? []
      tenant = menus.includes("cars") && !menus.includes("flights") ? "cars" : "partner"
    }
  } catch {
    return "partner"
  }
  cache.set(slug, { tenant, at: Date.now() })
  return tenant
}
