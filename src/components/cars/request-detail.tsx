import Link from "next/link"

import { LOCALE_TAGS } from "@/i18n/config"
import { getBoI18n } from "@/i18n/bo-server"
import { getBoTimeZone } from "@/lib/bo-timezone-server"
import { carCompanyUrl, carCompanyById, carHostSuffix } from "@/lib/cars/company"
import { listCarDocuments, listCarLog } from "@/lib/cars/requests"
import { CAR_DOC_REQUIRED, type CarRequest } from "@/lib/cars/shared"
import { toSubdomain } from "@/lib/subdomain"
import { CarDecision, CarDocuments, CarRequestForm } from "@/components/cars/admin"

/**
 * WeeFly Pro Cars · A1/A2 · a ficha de um registo: estado, dados, documentos,
 * e o que foi acontecendo. O Admin WeeFly vê também a decisão; quem registou
 * vê tudo em leitura depois de decidido.
 */

export const STATUS_TONE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  more_docs: "bg-sky-100 text-sky-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-700",
}

export async function CarRequestDetail({
  request,
  master,
  basePath,
  backHref,
}: {
  request: CarRequest
  master: boolean
  basePath: string
  backHref: string
}) {
  const { t, locale } = await getBoI18n()
  const timeZone = await getBoTimeZone()
  const date = new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeStyle: "short", timeZone })
  const [documents, log, company] = await Promise.all([
    listCarDocuments(request.id),
    listCarLog({ requestId: request.id }),
    request.companyId ? carCompanyById(request.companyId) : Promise.resolve(null),
  ])
  const open = request.status === "pending" || request.status === "more_docs"
  const have = new Set(documents.map((d) => d.kind))
  const missingDocs = CAR_DOC_REQUIRED.filter((k) => !have.has(k)).length
  const hostSuffix = carHostSuffix()

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <Link href={backHref} className="text-sm text-slate-500 hover:text-slate-800">
          ← {t("bo.cars.common.back")}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-900">{request.commercialName}</h1>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[request.status]}`}>
            {t(`bo.cars.status.${request.status}`)}
          </span>
        </div>
        <p className="text-sm text-slate-500 mt-1">
          {t("bo.cars.detail.registeredBy", {
            who: request.registeredByPartnerName ?? request.registeredByEmail,
            date: date.format(new Date(request.createdAt)),
          })}
        </p>
      </div>

      {request.decisionNote && (request.status === "rejected" || request.status === "more_docs") && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 whitespace-pre-line" role="status">
          <strong>{t(request.status === "rejected" ? "bo.cars.detail.rejectedBecause" : "bo.cars.detail.missing")}</strong>{" "}
          {request.decisionNote}
        </p>
      )}

      {company && (
        <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900" role="status">
          {t("bo.cars.detail.approvedAt", { host: carCompanyUrl(company.slug).replace(/^https?:\/\//, "") || company.slug })}{" "}
          {master && (
            <Link className="font-semibold underline" href={`/gestao/carros/empresas/${company.id}`}>
              {t("bo.cars.detail.openCompany")}
            </Link>
          )}
        </p>
      )}

      {master && open && (
        <CarDecision
          requestId={request.id}
          status={request.status as "pending" | "more_docs"}
          suggestedSlug={request.desiredSlug || toSubdomain(request.commercialName)}
          hostSuffix={hostSuffix}
          missingDocs={missingDocs}
        />
      )}

      <CarDocuments requestId={request.id} documents={documents} open={open} canResubmit={request.status === "more_docs"} />

      <CarRequestForm requestId={request.id} initial={request} basePath={basePath} hostSuffix={hostSuffix} disabled={!open} />

      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">{t("bo.cars.detail.history")}</h2>
        <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
          {log.map((entry) => (
            <li key={entry.id} className="px-4 py-2">
              <span className="font-medium text-slate-900">{t(`bo.cars.log.${entry.action}`)}</span>
              <span className="text-slate-500">
                {" "}· {entry.actorEmail} · {date.format(new Date(entry.createdAt))}
              </span>
              {entry.note && <p className="text-slate-600 whitespace-pre-line">{entry.note}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
