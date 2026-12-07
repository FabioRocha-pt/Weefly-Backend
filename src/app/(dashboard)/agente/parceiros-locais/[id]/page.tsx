import Link from "next/link"
import { notFound } from "next/navigation"

import { LocalPartnerForm } from "@/components/cars/local-partners"
import { LocalPartnerDetail } from "@/components/cars/local-partner-detail"
import { getBoI18n } from "@/i18n/bo-server"
import { localPartnerRegistrar } from "@/lib/cars/access"
import { loadLocalPartnerRequest } from "@/lib/cars/local-partners"
import { getProAccount } from "@/lib/pro-account"

export const dynamic = "force-dynamic"

/** CAR1-00 · o pedido, visto por quem o fez: o estado, o motivo, e completar quando o Admin pede mais dados. */
export default async function AgentLocalPartnerPage({ params }: { params: { id: string } }) {
  const account = await getProAccount()
  if (!account?.partner || !(await localPartnerRegistrar(account))) notFound()
  const request = await loadLocalPartnerRequest(params.id, { kind: "partner", partnerId: account.partner.id })
  if (!request) notFound()
  const { t } = await getBoI18n()
  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header>
        <Link href="/agente/parceiros-locais" className="text-sm font-semibold text-orange-700">← {t("bo.localPartners.title")}</Link>
        <h1 className="text-2xl font-bold text-slate-900 break-words">{request.commercialName}</h1>
      </header>
      <LocalPartnerDetail request={request} showCreator={false} />
      {request.status === "more_data" && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">{t("bo.localPartners.detail.complete")}</h2>
          <LocalPartnerForm
            initial={{
              id: request.id,
              country: request.country,
              commercialName: request.commercialName,
              legalName: request.legalName,
              nif: request.nif,
              city: request.city,
              address: request.address,
              contactName: request.contactName,
              contactEmail: request.contactEmail,
              contactPhone: request.contactPhone,
              notes: request.notes ?? "",
            }}
            fixedCountry={request.country}
            backHref="/agente/parceiros-locais"
            detailHref="/agente/parceiros-locais"
          />
        </section>
      )}
    </div>
  )
}
