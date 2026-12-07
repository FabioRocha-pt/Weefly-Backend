import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { I18nProvider } from "@/i18n/provider"
import { hostCarCompany } from "@/lib/cars/company"
import { getCarI18n } from "@/lib/cars/i18n"
import { readableOn } from "@/lib/cars/shared"

/**
 * WeeFly Pro Cars · A4 · `<nome>.weefly.africa/backoffice`.
 *
 * A empresa vem do endereço. Fora do subdomínio de uma empresa de carros isto
 * não existe (o middleware já devolve 404; aqui é a segunda barreira). As
 * cores da marca entram como variáveis CSS, para o login e o menu as usarem.
 */

export const dynamic = "force-dynamic"

export async function generateMetadata(): Promise<Metadata> {
  const company = await hostCarCompany()
  if (!company) return { robots: { index: false, follow: false } }
  return {
    title: `${company.commercialName} · Backoffice`,
    robots: { index: false, follow: false },
    icons: company.iconUrl ? { icon: company.iconUrl } : undefined,
  }
}

export default async function CarBackofficeLayout({ children }: { children: React.ReactNode }) {
  const company = await hostCarCompany()
  if (!company) notFound()
  const i18n = getCarI18n(company)
  const vars = {
    "--car-primary": company.colorPrimary,
    "--car-on-primary": readableOn(company.colorPrimary),
    "--car-secondary": company.colorSecondary,
    "--car-on-secondary": readableOn(company.colorSecondary),
  } as React.CSSProperties
  return (
    <I18nProvider locale={i18n.locale} dictionary={i18n.dictionary} fallback={i18n.fallback}>
      <div style={vars} className="min-h-screen bg-slate-50 text-slate-900">
        {children}
      </div>
    </I18nProvider>
  )
}
