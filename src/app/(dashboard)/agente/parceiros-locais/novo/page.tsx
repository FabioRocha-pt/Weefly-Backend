import { notFound } from "next/navigation"

import { LocalPartnerForm } from "@/components/cars/local-partners"
import { getBoI18n } from "@/i18n/bo-server"
import { localPartnerRegistrar } from "@/lib/cars/access"
import { getProAccount } from "@/lib/pro-account"
import { createAdminClient } from "@/utils/supabase/admin"

export const dynamic = "force-dynamic"

/** CAR1-00 · "Criar parceiro", pelo agente de país. O pedido fica Pendente até o Admin WeeFly decidir. */
export default async function AgentNewLocalPartnerPage() {
  const account = await getProAccount()
  if (!account?.partner || !(await localPartnerRegistrar(account))) notFound()
  const { t } = await getBoI18n()
  const admin = createAdminClient()
  const { data } = admin ? await admin.from("partners").select("country").eq("id", account.partner.id).maybeSingle() : { data: null }
  const country = ((data as { country: string | null } | null)?.country ?? "").toUpperCase()
  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{t("bo.localPartners.create")}</h1>
        <p className="text-sm text-slate-600">{t("bo.localPartners.createIntro")}</p>
      </header>
      <LocalPartnerForm
        initial={{ country, commercialName: "", legalName: "", nif: "", city: "", address: "", contactName: "", contactEmail: "", contactPhone: "", notes: "" }}
        fixedCountry={/^[A-Z]{2}$/.test(country) ? country : null}
        backHref="/agente/parceiros-locais"
        detailHref="/agente/parceiros-locais"
      />
    </div>
  )
}
