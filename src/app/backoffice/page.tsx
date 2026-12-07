import { redirect } from "next/navigation"

import { getCarSessionState } from "@/lib/cars/session"
import { carHomePath } from "@/lib/cars/shared"

export const dynamic = "force-dynamic"

/** `/backoffice` leva à primeira área que a função vê, ou ao login. */
export default async function CarBackofficeIndex() {
  const state = await getCarSessionState()
  if (state.kind !== "ok") redirect("/backoffice/entrar")
  redirect(state.session.staff.mustChangePassword ? "/backoffice/password" : carHomePath(state.session.staff.role))
}
