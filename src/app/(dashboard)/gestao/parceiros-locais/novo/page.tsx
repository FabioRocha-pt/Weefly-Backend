import { notFound } from "next/navigation"

import { LocalPartnerForm } from "@/components/cars/local-partners"
import { getBoI18n } from "@/i18n/bo-server"
import { weeflyAdmin } from "@/lib/cars/access"

export const dynamic = "force-dynamic"

/** CAR1-00 · "Criar parceiro", pelo Admin WeeFly: escolhe o país. Fica Pendente até ele próprio aprovar. */
export default async function AdminNewLocalPartnerPage() {
  if (!(await weeflyAdmin())) notFound()
  const { t } = await getBoI18n()
  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{t("bo.localPartners.create")}</h1>
        <p className="text-sm text-slate-600">{t("bo.localPartners.createIntroAdmin")}</p>
      </header>
      <LocalPartnerForm
        initial={{ country: "CV", commercialName: "", legalName: "", nif: "", city: "", address: "", contactName: "", contactEmail: "", contactPhone: "", notes: "" }}
        fixedCountry={null}
        backHref="/gestao/parceiros-locais"
        detailHref="/gestao/parceiros-locais"
      />
    </div>
  )
}
