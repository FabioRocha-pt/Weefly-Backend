/**
 * Que migrações estão mesmo aplicadas nesta base.
 *
 *   node scripts/check-migrations.mjs
 *
 * O Supabase não guarda um registo de migrações que possamos ler daqui — os
 * ficheiros em `supabase/migrations/` são a nossa intenção, não o estado. Este
 * script pergunta ao estado: para cada coisa que o código do sprint precisa,
 * tenta lê-la e olha para o erro.
 *
 *   PGRST205 · a tabela não existe
 *   42703    · a coluna não existe
 *
 * Só leitura, e sem trazer dados: `limit(0)` obriga o PostgREST a validar a
 * lista de colunas e devolve zero linhas. Nenhum dado de cliente passa por aqui.
 *
 * **Não usar `head: true`.** Foi a primeira tentativa e é uma armadilha: com
 * `head` o PostgREST responde `200 OK` a uma consulta sobre uma tabela que não
 * existe, porque não há corpo onde escrever o erro. A sonda dizia "aplicada"
 * para tudo. O controlo que apanhou isto está no fim deste ficheiro e corre
 * sempre — uma verificação que não sabe falhar não verifica nada.
 *
 * A razão de existir: uma coluna em falta não dá erro nenhum enquanto ninguém
 * usar a funcionalidade. Descobre-se com um cliente do outro lado à espera de
 * pagar, que é o pior momento possível.
 */

import { readFileSync } from "node:fs"
import { createClient } from "@supabase/supabase-js"

// ── ambiente ─────────────────────────────────────────────────────────────────

function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    try {
      for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
        if (!match) continue
        const value = match[2].replace(/^["']|["']$/g, "")
        if (!process.env[match[1]]) process.env[match[1]] = value
      }
    } catch {
      /* o ficheiro pode não existir; o seguinte trata disso */
    }
  }
}

loadEnv()

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !key) {
  console.error("Faltam NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY.")
  process.exit(1)
}

const db = createClient(url, key, { auth: { persistSession: false } })

// ── o que cada migração deixou para trás ─────────────────────────────────────

const CHECKS = [
  { migration: "0013", table: "case_passenger_seats", column: "seat", need: "EM-01 · lugares por voo" },
  { migration: "0013", table: "case_notifications", column: "dedupe_key", need: "NT-04 · avisos sem duplicados" },
  { migration: "0014", table: "booking_cases", column: "closed_at", need: "C-04 e T-21 · fechar casos" },
  { migration: "0014", table: "booking_cases", column: "claimed_at", need: "C-01 · reclamar o caso" },
  { migration: "0014", table: "booking_cases", column: "seller_email", need: "BO-14 e T-06 · vendedor" },
  { migration: "0015", table: "case_payments", column: "pay_link", need: "C-33 e T-17 · o link de pagamento" },
  { migration: "0015", table: "case_payments", column: "pay_reference", need: "C-33 · a referência" },
  { migration: "0015", table: "case_payments", column: "pay_due_at", need: "T-11 · o prazo de pagamento" },
  { migration: "0015", table: "case_payments", column: "pay_instructions_sent_at", need: "T-11 · a hora do envio" },
  { migration: "0016", table: "bo_alert_reads", column: "event_id", need: "C-14 · a campainha" },
  { migration: "0017", table: "airlines", column: "priority", need: "C-10 · as companhias do seletor" },
  { migration: "0018", table: "bo_allowlist", column: "active", need: "acessos ao back-office" },
  { migration: "0019", table: "case_events", column: "dedupe_key", need: "T-22 · um acontecimento, uma linha" },
  { migration: "0019", table: "case_segment_issuance", column: "fare_basis", need: "T-04 · emissão por voo" },
  { migration: "0019", table: "case_offer_segment_baggage", column: "checked_pieces", need: "T-10 · bagagem por voo" },
  { migration: "0019", table: "case_passenger_baggage", column: "checked_pieces", need: "T-04 · bagagem emitida" },
  { migration: "0020", table: "booking_cases", column: "partner_id", need: "TEN-01 · o parceiro do caso" },
  { migration: "0020", table: "organisations", column: "slug", need: "TEN-01 · os ministérios" },
  { migration: "0021", table: "bo_alert_reads", column: "cleared_at", need: "PRO-12 · limpar avisos" },
  { migration: "0022", table: "pro_accounts", column: "status", need: "PRO-09 · validação de contas" },
  { migration: "0023", table: "booking_cases", column: "closed_reason", need: "PRO-10 · motivo do arquivo" },
  { migration: "0026", table: "access_roles", column: "manage_users", need: "ADM-02 · os perfis" },
  { migration: "0026", table: "bo_allowlist", column: "role_id", need: "ADM-02 · o perfil da conta" },
  { migration: "0026", table: "access_audit", column: "actor_email", need: "ADM-02 · o registo de acessos" },
  { migration: "0026", table: "booking_cases", column: "commission_amount", need: "ADM-07 · o campo da comissão" },
  { migration: "0028", table: "budget_movements", column: "delta", need: "PAR-03 · a bolsa" },
  { migration: "0028", table: "case_external_payments", column: "paid_on", need: "PAR-07 · pagamento externo" },
  { migration: "0028", table: "alert_recipients", column: "side", need: "ADM-06 · destinatários dos alertas" },
  { migration: "0028", table: "organisations", column: "link_token", need: "PAR-02 · o link do ministério" },
  { migration: "0029", table: "case_passengers", column: "phone", need: "MIN-03 · o contacto do passageiro" },
  { migration: "0030", table: "ministry_travellers", column: "expiry_alerted_for", need: "DAT-01 · DAT-02 · as fichas dos viajantes" },
  { migration: "0030", table: "ministry_traveller_changes", column: "after", need: "DAT-01 · o histórico das fichas" },
  { migration: "0030", table: "admin_interventions", column: "expires_at", need: "ADM-04 · intervir num parceiro" },
  { migration: "0032", table: "booking_cases", column: "channel", need: "B2G-02 · B2G-21 · o canal do caso" },
  { migration: "0033", table: "vip_clients", column: "link_token", need: "B2G-22 · os clientes VIP e o link pessoal" },
  { migration: "0033", table: "booking_cases", column: "vip_client_id", need: "B2G-21 · o VIP do caso" },
  { migration: "0034", table: "organisations", column: "crest_url", need: "B2G-05 · o brasão do ministério" },
  { migration: "0034", table: "organisation_requests", column: "status", need: "B2G-23 · pedir um ministério ao master" },
  { migration: "0034", table: "ministry_secretaries", column: "link_token", need: "B2G-06 · as secretárias e o link pessoal" },
  { migration: "0034", table: "booking_cases", column: "secretary_id", need: "B2G-06 · quem fez o pedido" },
  { migration: "0035", table: "booking_cases", column: "urgency", need: "B2G-09 · a urgência do pedido do ministério" },
  { migration: "0035", table: "case_events", column: "actor_secretary_id", need: "B2G-08 · a secretária no registo do caso" },
  { migration: "0035", table: "ministry_travellers", column: "created_by_secretary_id", need: "B2G-25 · quem registou o passageiro" },
  { migration: "0037", table: "case_proposals", column: "review_requested_at", need: "B2G-15 · a revisão da empresa (D-2)" },
  { migration: "0037", table: "booking_cases", column: "ready_to_issue_at", need: "B2G-17 · pronto a emitir sem pagamento" },
  { migration: "0038", table: "b2g_activity", column: "action", need: "B2G-19 · o registo do ministério" },
  { migration: "0045", table: "events", column: "slug", need: "EVT-01 · os eventos (pacote voo + entrada)" },
  { migration: "0045", table: "event_tickets", column: "held_until", need: "EVT-07 · as entradas e a retenção" },
  { migration: "0045", table: "booking_cases", column: "event_id", need: "EVT-06 · o evento do pedido" },
  { migration: "0047", table: "channel_requests", column: "status", need: "P-05 · pedir o canal Ministérios" },
  { migration: "0048", table: "bo_allowlist", column: "direct_issue", need: "EMD-01 · a permissão Emissão direta" },
  { migration: "0048", table: "direct_issues", column: "payment_status", need: "EMD-04 · as emissões diretas" },
  { migration: "0049", table: "partners", column: "is_test", need: "CAR1-07 · a marca de empresa de teste" },
  { migration: "0049", table: "local_partner_requests", column: "reminded_at", need: "CAR1-00 · parceiros locais" },
  { migration: "0049", table: "car_vehicles", column: "on_weefly", need: "CAR1-03 a CAR1-06 · lojas, frota e montras" },
  { migration: "0050", table: "events", column: "poster_url", need: "Eventos · cartaz, capa larga e programação" },
  { migration: "0050", table: "event_photos", column: "thumb_url", need: "Eventos · a galeria da página pública" },
]

/* O PostgREST devolve PGRST205 quando não conhece a tabela e o código do
   Postgres (42703) quando a coluna não existe. */
const MISSING_TABLE = new Set(["PGRST205", "42P01"])
const MISSING_COLUMN = "42703"

async function probe({ table, column }) {
  const { error } = await db.from(table).select(column).limit(0)

  if (!error) return { ok: true }
  if (MISSING_TABLE.has(error.code)) return { ok: false, why: "tabela não existe" }
  if (error.code === MISSING_COLUMN) return { ok: false, why: "coluna não existe" }
  return { ok: false, why: `${error.code ?? "sem código"} · ${error.message}` }
}

/**
 * O controlo, antes de mais nada.
 *
 * Pergunta por uma tabela e por uma coluna que garantidamente não existem. Se
 * a sonda disser que estão lá, é a sonda que está partida — e um relatório de
 * migrações que dá tudo por aplicado é pior do que não haver relatório nenhum,
 * porque manda alguém emitir um bilhete contra colunas que não existem.
 */
async function selfTest() {
  const noTable = await probe({ table: "weefly_probe_control", column: "x" })
  const noColumn = await probe({
    table: "booking_cases",
    column: "weefly_probe_control",
  })

  if (noTable.ok || noColumn.ok) {
    console.error(
      "\nA SONDA ESTÁ PARTIDA: deu por existente algo que não existe.\n" +
        `  tabela inventada → ${noTable.ok ? "OK (errado)" : noTable.why}\n` +
        `  coluna inventada → ${noColumn.ok ? "OK (errado)" : noColumn.why}\n` +
        "\nNão confie no que vem a seguir. Corrija `probe()` antes de usar isto.\n"
    )
    process.exit(2)
  }
}

await selfTest()

const results = []
for (const check of CHECKS) {
  results.push({ ...check, ...(await probe(check)) })
}

// ── relatório ────────────────────────────────────────────────────────────────

const byMigration = new Map()
for (const r of results) {
  if (!byMigration.has(r.migration)) byMigration.set(r.migration, [])
  byMigration.get(r.migration).push(r)
}

console.log(`\nBase: ${url}\n`)

const missing = []
for (const [migration, rows] of byMigration) {
  const failed = rows.filter((r) => !r.ok)
  const mark = failed.length === 0 ? "✓" : failed.length === rows.length ? "✗" : "~"
  const label =
    failed.length === 0
      ? "aplicada"
      : failed.length === rows.length
        ? "NÃO APLICADA"
        : `parcial · ${failed.length} de ${rows.length} em falta`
  console.log(`${mark} ${migration}  ${label}`)
  for (const row of failed) {
    console.log(`     falta ${row.table}.${row.column} — ${row.need} (${row.why})`)
    missing.push(migration)
  }
}

const pending = [...new Set(missing)]
if (pending.length === 0) {
  console.log("\nTudo aplicado. O código deste sprint tem onde escrever.\n")
} else {
  console.log(
    `\nPor aplicar: ${pending.join(", ")}\n\nCada uma é idempotente:\n` +
      pending.map((m) => `  supabase/migrations/${m}_*.sql`).join("\n") +
      "\n"
  )
  process.exitCode = 1
}
