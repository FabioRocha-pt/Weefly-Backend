import Link from "next/link"
import { redirect } from "next/navigation"

import { getCarI18n } from "@/lib/cars/i18n"
import { getCarSessionState } from "@/lib/cars/session"
import { carHomePath } from "@/lib/cars/shared"
import { CarPasswordForm } from "@/components/cars/backoffice"

/**
 * Cars A2/A-T4 · trocar a password. No primeiro login (password temporária) é
 * obrigatório: nenhuma outra página do backoffice abre antes disto.
 */

export const dynamic = "force-dynamic"

export default async function CarPasswordPage() {
  const state = await getCarSessionState()
  if (state.kind !== "ok") redirect("/backoffice/entrar")
  const { company, staff } = state.session
  const { t } = getCarI18n(company)
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-6 px-4 py-8">
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-bold">{t("bo.cars.password.title")}</h1>
        <p className="text-sm text-slate-500">{company.commercialName}</p>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <CarPasswordForm forced={staff.mustChangePassword} />
      </div>
      {!staff.mustChangePassword && (
        <Link href={carHomePath(staff.role)} className="text-center text-sm text-slate-500 underline">
          {t("bo.cars.common.back")}
        </Link>
      )}
    </main>
  )
}
