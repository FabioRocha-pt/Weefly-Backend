import { listCarAudit, listCarShops, listCarStaff } from "@/lib/cars/company"
import { getCarI18n } from "@/lib/cars/i18n"
import { requireCarArea } from "@/lib/cars/session"
import { CarTeam } from "@/components/cars/backoffice"

export const dynamic = "force-dynamic"

/** Cars A5 · a equipa: quatro funções, convite com password temporária, limitar a lojas, desativar, auditoria. */
export default async function CarTeamPage() {
  const { company, staff, canEdit } = await requireCarArea("team")
  const { t } = getCarI18n(company)
  const [team, shops, audit] = await Promise.all([
    listCarStaff(company.id),
    listCarShops(company.id),
    /* A auditoria é do Administrador (a mesma regra do RLS). */
    staff.role === "admin" ? listCarAudit(company.id, 40) : Promise.resolve([]),
  ])
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t("bo.cars.nav.team")}</h1>
        <p className="text-sm text-slate-500">{t(canEdit ? "bo.cars.team.subtitle" : "bo.cars.common.readOnly")}</p>
      </div>
      <CarTeam staff={team} shops={shops} canEdit={canEdit} selfId={staff.id} audit={audit} />
    </div>
  )
}
