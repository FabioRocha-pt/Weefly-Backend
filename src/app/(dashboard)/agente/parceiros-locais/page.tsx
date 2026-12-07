import Link from "next/link"
import { notFound } from "next/navigation"

import { LocalPartnerStatusPill } from "@/components/cars/local-partners"
import { boDateTime } from "@/components/cars/local-partner-detail"
import { getBoI18n } from "@/i18n/bo-server"
import { localPartnerRegistrar } from "@/lib/cars/access"
import { listLocalPartnerRequests } from "@/lib/cars/local-partners"
import { getProAccount } from "@/lib/pro-account"

export const dynamic = "force-dynamic"

/**
 * CAR1-00 · "Parceiros locais", para o agente de país: a lista dos pedidos que
 * fez e o estado de cada um. Não entra no backoffice do parceiro.
 */
export default async function AgentLocalPartnersPage() {
  const account = await getProAccount()
  if (!account?.partner || !(await localPartnerRegistrar(account))) notFound()
  const [{ t }, when, requests] = await Promise.all([
    getBoI18n(),
    boDateTime(),
    listLocalPartnerRequests({ kind: "partner", partnerId: account.partner.id }),
  ])
  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t("bo.localPartners.title")}</h1>
          <p className="text-sm text-slate-600">{t("bo.localPartners.agentIntro")}</p>
        </div>
        <Link href="/agente/parceiros-locais/novo" className="inline-flex min-h-[44px] items-center rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700">
          {t("bo.localPartners.create")}
        </Link>
      </header>
      {requests.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{t("bo.localPartners.empty")}</p>
      ) : (
        <ul className="space-y-3">
          {requests.map((r) => (
            <li key={r.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/agente/parceiros-locais/${r.id}`} className="font-semibold text-slate-900 hover:underline break-words">{r.commercialName}</Link>
                  <p className="text-sm text-slate-600">{r.city} · {r.products.map((p) => t(`bo.localPartners.product.${p}`)).join(", ")} · {when(r.createdAt)}</p>
                </div>
                <LocalPartnerStatusPill status={r.status} />
              </div>
              {(r.status === "rejected" || r.status === "more_data") && r.decisionNote && (
                <p className="mt-2 text-sm text-slate-700">
                  <span className="font-semibold">{t(r.status === "rejected" ? "bo.localPartners.detail.rejectedReason" : "bo.localPartners.detail.moreDataAsked")}</span> {r.decisionNote}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
