import { getCarI18n } from "@/lib/cars/i18n"
import { requireCarArea } from "@/lib/cars/session"

export const dynamic = "force-dynamic"

/** Cars A11 · os clientes chegam com o WeeFly ID, na parte 3 da Fase A. */
export default async function CarCustomersPage() {
  const { company } = await requireCarArea("customers")
  const { t } = getCarI18n(company)
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-bold">{t("bo.cars.nav.customers")}</h1>
      <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">{t("bo.cars.soon.customers")}</p>
    </div>
  )
}
