import Link from "next/link"
import { redirect } from "next/navigation"

import { createClient } from "@/utils/supabase/server"
import { tutorialFor } from "@/lib/tutorial"
import { BO_DEFAULT_LOCALE, isBoLocale, type BoLocale } from "@/i18n/bo"
import { getBoLocale, getBoScreenDictionary } from "@/i18n/bo-server"
import { getLocale } from "@/i18n/server"
import { createTranslator } from "@/i18n/translate"

/**
 * P-06 (CTY-07) · a Ajuda: abre o tutorial em PDF que o master carregou, na
 * língua de quem pede (com sessão, a das Definições; sem sessão, a do site).
 * Enquanto não houver PDF nenhum, diz isso mesmo: os links para aqui só
 * aparecem quando há tutorial, mas o endereço nunca dá "não encontrado".
 */

export const dynamic = "force-dynamic"

export default async function AjudaPage({ searchParams }: { searchParams: { lang?: string | string[] } }) {
  const {
    data: { user },
  } = await createClient().auth.getUser()
  const site = getLocale(searchParams)
  const locale: BoLocale = user ? await getBoLocale() : isBoLocale(site) ? site : BO_DEFAULT_LOCALE

  const tutorial = await tutorialFor(locale)
  if (tutorial) redirect(tutorial.url)

  const t = createTranslator(
    getBoScreenDictionary(locale),
    locale === BO_DEFAULT_LOCALE ? undefined : getBoScreenDictionary(BO_DEFAULT_LOCALE),
    locale
  )
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
        <h1 className="text-xl font-bold text-slate-900">{t("bo.tutorialPdf.help")}</h1>
        <p className="text-slate-500">{t("bo.tutorialPdf.none")}</p>
        <Link href={user ? "/modulo" : "/login"} className="inline-block text-sm font-semibold text-orange-600 hover:text-orange-700">
          {t("bo.tutorialPdf.back")}
        </Link>
      </div>
    </main>
  )
}
