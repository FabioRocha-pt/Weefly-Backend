import type { Metadata } from "next"
import { headers } from "next/headers"
import { notFound } from "next/navigation"

import { CarDetail, CarPublicShell } from "@/components/cars/public"
import { hostCarStorefront, loadPublicCar } from "@/lib/cars/data"
import { getCarPublicI18n } from "@/lib/cars/i18n"
import { vehicleName } from "@/lib/cars/shared"

/** CAR1-05 · a página de um carro na montra da empresa. Partilha no WhatsApp com foto e nome. */

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const storefront = await hostCarStorefront()
  const car = storefront ? await loadPublicCar(params.id, storefront.partnerId) : null
  if (!storefront || !car) return {}
  const title = `${vehicleName(car)} · ${storefront.commercialName}`
  return {
    title,
    openGraph: { title, images: car.photos.slice(0, 1) },
    ...(storefront.isTest ? { robots: { index: false, follow: false } } : {}),
  }
}

export default async function CarStorefrontCarPage({ params }: { params: { id: string } }) {
  const storefront = await hostCarStorefront()
  if (!storefront) notFound()
  const car = await loadPublicCar(params.id, storefront.partnerId)
  if (!car) notFound()
  const { t, locale } = getCarPublicI18n()
  const h = headers()
  const host = h.get("x-forwarded-host") || h.get("host") || ""
  const proto = h.get("x-forwarded-proto") || "https"
  return (
    <CarPublicShell
      brand={{ name: storefront.commercialName, logoUrl: storefront.logoUrl, color: storefront.colorPrimary, isTest: storefront.isTest, home: "/carros" }}
      locale={locale}
      t={t}
    >
      <CarDetail car={car} t={t} locale={locale} back="/carros" shareUrl={`${proto}://${host}/carros/${car.id}`} showCompany={false} />
    </CarPublicShell>
  )
}
