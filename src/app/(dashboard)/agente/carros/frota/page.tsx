import { notFound } from "next/navigation"

import { CarFleet } from "@/components/cars/module"
import { carsContext } from "@/lib/cars/access"
import { listCarShops, listCarVehicles } from "@/lib/cars/data"

export const dynamic = "force-dynamic"

/** CAR1-04 · a frota, com filtro por loja, categoria e estado. */
export default async function CarsFleetPage() {
  const me = await carsContext()
  if (!me) notFound()
  const [vehicles, shops] = await Promise.all([listCarVehicles(me.partnerId), listCarShops(me.partnerId)])
  return <CarFleet vehicles={vehicles} shops={shops} />
}
