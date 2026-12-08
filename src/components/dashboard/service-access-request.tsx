import { KeyRound, Mail } from "lucide-react"

import type { ProAccount } from "@/lib/pro-account"
import type { AgentMenuId } from "@/lib/pro-menus"
import type { Translator } from "@/i18n/translate"

/**
 * "Pedir acesso" · o serviço existe mas não está aberto para esta empresa.
 *
 * Decisão do Ivandro de 8 dez: em vez de 404 (Concierge) ou "Brevemente"
 * (Carros), a empresa vê como pedir acesso. Quem pede é o administrador da
 * empresa, ao Admin WeeFly, que é quem liga os serviços (CAR1-01). Os outros
 * utilizadores veem a quem se dirigir.
 */

const ACCESS_EMAIL = "info@weefly.africa"

export function ServiceAccessRequest({
  menu,
  account,
  t,
}: {
  menu: AgentMenuId
  account: ProAccount
  t: Translator
}) {
  const service = t(`pro.menu.${menu}`)
  const company = account.partner?.name ?? ""
  const isAdmin = Boolean(account.profile && account.profile.manageUsers !== "none")
  const mailto = `mailto:${ACCESS_EMAIL}?subject=${encodeURIComponent(
    t("pro.access.mailSubject", { service, company })
  )}`

  return (
    <div className="max-w-2xl mx-auto" data-service-access={menu}>
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10">
        <div className="w-16 h-16 rounded-2xl bg-orange-50 flex items-center justify-center mb-6">
          <KeyRound className="w-8 h-8 text-orange-500" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 mb-2">
          {service} · {t("pro.requestAccess")}
        </h1>
        <p className="text-slate-600">{t("pro.access.body", { service })}</p>

        <h2 className="mt-6 text-sm font-semibold uppercase tracking-wider text-slate-500">
          {t("pro.access.howTitle")}
        </h2>
        <ol className="mt-3 space-y-2 text-sm text-slate-700 list-decimal pl-5">
          <li>{t("pro.access.step1")}</li>
          <li>{t("pro.access.step2", { service })}</li>
          <li>{t("pro.access.step3", { service })}</li>
        </ol>

        {isAdmin ? (
          <a
            href={mailto}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            <Mail className="w-4 h-4" />
            {t("pro.access.cta")}
          </a>
        ) : (
          <p className="mt-6 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600" role="note">
            {t("pro.access.notAdmin")}
          </p>
        )}
        <p className="mt-3 text-xs text-slate-500">{t("pro.access.contact", { email: ACCESS_EMAIL })}</p>
      </div>
    </div>
  )
}
