import { redirect } from "next/navigation"

import { getCarI18n } from "@/lib/cars/i18n"
import { getCarSessionState } from "@/lib/cars/session"
import { carHomePath } from "@/lib/cars/shared"
import { CarLocaleSwitch, CarLoginForm, CarSignOutButton } from "@/components/cars/backoffice"

/**
 * Cars A4 · o login do backoffice, com a marca da empresa (A-T4). Uma conta
 * que não é da equipa desta empresa não entra, mesmo com a password certa.
 */

export const dynamic = "force-dynamic"

export default async function CarLoginPage() {
  const state = await getCarSessionState()
  if (state.kind === "no_company") redirect("/")
  if (state.kind === "ok") {
    redirect(state.session.staff.mustChangePassword ? "/backoffice/password" : carHomePath(state.session.staff.role))
  }
  const { company } = state
  const { t } = getCarI18n(company)

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-6 px-4 py-8">
      <div className="flex justify-end">
        <CarLocaleSwitch />
      </div>
      <div className="space-y-3 text-center">
        {company.logoUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={company.logoUrl} alt={company.commercialName} className="mx-auto h-16 w-auto max-w-[220px] object-contain" />
        ) : (
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-bold bg-[var(--car-primary)] text-[var(--car-on-primary)]">
            {company.commercialName.slice(0, 1).toUpperCase()}
          </span>
        )}
        <h1 className="text-xl font-bold">{company.commercialName}</h1>
        <p className="text-sm text-slate-500">{t("bo.cars.login.title")}</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        {state.kind === "suspended" ? (
          <p className="text-sm text-red-700" role="alert">
            {t("bo.cars.login.suspended")}
          </p>
        ) : state.kind === "not_staff" ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-700" role="alert">
              {t("bo.cars.login.notStaff")}
            </p>
            <CarSignOutButton />
          </div>
        ) : (
          <CarLoginForm />
        )}
      </div>
      {company.poweredByWeefly && <p className="text-center text-xs text-slate-400">Powered by WeeFly</p>}
    </main>
  )
}
