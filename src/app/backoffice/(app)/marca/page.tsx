import { getCarI18n } from "@/lib/cars/i18n"
import { requireCarArea } from "@/lib/cars/session"
import { CarBrandForm } from "@/components/cars/backoffice-brand"

export const dynamic = "force-dynamic"

/** Cars A3 · a marca da empresa, com pré-visualização e aviso de contraste fraco. */
export default async function CarBrandPage() {
  const { company, canEdit } = await requireCarArea("brand")
  const { t } = getCarI18n(company)
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t("bo.cars.nav.brand")}</h1>
        <p className="text-sm text-slate-500">{t(canEdit ? "bo.cars.brand.subtitle" : "bo.cars.common.readOnly")}</p>
      </div>
      <CarBrandForm company={company} canEdit={canEdit} />
    </div>
  )
}
