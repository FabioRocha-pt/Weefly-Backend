import Link from "next/link"
import { notFound } from "next/navigation"

import { LocalPartnerDecision } from "@/components/cars/local-partners"
import { LocalPartnerDetail } from "@/components/cars/local-partner-detail"
import { getBoI18n } from "@/i18n/bo-server"
import { weeflyAdmin } from "@/lib/cars/access"
import { loadLocalPartnerRequest } from "@/lib/cars/local-partners"
import { partnerHostPreview } from "@/lib/site-url"
import { toSubdomain } from "@/lib/subdomain"

export const dynamic = "force-dynamic"

/** CAR1-00 · o pedido, visto pelo Admin WeeFly: Aprovar (com os produtos), Recusar com motivo, Pedir mais dados. */
export default async function AdminLocalPartnerPage({ params }: { params: { id: string } }) {
  if (!(await weeflyAdmin())) notFound()
  const request = await loadLocalPartnerRequest(params.id, { kind: "all" })
  if (!request) notFound()
  const { t } = await getBoI18n()
  const open = request.status === "pending" || request.status === "more_data"
  const suffix = (partnerHostPreview("") ?? "").replace("…", "")
  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header>
        <Link href="/gestao/parceiros-locais" className="text-sm font-semibold text-orange-700">← {t("bo.localPartners.title")}</Link>
        <h1 className="text-2xl font-bold text-slate-900 break-words">{request.commercialName}</h1>
      </header>
      {open && <LocalPartnerDecision requestId={request.id} proposedSlug={toSubdomain(request.commercialName)} hostSuffix={suffix} requested={request.products} />}
      {request.partnerId && (
        <Link href={`/gestao/parceiros-locais/empresa/${request.partnerId}`} className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800">
          {t("bo.localPartners.detail.openCompany")}
        </Link>
      )}
      <LocalPartnerDetail request={request} showCreator />
    </div>
  )
}
