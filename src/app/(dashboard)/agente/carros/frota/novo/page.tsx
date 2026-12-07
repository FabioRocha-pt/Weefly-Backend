import { notFound, redirect } from "next/navigation"

import { CarVehicleForm } from "@/components/cars/module"
import { carsContext } from "@/lib/cars/access"
import { listCarShops } from "@/lib/cars/data"
import { getBoI18n } from "@/i18n/bo-server"

export const dynamic = "force-dynamic"

/** CAR1-04 · um carro novo. Precisa de uma loja: "cada carro pertence a uma loja". */
export default async function CarsNewVehiclePage() {
  const me = await carsContext()
  if (!me) notFound()
  const shops = await listCarShops(me.partnerId)
  if (shops.length === 0) redirect("/agente/carros/lojas")
  const { t } = await getBoI18n()
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-slate-900">{t("bo.cars.fleet.add")}</h2>
      <p className="text-sm text-slate-600">{t("bo.cars.fleet.newHint")}</p>
      <CarVehicleForm vehicle={null} shops={shops} />
    </div>
  )
}
