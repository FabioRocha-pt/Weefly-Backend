import Link from "next/link"
import { notFound } from "next/navigation"

import {
  directIssueActor,
  listDirectLog,
  loadDirectIssue,
  replacementOf,
  type DirectLogEntry,
} from "@/lib/direct-issue"
import { overdueDays } from "@/lib/direct-issue-shared"
import { caseClientLink } from "@/lib/case-partner"
import { formatAmount } from "@/lib/case-status"
import { airlineName } from "@/lib/airlines-catalog"
import { loadAirlines } from "@/lib/airlines-server"
import { LOCALE_TAGS } from "@/i18n/config"
import { getBoI18n } from "@/i18n/bo-server"
import { getBoTimeZone } from "@/lib/bo-timezone-server"
import { DirectIssueForm } from "@/components/direct/direct-issue-form"
import {
  DirectIssueMarkPaid,
  DirectIssueSend,
  DirectIssueVoid,
  NewDirectIssueButton,
} from "@/components/direct/direct-issue-actions"

/**
 * EMD-02..EMD-08 · uma emissão direta.
 *
 * Rascunho: o formulário. Emitida ou anulada: a ficha, só de leitura (EMD-06),
 * com o envio ao cliente, o pagamento, a anulação e o histórico de quem fez o
 * quê (EMD-08).
 */

export const dynamic = "force-dynamic"

const MONEY_KEYS = ["cost", "price", "service_fee", "margin"] as const

export default async function DirectIssuePage({ params }: { params: { id: string } }) {
  const actor = await directIssueActor()
  if (!actor) notFound()
  const issue = await loadDirectIssue(actor, params.id)
  if (!issue) notFound()
  const { t, locale } = await getBoI18n()

  const replaced = issue.replacesId ? await loadDirectIssue(actor, issue.replacesId) : null

  const back = (
    <Link href="/agente/emissao-direta" className="text-sm text-orange-700 hover:underline">
      ← {t("bo.direct.title")}
    </Link>
  )

  if (issue.status === "draft") {
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        {back}
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t("bo.direct.form.title")}</h1>
          <p className="text-slate-500 mt-1 max-w-2xl">{t("bo.direct.form.subtitle")}</p>
        </div>
        <DirectIssueForm id={issue.id} initial={issue.payload} replacesReference={replaced?.reference ?? null} />
      </div>
    )
  }

  await loadAirlines()
  const [log, replacement, link] = await Promise.all([
    listDirectLog(actor, issue.id),
    issue.status === "voided" ? replacementOf(actor, issue.id) : Promise.resolve(null),
    issue.caseId && issue.caseToken ? caseClientLink(issue.caseId, issue.caseToken) : Promise.resolve(""),
  ])

  const timeZone = await getBoTimeZone()
  const tag = LOCALE_TAGS[locale]
  const dateTime = new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short", timeZone })
  const day = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : "—"
  const flightTime = (value: string) =>
    value
      ? new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(`${value}:00Z`))
      : "—"
  const today = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date())
  const currency = (issue.currency ?? "CVE").trim()
  const money = (minor: number | null) => (minor == null ? "—" : formatAmount(minor, currency))
  const p = issue.payload
  const late = issue.status === "issued" && issue.paymentStatus === "receivable" ? overdueDays(issue.expectedDate, today) : 0
  const voided = issue.status === "voided"

  const change = (entry: DirectLogEntry): string => {
    const before = entry.before ?? {}
    const after = entry.after ?? {}
    const parts: string[] = []
    for (const key of Object.keys(after)) {
      const b = before[key]
      const a = after[key]
      if (entry.before && JSON.stringify(b) === JSON.stringify(a)) continue
      if (a == null && b == null) continue
      const show = (v: unknown) =>
        v == null || v === ""
          ? "—"
          : (MONEY_KEYS as readonly string[]).includes(key) && typeof v === "number"
            ? money(v)
            : String(v)
      parts.push(entry.before ? `${t(`bo.direct.log.fields.${key}`)}: ${show(b)} → ${show(a)}` : `${t(`bo.direct.log.fields.${key}`)}: ${show(a)}`)
    }
    return parts.join(" · ")
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {back}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-bold text-slate-900">
            <span className="font-mono">{issue.reference}</span>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-bold tracking-wider text-white">DIRETA</span>
            {voided && (
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                {t("bo.direct.status.voided")}
              </span>
            )}
          </h1>
          <p className="text-slate-500 mt-1">
            {t("bo.direct.detail.issuedBy", {
              name: issue.issuedByLabel || issue.issuedByEmail || "—",
              date: issue.issuedAt ? dateTime.format(new Date(issue.issuedAt)) : "—",
            })}
          </p>
        </div>
        {issue.caseId && (
          <Link href={`/admin/price-checker/${issue.caseId}`} className="text-sm text-orange-700 hover:underline">
            {t("bo.direct.detail.openCase")}
          </Link>
        )}
      </div>

      {voided && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 space-y-2">
          <p>
            {t("bo.direct.detail.voidedNote", {
              name: issue.voidedByEmail ?? "—",
              date: issue.voidedAt ? dateTime.format(new Date(issue.voidedAt)) : "—",
            })}{" "}
            <strong>{issue.voidReason}</strong>
          </p>
          {replacement ? (
            <p>
              {t("bo.direct.detail.replacedBy")}{" "}
              <Link href={`/agente/emissao-direta/${replacement.id}`} className="font-semibold underline">
                {replacement.reference ?? t("bo.direct.status.draft")}
              </Link>
            </p>
          ) : (
            <NewDirectIssueButton replacesId={issue.id} labelKey="bo.direct.detail.reissue" />
          )}
        </div>
      )}
      {replaced && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {t("bo.direct.detail.replaces")}{" "}
          <Link href={`/agente/emissao-direta/${replaced.id}`} className="font-semibold underline">
            {replaced.reference}
          </Link>
        </p>
      )}

      {/* EMD-05 · envio ao cliente */}
      {!voided && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.detail.sendTitle")}</h2>
          <DirectIssueSend id={issue.id} link={link} email={issue.clientEmail} />
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.form.client")}</h2>
          <dl className="grid grid-cols-3 gap-y-1.5 text-sm">
            <dt className="text-slate-500">{t("bo.direct.form.name")}</dt>
            <dd className="col-span-2">{issue.clientName}</dd>
            <dt className="text-slate-500">{t("bo.direct.form.email")}</dt>
            <dd className="col-span-2 break-all">{issue.clientEmail ?? "—"}</dd>
            <dt className="text-slate-500">{t("bo.direct.form.phone")}</dt>
            <dd className="col-span-2">{issue.clientPhone ?? "—"}</dd>
            <dt className="text-slate-500">{t("bo.direct.form.contactOrigin")}</dt>
            <dd className="col-span-2">{issue.contactOrigin ? t(`bo.direct.contactOrigins.${issue.contactOrigin}`) : "—"}</dd>
            {issue.vipClientId && (
              <>
                <dt className="text-slate-500">VIP</dt>
                <dd className="col-span-2">{t("bo.direct.detail.vipNote")}</dd>
              </>
            )}
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.form.amounts")}</h2>
          <dl className="grid grid-cols-3 gap-y-1.5 text-sm">
            <dt className="text-slate-500">{t("bo.direct.form.cost")}</dt>
            <dd className="col-span-2 font-mono">{money(issue.cost)}</dd>
            <dt className="text-slate-500">{t("bo.direct.form.price")}</dt>
            <dd className="col-span-2 font-mono">{money(issue.price)}</dd>
            <dt className="text-slate-500">{t("bo.direct.form.fee")}</dt>
            <dd className="col-span-2 font-mono">{money(issue.serviceFee)}</dd>
            <dt className="text-slate-500">{t("bo.direct.form.margin")}</dt>
            <dd className={`col-span-2 font-mono font-semibold ${issue.margin != null && issue.margin < 0 ? "text-red-600" : ""}`}>
              {money(issue.margin)}
            </dd>
          </dl>
          <p className="text-xs text-slate-500">{t(voided ? "bo.direct.detail.outOfAccounts" : "bo.direct.detail.locked")}</p>
        </section>
      </div>

      {/* EMD-07 · pagamento */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.form.payment")}</h2>
        <dl className="grid grid-cols-3 gap-y-1.5 text-sm sm:grid-cols-6">
          <dt className="text-slate-500">{t("bo.direct.list.status")}</dt>
          <dd className={`col-span-2 font-semibold ${issue.paymentStatus === "paid" ? "text-emerald-700" : late > 0 ? "text-red-600" : "text-amber-700"}`}>
            {t(`bo.direct.paymentStatus.${issue.paymentStatus ?? "paid"}`)}
            {late > 0 && ` · ${t("bo.direct.list.overdueDays", { days: late })}`}
          </dd>
          {issue.paymentStatus === "paid" ? (
            <>
              <dt className="text-slate-500">{t("bo.direct.form.method")}</dt>
              <dd className="col-span-2">{issue.paymentMethod ? t(`bo.direct.methods.${issue.paymentMethod}`) : "—"}</dd>
              <dt className="text-slate-500">{t("bo.direct.form.paymentDate")}</dt>
              <dd className="col-span-2">{day(issue.paymentDate)}</dd>
              <dt className="text-slate-500">{t("bo.direct.form.paymentReference")}</dt>
              <dd className="col-span-2">{issue.paymentReference ?? "—"}</dd>
              <dt className="text-slate-500">{t("bo.direct.form.proof")}</dt>
              <dd className="col-span-2">
                {issue.paymentProofPath ? (
                  <a
                    className="text-orange-700 hover:underline"
                    href={`/api/bo/emissao-direta/${issue.id}/comprovativo`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {issue.paymentProofName ?? t("bo.direct.form.proof")}
                  </a>
                ) : (
                  t("bo.direct.detail.noProof")
                )}
              </dd>
            </>
          ) : (
            <>
              <dt className="text-slate-500">{t("bo.direct.form.expectedDate")}</dt>
              <dd className="col-span-2">{day(issue.expectedDate)}</dd>
            </>
          )}
        </dl>
        {issue.status === "issued" && issue.paymentStatus === "receivable" && <DirectIssueMarkPaid id={issue.id} today={today} />}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          {t("bo.direct.form.trip")} · PNR <span className="font-mono">{issue.pnr}</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-2 pr-4">{t("bo.direct.form.direction")}</th>
                <th className="py-2 pr-4">{t("bo.direct.form.carrier")}</th>
                <th className="py-2 pr-4">{t("bo.direct.form.origin")}</th>
                <th className="py-2 pr-4">{t("bo.direct.form.departAt")}</th>
                <th className="py-2 pr-4">{t("bo.direct.form.destination")}</th>
                <th className="py-2 pr-4">{t("bo.direct.form.arriveAt")}</th>
                <th className="py-2">{t("bo.direct.form.cabin")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {p.segments.map((s, i) => (
                <tr key={i}>
                  <td className="py-2 pr-4">{t(s.direction === "ida" ? "bo.direct.form.outbound" : "bo.direct.form.inbound")}</td>
                  <td className="py-2 pr-4">
                    <span className="font-mono">
                      {s.carrier} {s.flightNumber}
                    </span>{" "}
                    <span className="text-slate-500">{airlineName(s.carrier)}</span>
                  </td>
                  <td className="py-2 pr-4 font-mono">{s.origin}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{flightTime(s.departAt)}</td>
                  <td className="py-2 pr-4 font-mono">{s.destination}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{flightTime(s.arriveAt)}</td>
                  <td className="py-2">
                    {t(`bo.direct.cabins.${s.cabin}`)}
                    {s.bookingClass ? ` · ${s.bookingClass}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="py-2 pr-4">{t("bo.direct.form.passengers")}</th>
              <th className="py-2 pr-4">{t("bo.direct.form.birthDate")}</th>
              <th className="py-2 pr-4">{t("bo.direct.form.category")}</th>
              <th className="py-2">{t("bo.direct.form.ticketNumber")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {p.passengers.map((x, i) => (
              <tr key={i}>
                <td className="py-2 pr-4">
                  {x.lastName}, {x.firstName}
                </td>
                <td className="py-2 pr-4">{day(x.birthDate || null)}</td>
                <td className="py-2 pr-4">{t(`bo.direct.passengerTypes.${x.type}`)}</td>
                <td className={`py-2 font-mono ${voided ? "text-slate-400 line-through" : ""}`}>{x.ticketNumber}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* EMD-06 · anular */}
      {issue.status === "issued" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.detail.correctTitle")}</h2>
          <p className="text-sm text-slate-500">{t("bo.direct.detail.correctHint")}</p>
          <DirectIssueVoid id={issue.id} />
        </section>
      )}

      {/* EMD-08 · auditoria */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.log.title")}</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          {log.map((entry) => {
            const detail = [change(entry), entry.detail].filter(Boolean).join(" · ")
            return (
              <li key={entry.id} className="grid gap-1 py-2 sm:grid-cols-[11rem_1fr]">
                <span className="text-slate-500">{dateTime.format(new Date(entry.createdAt))}</span>
                <span>
                  <span className="font-medium text-slate-900">{t(`bo.direct.log.actions.${entry.action}`)}</span>{" "}
                  <span className="text-slate-500">· {entry.actorEmail}</span>
                  {detail && <span className="block text-xs text-slate-500">{detail}</span>}
                </span>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
