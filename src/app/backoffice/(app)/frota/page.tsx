import { getCarI18n } from "@/lib/cars/i18n"
import { requireCarArea } from "@/lib/cars/session"

export const dynamic = "force-dynamic"

/** Cars A7 · a frota chega na parte 2 da Fase A; o menu e as permissões já estão no sítio. */
export default async function CarFleetPage() {
  const { company } = await requireCarArea("fleet")
  const { t } = getCarI18n(company)
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-bold">{t("bo.cars.nav.fleet")}</h1>
      <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">{t("bo.cars.soon.fleet")}</p>
    </div>
  )
}
