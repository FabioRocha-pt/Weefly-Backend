import { notFound } from "next/navigation"

import { CarShops } from "@/components/cars/module"
import { carsContext } from "@/lib/cars/access"
import { listCarShops } from "@/lib/cars/data"

export const dynamic = "force-dynamic"

/** CAR1-03 · as lojas. */
export default async function CarsShopsPage() {
  const me = await carsContext()
  if (!me) notFound()
  return <CarShops shops={await listCarShops(me.partnerId)} />
}
