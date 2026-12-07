/**
 * WeeFly Pro Cars · A4/A5 · quem está no backoffice da empresa.
 *
 * A empresa vem do endereço (`<nome>.weefly.africa`), nunca de um parâmetro; a
 * pessoa vem da sessão do Supabase; a função vem de `car_staff`. As três têm
 * de bater: uma conta da equipa da empresa A, no endereço da empresa B, não é
 * ninguém.
 *
 * SÓ SERVIDOR.
 */

import { cache } from "react"
import { redirect } from "next/navigation"

import { createClient } from "@/utils/supabase/server"
import { createAdminClient } from "@/utils/supabase/admin"
import { CAR_STAFF_COLUMNS, carStaffFromRow, hostCarCompany } from "@/lib/cars/company"
import { carCanEdit, carCanView, carHomePath, type CarArea, type CarCompany, type CarStaffMember } from "@/lib/cars/shared"

export interface CarSession {
  company: CarCompany
  staff: CarStaffMember
  userId: string
  email: string
}

export type CarSessionState =
  | { kind: "ok"; session: CarSession }
  | { kind: "no_company" }
  | { kind: "suspended"; company: CarCompany }
  | { kind: "no_session"; company: CarCompany }
  | { kind: "not_staff"; company: CarCompany }

export const getCarSessionState = cache(async (): Promise<CarSessionState> => {
  const company = await hostCarCompany()
  if (!company) return { kind: "no_company" }
  if (company.status !== "active") return { kind: "suspended", company }

  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) return { kind: "no_session", company }

  const admin = createAdminClient()
  if (!admin) return { kind: "not_staff", company }
  const { data } = await admin
    .from("car_staff")
    .select(CAR_STAFF_COLUMNS)
    .eq("company_id", company.id)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!data || !(data as { active: boolean }).active) return { kind: "not_staff", company }

  return {
    kind: "ok",
    session: { company, staff: carStaffFromRow(data), userId: user.id, email: user.email.toLowerCase() },
  }
})

/** Para as server actions: a sessão, ou `null`. */
export async function carSession(): Promise<CarSession | null> {
  const state = await getCarSessionState()
  return state.kind === "ok" ? state.session : null
}

/** A password temporária passou das 72 horas sem ser trocada. */
export function tempPasswordExpired(staff: CarStaffMember): boolean {
  if (!staff.mustChangePassword || !staff.tempPasswordExpiresAt) return false
  return new Date(staff.tempPasswordExpiresAt).getTime() < Date.now()
}

/**
 * Para as páginas do backoffice: sem sessão vai ao login; com a password
 * temporária por trocar vai trocá-la (A-T4); sem direito a ver a área vai para
 * a primeira que pode ver.
 */
export async function requireCarArea(area: CarArea): Promise<CarSession & { canEdit: boolean }> {
  const state = await getCarSessionState()
  if (state.kind !== "ok") redirect("/backoffice/entrar")
  const { session } = state
  if (session.staff.mustChangePassword) redirect("/backoffice/password")
  if (!carCanView(session.staff.role, area)) redirect(carHomePath(session.staff.role))
  return { ...session, canEdit: carCanEdit(session.staff.role, area) }
}

/** Para as server actions que alteram uma área. */
export async function carEditor(area: CarArea): Promise<CarSession | null> {
  const session = await carSession()
  if (!session || session.staff.mustChangePassword) return null
  return carCanEdit(session.staff.role, area) ? session : null
}
