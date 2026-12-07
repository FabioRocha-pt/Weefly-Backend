import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { CarDetail, CarPublicShell } from "@/components/cars/public"
import { loadPublicCar } from "@/lib/cars/data"
import { getCarPublicI18n } from "@/lib/cars/i18n"
import { vehicleName } from "@/lib/cars/shared"
import { siteUrl } from "@/lib/site-url"

/** CAR1-06 · a página de um carro em `/carros`, com o nome da empresa e o contacto dela (D-2). */

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const car = await loadPublicCar(params.id)
  if (!car) return {}
  const title = `${vehicleName(car)} · ${car.partnerName}`
  return { title, openGraph: { title, images: car.photos.slice(0, 1) } }
}

export default async function WeeflyCarPage({ params }: { params: { id: string } }) {
  const car = await loadPublicCar(params.id)
  if (!car) notFound()
  const { t, locale } = getCarPublicI18n()
  return (
    <CarPublicShell brand={{ name: t("bo.cars.public.weeflyTitle"), logoUrl: null, color: "#0F172A", isTest: false, home: "/carros" }} locale={locale} t={t}>
      <CarDetail car={car} t={t} locale={locale} back="/carros" shareUrl={`${siteUrl()}/carros/${car.id}`} showCompany />
    </CarPublicShell>
  )
}
