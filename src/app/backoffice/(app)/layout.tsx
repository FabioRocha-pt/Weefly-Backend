import { redirect } from "next/navigation"

import { getCarI18n } from "@/lib/cars/i18n"
import { getCarSessionState } from "@/lib/cars/session"
import { CAR_AREAS, carCanView } from "@/lib/cars/shared"
import { CarBoHeader } from "@/components/cars/backoffice"

/**
 * Cars A4 · a moldura do backoffice: Frota · Lojas · Equipa · Clientes ·
 * Marca · Perfil da empresa, só com as áreas que a função vê (A5).
 */

export const dynamic = "force-dynamic"

export default async function CarAppLayout({ children }: { children: React.ReactNode }) {
  const state = await getCarSessionState()
  if (state.kind !== "ok") redirect("/backoffice/entrar")
  const { company, staff } = state.session
  if (staff.mustChangePassword) redirect("/backoffice/password")
  const { t } = getCarI18n(company)

  return (
    <>
      <CarBoHeader
        companyName={company.commercialName}
        logoUrl={company.logoUrl}
        userName={staff.name}
        roleLabel={t(`bo.cars.roles.${staff.role}`)}
        areas={CAR_AREAS.filter((area) => carCanView(staff.role, area))}
      />
      {company.isDemo && (
        <p className="bg-amber-100 px-3 py-2 text-center text-xs font-semibold text-amber-900">{t("bo.cars.common.demo")}</p>
      )}
      <main className="mx-auto w-full max-w-5xl px-3 py-5 sm:py-8">{children}</main>
      {company.poweredByWeefly && <p className="pb-6 text-center text-xs text-slate-400">Powered by WeeFly</p>}
    </>
  )
}
