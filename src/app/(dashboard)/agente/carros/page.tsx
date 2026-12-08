import { notFound, redirect } from "next/navigation"
import { Car } from "lucide-react"

import { SectionPlaceholder } from "@/components/dashboard/section-placeholder"
import { ServiceAccessRequest } from "@/components/dashboard/service-access-request"
import { agentMenuState, getProAccount } from "@/lib/pro-account"
import { getBoI18n } from "@/i18n/bo-server"

/**
 * CAR1-02 · com o produto Carros ligado, o menu abre o módulo. Sem o serviço
 * aberto, a empresa vê como pedir acesso (decisão do Ivandro de 8 dez).
 * Desligado para a pessoa, não existe.
 */
export default async function CarsHomePage() {
  const account = await getProAccount()
  if (!account) redirect("/login")
  const state = agentMenuState(account, "cars")
  if (state === "hidden") notFound()
  if (state === "open") redirect("/agente/carros/frota")
  const { t } = await getBoI18n()
  if (state === "request") return <ServiceAccessRequest menu="cars" account={account} t={t} />
  return (
    <SectionPlaceholder
      icon={<Car className="w-8 h-8 text-slate-400" />}
      title={`${t("pro.menu.cars")} · ${t("pro.soon")}`}
      description={t("pro.menuSoonBody")}
    />
  )
}
