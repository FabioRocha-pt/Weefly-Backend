import { carCompanyUrl } from "@/lib/cars/company"
import { getCarI18n } from "@/lib/cars/i18n"
import { requireCarArea } from "@/lib/cars/session"
import { CarProfileForm } from "@/components/cars/backoffice-brand"

export const dynamic = "force-dynamic"

/** Cars A4 · o perfil da empresa: os dados do registo e o responsável. */
export default async function CarCompanyProfilePage() {
  const { company, canEdit } = await requireCarArea("company")
  const { t } = getCarI18n(company)
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t("bo.cars.nav.company")}</h1>
        <p className="text-sm text-slate-500">{t(canEdit ? "bo.cars.profile.subtitle" : "bo.cars.common.readOnly")}</p>
      </div>
      <CarProfileForm
        company={company}
        canEdit={canEdit}
        planLabel={t(`bo.cars.plan.${company.plan ?? "none"}`)}
        hostLabel={carCompanyUrl(company.slug).replace(/^https?:\/\//, "") || company.slug}
      />
    </div>
  )
}
