import { notFound, redirect } from "next/navigation"
import { Car } from "lucide-react"

import { SectionPlaceholder } from "@/components/dashboard/section-placeholder"
import { agentMenuState, getProAccount } from "@/lib/pro-account"
import { getBoI18n } from "@/i18n/bo-server"

/**
 * CAR1-02 · com o produto Carros ligado, o menu abre o módulo; os outros
 * continuam a ver "Brevemente"; desligado para a empresa, não existe.
 */
export default async function CarsHomePage() {
  const account = await getProAccount()
  if (!account) redirect("/login")
  const state = agentMenuState(account, "cars")
  if (state === "hidden") notFound()
  if (state === "open") redirect("/agente/carros/frota")
  const { t } = await getBoI18n()
  return (
    <SectionPlaceholder
      icon={<Car className="w-8 h-8 text-slate-400" />}
      title={`${t("pro.menu.cars")} · ${t("pro.soon")}`}
      description={t("pro.menuSoonBody")}
    />
  )
}
