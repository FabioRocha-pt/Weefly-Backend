import Link from "next/link"
import { notFound } from "next/navigation"

import { getBoScope } from "@/lib/bo-scope"
import { partnerHasChannel } from "@/lib/channel-gate"
import { financeOrigin, listIssuedTickets, ministryFinance, periodRange } from "@/lib/finance"
import { FinanceFilters, FinanceReport, financeQuery } from "@/components/finance/finance-report"
import { getBoI18n } from "@/i18n/bo-server"
import { AGENT_MENUS, getProAccount, visibleAgentMenus, type AgentMenu } from "@/lib/pro-account"
import { AGENT_MENU_REQUEST_HREF } from "@/lib/pro-menus"
import { cn } from "@/lib/utils"

/**
 * PAR-08 · o acompanhamento financeiro do parceiro.
 *
 * Por passagem: custo, valor cobrado, comissão WeeFly, data e quem emitiu. Por
 * ministério: emitido, consumido e saldo. Exportação para CSV. Os números são
 * os do ADM-03 (`lib/finance`), com o âmbito do parceiro da sessão.
 *
 * Só o Admin do parceiro: é dinheiro, e o agente "não mexe em bolsas".
 *
 * Decisão do Ivandro de 8 dez · uma etiqueta por serviço no topo (Concierge,
 * Carros, Casas…), porque cada serviço tem as suas contas. Hoje só o
 * Concierge tem movimentos: os Carros da Fase 1 não têm reservas nem
 * pagamentos, e a etiqueta deles diz isso mesmo em vez de mostrar zeros.
 */

export const dynamic = "force-dynamic"

export default async function PartnerFinancePage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>
}) {
  const scope = await getBoScope()
  const profile = scope?.identity.profile
  if (!scope?.partnerId || !profile || profile.manageUsers === "none") notFound()
  const { t, locale } = await getBoI18n()

  const param = (k: string) => {
    const v = searchParams[k]
    return Array.isArray(v) ? v[0] : v
  }
  /* As etiquetas de serviço: os menus que a empresa vê, pela mesma ordem. */
  const account = await getProAccount()
  const services = account ? visibleAgentMenus(account) : []
  const asked = param("service")
  const fallback: AgentMenu =
    services.find((s) => s.menu === "flights" && s.state === "open")?.menu ??
    services.find((s) => s.state === "open")?.menu ??
    "flights"
  const service: AgentMenu = (AGENT_MENUS as readonly string[]).includes(asked ?? "") &&
    services.some((s) => s.menu === asked)
    ? (asked as AgentMenu)
    : fallback
  const serviceState = services.find((s) => s.menu === service)?.state ?? "open"
  const serviceLabel = (menu: AgentMenu) => (menu === "flights" ? t("bo.finance.services.concierge") : t(`pro.menu.${menu}`))
  const tabs = services.length > 1 && (
    <nav aria-label={t("bo.finance.services.tabsLabel")} className="flex flex-wrap gap-2" data-finance-services>
      {services.map(({ menu }) => (
        <Link
          key={menu}
          href={menu === fallback ? "/agente/financas" : `/agente/financas?service=${menu}`}
          aria-current={menu === service ? "page" : undefined}
          className={cn(
            "rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors",
            menu === service
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900"
          )}
        >
          {serviceLabel(menu)}
        </Link>
      ))}
    </nav>
  )

  if (service !== "flights" || serviceState !== "open") {
    const name = serviceLabel(service)
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t("bo.finance.partnerTitle")}</h1>
        </div>
        {tabs}
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-600" data-finance-service={service}>
          {serviceState === "request" ? (
            <p>
              {t("bo.finance.services.noAccess", { service: name })}{" "}
              <Link href={AGENT_MENU_REQUEST_HREF[service]} className="font-semibold text-orange-600 hover:underline">
                {t("bo.finance.services.noAccessLink")}
              </Link>
            </p>
          ) : serviceState === "soon" ? (
            <p>{t("bo.finance.services.soon", { service: name })}</p>
          ) : (
            <p>{t("bo.finance.services.empty", { service: name })}</p>
          )}
        </div>
      </div>
    )
  }

  const range = periodRange({ period: param("period"), from: param("from"), to: param("to") })
  const origin = financeOrigin(param("origin"))
  const rows = await listIssuedTickets(scope, { partnerId: scope.partnerId, range, origin })
  /* B2G-02 · o quadro por ministério só com o canal Ministérios ligado. */
  const ministries = (await partnerHasChannel(scope.partnerId, "B2G"))
    ? await ministryFinance(scope, scope.partnerId, rows, range)
    : []

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t("bo.finance.partnerTitle")}</h1>
        <p className="text-slate-500 mt-1">{t("bo.finance.partnerSubtitle")}</p>
      </div>
      {tabs}
      <FinanceFilters action="/agente/financas" range={range} origin={origin} t={t} />
      <FinanceReport
        rows={rows}
        range={range}
        mode="partner"
        ministries={ministries}
        exportHref={`/api/finance/export?${financeQuery(range, { scope: "partner", origin })}`}
        t={t}
        locale={locale}
      />
    </div>
  )
}
