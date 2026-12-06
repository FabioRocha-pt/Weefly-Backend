import Link from "next/link"
import { notFound } from "next/navigation"

import { directIssueActor, listDirectIssues, type DirectListFilter } from "@/lib/direct-issue"
import { overdueDays } from "@/lib/direct-issue-shared"
import { formatAmount } from "@/lib/case-status"
import { LOCALE_TAGS } from "@/i18n/config"
import { getBoI18n } from "@/i18n/bo-server"
import { getBoTimeZone } from "@/lib/bo-timezone-server"
import { DirectIssueMarkPaid, NewDirectIssueButton } from "@/components/direct/direct-issue-actions"

/**
 * EMD-01 · EMD-07 · Emissão direta: a lista, os rascunhos e as "a receber".
 *
 * Só a WeeFly Global, e só quem tem a permissão: para todos os outros a
 * página não existe.
 */

export const dynamic = "force-dynamic"

const TABS: DirectListFilter[] = ["all", "receivable", "drafts", "voided"]

export default async function DirectIssuesPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>
}) {
  const actor = await directIssueActor()
  if (!actor) notFound()
  const { t, locale } = await getBoI18n()

  const wanted = Array.isArray(searchParams.tab) ? searchParams.tab[0] : searchParams.tab
  const tab = TABS.includes(wanted as DirectListFilter) ? (wanted as DirectListFilter) : "all"
  const [rows, receivable] = await Promise.all([
    listDirectIssues(actor, tab),
    tab === "receivable" ? Promise.resolve(null) : listDirectIssues(actor, "receivable"),
  ])
  const receivableRows = receivable ?? rows

  const timeZone = await getBoTimeZone()
  const date = new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeZone })
  const day = (iso: string) =>
    new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`))
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date())
  const overdueCount = receivableRows.filter((r) => overdueDays(r.expectedDate, today) > 0).length

  const total = (r: (typeof rows)[number]) => (r.price ?? 0) + r.serviceFee
  const money = (minor: number | null, currency: string | null) =>
    minor == null ? "—" : formatAmount(minor, (currency ?? "").trim() || "CVE")

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t("bo.direct.title")}</h1>
          <p className="text-slate-500 mt-1 max-w-2xl">{t("bo.direct.subtitle")}</p>
        </div>
        <NewDirectIssueButton />
      </div>

      <nav className="flex flex-wrap gap-2 text-sm">
        {TABS.map((x) => (
          <Link
            key={x}
            href={x === "all" ? "/agente/emissao-direta" : `/agente/emissao-direta?tab=${x}`}
            className={`rounded-full border px-4 py-1.5 ${
              x === tab ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
            }`}
          >
            {t(`bo.direct.tabs.${x}`)}
            {x === "receivable" && receivableRows.length > 0 && (
              <span className={`ml-2 rounded-full px-1.5 text-xs ${overdueCount > 0 ? "bg-red-600 text-white" : "bg-slate-200 text-slate-800"}`}>
                {receivableRows.length}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          {t(`bo.direct.empty.${tab}`)}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">{t(tab === "drafts" ? "bo.direct.list.updated" : "bo.direct.list.issuedOn")}</th>
                <th className="px-4 py-3">{t("bo.direct.list.reference")}</th>
                <th className="px-4 py-3">{t("bo.direct.list.client")}</th>
                <th className="px-4 py-3">PNR</th>
                <th className="px-4 py-3 text-right">{t("bo.direct.list.total")}</th>
                {tab === "receivable" ? (
                  <>
                    <th className="px-4 py-3">{t("bo.direct.list.expected")}</th>
                    <th className="px-4 py-3">{t("bo.direct.list.overdue")}</th>
                    <th className="px-4 py-3" />
                  </>
                ) : (
                  <>
                    <th className="px-4 py-3 text-right">{t("bo.direct.list.margin")}</th>
                    <th className="px-4 py-3">{t("bo.direct.list.status")}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const late = r.status === "issued" && r.paymentStatus === "receivable" ? overdueDays(r.expectedDate, today) : 0
                const margin = r.status === "draft" ? (r.cost != null && r.price != null ? r.price + r.serviceFee - r.cost : null) : r.margin
                return (
                  <tr key={r.id} className={late > 0 ? "bg-red-50/60" : undefined}>
                    <td className="px-4 py-2 whitespace-nowrap text-slate-600">
                      {date.format(new Date(r.status === "draft" ? r.updatedAt : (r.issuedAt ?? r.createdAt)))}
                    </td>
                    <td className="px-4 py-2 font-mono">
                      <Link href={`/agente/emissao-direta/${r.id}`} className="text-orange-700 hover:underline">
                        {r.reference ?? t("bo.direct.status.draft")}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{r.clientName || "—"}</td>
                    <td className="px-4 py-2 font-mono">{r.pnr || "—"}</td>
                    <td className="px-4 py-2 text-right font-mono">{r.price == null ? "—" : money(total(r), r.currency)}</td>
                    {tab === "receivable" ? (
                      <>
                        <td className="px-4 py-2 whitespace-nowrap">{r.expectedDate ? day(r.expectedDate) : "—"}</td>
                        <td className={`px-4 py-2 whitespace-nowrap ${late > 0 ? "font-semibold text-red-600" : "text-slate-500"}`}>
                          {late > 0 ? t("bo.direct.list.overdueDays", { days: late }) : t("bo.direct.list.onTime")}
                        </td>
                        <td className="px-4 py-2 text-right">
                          <DirectIssueMarkPaid id={r.id} today={today} compact />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className={`px-4 py-2 text-right font-mono ${margin != null && margin < 0 ? "text-red-600" : ""}`}>
                          {money(margin, r.currency)}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap">
                          <span
                            className={
                              r.status === "voided"
                                ? "text-slate-500 line-through"
                                : r.status === "draft"
                                  ? "text-slate-500"
                                  : late > 0
                                    ? "font-semibold text-red-600"
                                    : r.paymentStatus === "receivable"
                                      ? "text-amber-700"
                                      : "text-emerald-700"
                            }
                          >
                            {r.status === "issued"
                              ? t(`bo.direct.paymentStatus.${r.paymentStatus ?? "paid"}`)
                              : t(`bo.direct.status.${r.status}`)}
                          </span>
                          {late > 0 && <span className="ml-2 text-xs text-red-600">{t("bo.direct.list.overdueDays", { days: late })}</span>}
                        </td>
                      </>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
