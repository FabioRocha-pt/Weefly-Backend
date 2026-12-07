import { listCarShops } from "@/lib/cars/company"
import { getCarI18n } from "@/lib/cars/i18n"
import { requireCarArea } from "@/lib/cars/session"
import { CarShops } from "@/components/cars/backoffice"

export const dynamic = "force-dynamic"

/** Cars A6 · as lojas: nome, morada, ilha ou região, telefone, horário, aeroporto. */
export default async function CarShopsPage() {
  const { company, staff, canEdit } = await requireCarArea("shops")
  const { t } = getCarI18n(company)
  const shops = await listCarShops(company.id)
  const limited = staff.role !== "admin" && staff.shopIds.length > 0
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t("bo.cars.nav.shops")}</h1>
        <p className="text-sm text-slate-500">{t(canEdit ? "bo.cars.shops.subtitle" : "bo.cars.common.readOnly")}</p>
      </div>
      <CarShops shops={shops} canEdit={canEdit} canCreate={!limited} ownShopIds={limited ? staff.shopIds : []} />
    </div>
  )
}
