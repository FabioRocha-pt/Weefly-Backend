/**
 * WeeFly Pro Cars · Fase 1 · quem pode o quê.
 *
 * "Uma empresa de carros é um agente com o produto Carros ligado. Mesmo login,
 * mesmo backoffice." Não há sessão nem equipa próprias: a conta é a do WeeFly
 * Pro, e o módulo abre quando o menu Carros está `open` para ela
 * (`agentMenuState`): produto ligado na empresa, não estreitado na pessoa.
 *
 * SÓ SERVIDOR.
 */

import { cache } from "react"

import { createAdminClient } from "@/utils/supabase/admin"
import { boIdentity, type BoIdentity } from "@/lib/bo-access"
import { agentMenuState, getProAccount, type ProAccount } from "@/lib/pro-account"

export interface CarsContext {
  partnerId: string
  partnerSlug: string
  partnerName: string
  email: string
}

/** A empresa de carros da sessão; nulo se o módulo Carros não está aberto para esta conta. */
export const carsContext = cache(async (): Promise<CarsContext | null> => {
  const account = await getProAccount()
  if (!account || account.status !== "approved" || !account.partner) return null
  if (account.profile && !account.profile.backoffice) return null
  if (agentMenuState(account, "cars") !== "open") return null
  return {
    partnerId: account.partner.id,
    partnerSlug: account.partner.slug,
    partnerName: account.partner.name,
    email: account.email,
  }
})

/** O Admin WeeFly Global: o único que aprova parceiros e liga produtos. */
export function isWeeflyAdmin(identity: BoIdentity | null): identity is BoIdentity {
  return Boolean(identity?.profile && identity.profile.crossPartner && identity.profile.manageUsers === "all")
}

export async function weeflyAdmin(): Promise<BoIdentity | null> {
  const identity = await boIdentity()
  return isWeeflyAdmin(identity) ? identity : null
}

/**
 * CAR1-00 · o agente de país: uma empresa que vende, que não é a WeeFly Global
 * e que não é ela própria um parceiro local (criado a partir de um pedido).
 */
export const localPartnerRegistrar = cache(async (account: ProAccount | null): Promise<boolean> => {
  if (!account || account.status !== "approved" || !account.partner) return false
  /* Só o administrador da empresa recolhe os dados de abertura e pede o
     acesso ao Admin WeeFly (decisão do Ivandro de 8 dez). */
  if (!account.profile || !account.profile.backoffice) return false
  if (account.profile.manageUsers === "none") return false
  if (account.partner.isOperator || !account.partner.sellEnabled) return false
  const admin = createAdminClient()
  if (!admin) return false
  const { data, error } = await admin
    .from("local_partner_requests")
    .select("id")
    .eq("partner_id", account.partner.id)
    .limit(1)
  /* Sem a 0049 a tabela não existe: o menu não aparece. */
  if (error) return false
  return (data ?? []).length === 0
})
