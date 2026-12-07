import { notFound } from "next/navigation"

import { CarVehicleDocuments, CarVehicleForm, CarVehiclePhotos } from "@/components/cars/module"
import { carsContext } from "@/lib/cars/access"
import { listCarShops, loadCarVehicle } from "@/lib/cars/data"
import { publicGaps, vehicleName } from "@/lib/cars/shared"
import { getBoI18n } from "@/i18n/bo-server"

export const dynamic = "force-dynamic"

/** CAR1-04 · a ficha de um carro: fotos, documentos e dados. */
export default async function CarsVehiclePage({ params }: { params: { id: string } }) {
  const me = await carsContext()
  if (!me) notFound()
  const [vehicle, shops] = await Promise.all([loadCarVehicle(me.partnerId, params.id), listCarShops(me.partnerId)])
  if (!vehicle) notFound()
  const { t } = await getBoI18n()
  const gaps = publicGaps(vehicle)
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          {vehicleName(vehicle)} · {vehicle.year} · <span className="font-mono">{vehicle.plate}</span>
        </h2>
        {gaps.length === 0 ? (
          <p className="text-sm font-semibold text-emerald-700" data-public="yes">{t("bo.cars.fleet.isPublic")}</p>
        ) : (
          <p className="text-sm font-semibold text-red-700" data-public="no">
            {t("bo.cars.fleet.notPublic")}: {gaps.map((g) => t(`bo.cars.fleet.gap.${g}`)).join(", ")}
          </p>
        )}
      </div>
      <CarVehiclePhotos vehicle={vehicle} />
      <CarVehicleDocuments vehicle={vehicle} />
      <CarVehicleForm vehicle={vehicle} shops={shops} />
    </div>
  )
}
