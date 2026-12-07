import { notFound } from "next/navigation"

import { CarStorefrontForm } from "@/components/cars/module"
import { carsContext } from "@/lib/cars/access"
import { listCarVehicles, loadCarStorefront } from "@/lib/cars/data"
import { partnerHostPreview, partnerSiteUrl } from "@/lib/site-url"

export const dynamic = "force-dynamic"

/** CAR1-05 · a montra própria (opcional): `<nome>.weefly.africa`. */
export default async function CarsStorefrontPage() {
  const me = await carsContext()
  if (!me) notFound()
  const [storefront, vehicles] = await Promise.all([loadCarStorefront(me.partnerId), listCarVehicles(me.partnerId)])
  if (!storefront) notFound()
  const base = partnerSiteUrl({ slug: me.partnerSlug, isOperator: false })
  return (
    <CarStorefrontForm
      storefront={{
        enabled: storefront.enabled,
        commercialName: storefront.commercialName,
        logoUrl: storefront.logoUrl,
        coverUrl: storefront.coverUrl,
        colorPrimary: storefront.colorPrimary,
        about: storefront.about ?? "",
        phone: storefront.phone ?? "",
        whatsapp: storefront.whatsapp ?? "",
        email: storefront.email ?? "",
        openingHours: storefront.openingHours ?? "",
        customDomain: storefront.customDomain,
      }}
      address={partnerHostPreview(me.partnerSlug) ?? me.partnerSlug}
      publicUrl={`${base}/carros`}
      onStorefront={vehicles.filter((v) => v.onStorefront).length}
    />
  )
}
