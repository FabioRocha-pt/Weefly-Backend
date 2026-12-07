import Link from "next/link"
import { notFound } from "next/navigation"

import { boIdentity } from "@/lib/bo-access"
import { getBoI18n } from "@/i18n/bo-server"
import { carHostSuffix } from "@/lib/cars/company"
import { isCarsMaster } from "@/lib/cars/requests"
import { CarRequestForm } from "@/components/cars/admin"

/** Cars A1 · o Admin WeeFly regista diretamente, para qualquer país. */

export const dynamic = "force-dynamic"

export default async function AdminNewCarCompanyPage() {
  if (!isCarsMaster(await boIdentity())) notFound()
  const { t } = await getBoI18n()
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <Link href="/gestao/carros" className="text-sm text-slate-500 hover:text-slate-800">
          ← {t("bo.cars.common.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">{t("bo.cars.partner.register")}</h1>
        <p className="text-slate-500 mt-1">{t("bo.cars.admin.registerHint")}</p>
      </div>
      <CarRequestForm basePath="/gestao/carros/pedidos" hostSuffix={carHostSuffix()} />
    </div>
  )
}
