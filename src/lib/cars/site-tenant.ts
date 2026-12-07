/**
 * WeeFly Pro Cars · A3 · de quem é este subdomínio.
 *
 * `<nome>.weefly.africa` pode ser um parceiro (o price checker de passagens,
 * como sempre) ou uma empresa de aluguer de carros (a montra e o
 * `/backoffice`). Pergunta-se primeiro pelos parceiros: o que já existia
 * responde exatamente como respondia. Só um subdomínio que não é de nenhum
 * parceiro é procurado nas empresas de carros.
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

async function has(table: string, filter: string, url: string, key: string): Promise<boolean | null> {
  try {
    const res = await fetch(`${url}/rest/v1/${table}?select=id&${filter}&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    })
    if (!res.ok) return null
    const rows = (await res.json()) as unknown[]
    return Array.isArray(rows) && rows.length > 0
  } catch {
    return null
  }
}

export async function siteTenant(slug: string): Promise<SiteTenant> {
  const hit = cache.get(slug)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.tenant

  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "")
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""
  if (!url || !key) return "partner"

  const q = `slug=eq.${encodeURIComponent(slug)}`
  const partner = await has("partners", q, url, key)
  if (partner === null) return "partner"

  let tenant: SiteTenant = "partner"
  if (!partner) {
    /* Numa base sem a 0049 a tabela não existe: a resposta é um erro, e o
       subdomínio fica "inexistente", como antes. */
    const cars = await has("car_companies", q, url, key)
    tenant = cars ? "cars" : "none"
  }
  cache.set(slug, { tenant, at: Date.now() })
  return tenant
}
