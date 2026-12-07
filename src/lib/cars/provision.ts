/**
 * WeeFly Pro Cars · A2/A5 · as contas da equipa e a password temporária.
 *
 * "Password temporária gerada pelo sistema, diferente por pessoa, válida 72
 * horas, entregue por canal seguro."
 *
 * A conta é criada pela service role com `app_metadata.weefly_account =
 * car_staff`: é esse sinal (que só a service role escreve) que a mantém fora
 * de Admin → Contas (0049) e que diz que a password dela pode ser reposta por
 * aqui. A password é mostrada uma única vez a quem convidou, para a entregar
 * por um canal à escolha; o email do convite leva só o endereço. Quem já tem
 * conta WeeFly (noutra empresa ou no WeeFly Pro) entra com a password que já
 * tem, e essa nunca é tocada.
 *
 * SÓ SERVIDOR.
 */

import { randomInt } from "crypto"

import { createAdminClient } from "@/utils/supabase/admin"
import { TEMP_PASSWORD_HOURS } from "@/lib/cars/shared"

type Admin = NonNullable<ReturnType<typeof createAdminClient>>

/* Sem 0/O, 1/l/I: a password é ditada ou copiada à mão. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"

export function tempPassword(): string {
  let out = ""
  for (let i = 0; i < 14; i += 1) {
    if (i === 4 || i === 9) out += "-"
    else out += ALPHABET[randomInt(ALPHABET.length)]
  }
  return out
}

export function tempPasswordExpiry(): string {
  return new Date(Date.now() + TEMP_PASSWORD_HOURS * 3600 * 1000).toISOString()
}

export type StaffUser =
  | { ok: true; userId: string; password: string | null; expiresAt: string | null }
  | { ok: false; reason: string }

async function findUser(admin: Admin, email: string): Promise<{ userId: string; kind: string } | null> {
  const { data, error } = await admin.rpc("car_user_by_email", { p_email: email })
  if (error) {
    console.error("[cars] procurar conta falhou:", error.message)
    return null
  }
  const row = (Array.isArray(data) ? data[0] : data) as { user_id?: string; account_kind?: string } | null
  return row?.user_id ? { userId: row.user_id, kind: row.account_kind ?? "" } : null
}

/**
 * A conta de alguém da equipa: a que já existe, ou uma nova com password
 * temporária. `password` só vem quando a conta foi criada agora.
 */
export async function ensureStaffUser(admin: Admin, input: { email: string; name: string }): Promise<StaffUser> {
  const email = input.email.trim().toLowerCase()
  const existing = await findUser(admin, email)
  if (existing) return { ok: true, userId: existing.userId, password: null, expiresAt: null }

  const password = tempPassword()
  const [first, ...rest] = input.name.trim().split(/\s+/)
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    /* `profiles` (o trigger antigo de `auth.users`) exige nome e apelido. */
    user_metadata: { first_name: first ?? "", last_name: rest.join(" ") },
    app_metadata: { weefly_account: "car_staff" },
  })
  if (error || !data.user) {
    console.error("[cars] criar conta falhou:", error?.message)
    return { ok: false, reason: error?.message ?? "createUser" }
  }
  return { ok: true, userId: data.user.id, password, expiresAt: tempPasswordExpiry() }
}

/**
 * Uma password temporária nova (o prazo passou, ou a pessoa esqueceu-se).
 * Só para contas criadas como equipa de uma empresa de carros: a password de
 * uma conta do WeeFly Pro não se repõe por aqui.
 */
export async function resetStaffPassword(admin: Admin, userId: string): Promise<StaffUser> {
  const { data, error } = await admin.auth.admin.getUserById(userId)
  if (error || !data.user) return { ok: false, reason: "no_user" }
  if ((data.user.app_metadata as Record<string, unknown> | undefined)?.weefly_account !== "car_staff") {
    return { ok: false, reason: "foreign_account" }
  }
  const password = tempPassword()
  const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password })
  if (updateError) return { ok: false, reason: updateError.message }
  return { ok: true, userId, password, expiresAt: tempPasswordExpiry() }
}
