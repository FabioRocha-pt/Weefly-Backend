import { notFound, redirect } from "next/navigation"

import { getBoAccess } from "@/lib/bo-access"
import { getBoScope } from "@/lib/bo-scope"
import { partnerHasChannel } from "@/lib/channel-gate"
import { listChannelRequests } from "@/lib/channel-requests"
import { LOCALE_TAGS } from "@/i18n/config"
import { getBoI18n } from "@/i18n/bo-server"
import { getBoTimeZone } from "@/lib/bo-timezone-server"
import { RequestMinistriesChannel } from "@/components/channels/channel-requests"

/**
 * P-05 (CTY-04) · "Uma empresa sem o canal Ministérios vê Pedir acesso a
 * Ministérios." O pedido vai ao master (Admin → B2G), que aprova ou recusa
 * com motivo. Aqui a empresa pede e vê o estado: é o aviso da decisão, além
 * do email. Com o canal já ligado, esta página leva ao menu Ministérios.
 */

export const dynamic = "force-dynamic"

export default async function RequestMinistriesPage() {
  const access = await getBoAccess()
  if (!access.ok || !access.identity.tenant) notFound()
  const partnerId = access.identity.tenant.partnerId
  if (await partnerHasChannel(partnerId, "B2G")) redirect("/agente/ministerios")

  const { t, locale } = await getBoI18n()
  const requests = await listChannelRequests(await getBoScope(), { partnerId })
  const pending = requests.find((r) => r.status === "pending")
  const canRequest = Boolean(access.identity.profile?.backoffice)
  const timeZone = await getBoTimeZone()
  const date = new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeZone })

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t("bo.channelRequests.title")}</h1>
        <p className="text-slate-500 mt-1">{t("bo.channelRequests.subtitle")}</p>
      </div>

      {pending ? (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800" role="status">
          {t("bo.channelRequests.pendingNote", { date: date.format(new Date(pending.createdAt)) })}
        </p>
      ) : canRequest ? (
        <RequestMinistriesChannel />
      ) : (
        <p className="text-sm text-slate-500">{t("bo.channelRequests.errors.notAllowed")}</p>
      )}

      {requests.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            {t("bo.channelRequests.historyTitle")}
          </h2>
          <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="text-slate-600">
                  {date.format(new Date(r.createdAt))} · {r.requestedByEmail}
                </span>
                <span
                  className={
                    r.status === "pending"
                      ? "text-amber-700"
                      : r.status === "approved"
                        ? "text-emerald-700"
                        : "text-red-700"
                  }
                >
                  {t(`bo.channelRequests.status.${r.status}`)}
                  {r.status === "rejected" && r.reason ? ` · ${r.reason}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
