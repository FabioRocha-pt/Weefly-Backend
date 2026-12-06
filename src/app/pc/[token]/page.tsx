import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"

import { loadPcState, localizeCities, touchLink } from "@/lib/pc/state"
import { ministryCaseRedirect } from "@/lib/ministry-case"
import { resolveVipHandle } from "@/lib/vip"
import { vipCodeOfHandle } from "@/lib/vip-address"
import { loadVipTrips, vipCaseAppPath } from "@/lib/vip-trips"
import { pcLocale } from "@/lib/pc/locale"
import { PcBrandProvider, PcFab, PcFooter, ToastHost } from "@/components/pc/chrome"
import { brandCssVars, clientBrandForCase, toClientBrand } from "@/lib/brand"
import { MinistryTabBar } from "@/components/ministry/tab-bar"
import { PcScreenRouter } from "@/components/pc/screen-router"
import { I18nProvider } from "@/i18n/provider"
import { getDictionary } from "@/i18n/server"
import { DEFAULT_LOCALE } from "@/i18n/config"
import { pageMetadata, siteContext } from "@/lib/site-meta"

/**
 * /pc/{token} — o pedido do cliente, em qualquer ponto do percurso.
 *
 * Um endereço só para sete ecrãs. É o que o P3 promete ao cliente ("keep this
 * link: you can come back any time") e é a razão de o ecrã ser derivado do
 * estado em vez de ser escolhido pela navegação: entre uma visita e a seguinte,
 * quem mexeu no caso foi o back-office.
 *
 * T-08 · e é aqui que a língua do caso passa a mandar.
 *
 * Faltava o `I18nProvider`. Sem ele, o `useT()` de qualquer componente do fluxo
 * devolvia a própria chave — razão pela qual todos eles estavam escritos em
 * inglês literal, que é o que o cliente via independentemente do que tinha
 * escolhido. A resolução da língua está em `lib/pc/locale.ts`, com a ordem e o
 * porquê de cada degrau.
 */

export const dynamic = "force-dynamic"

/**
 * SEO-03 · um link privado não se indexa, mas mostra a imagem de partilha da
 * empresa quando segue por WhatsApp ou email (S5). O endereço do link é o da
 * empresa do caso (`caseClientUrl`), e é dele que a marca sai.
 */
export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata(await siteContext(), { indexable: false, customer: true })
}

export default async function PriceCheckerCasePage({
  params,
  searchParams,
}: {
  params: { token: string }
  searchParams: Record<string, string | string[] | undefined>
}) {
  /* B2G-16 · um caso de ministério vive no espaço do ministério, atrás do PIN:
     o token do caso sozinho já não deixa ninguém agir nele. O link dos emails
     antigos leva ao link pessoal da secretária que o pediu. */
  const ministryPath = await ministryCaseRedirect(params.token)
  if (ministryPath) redirect(ministryPath)

  /*
   * VIP-01 · APP-01 · `/pc/<nome>-<código>` é o link pessoal de um cliente
   * VIP, e abre a app dele: "em Minhas passagens se houver um pedido em curso,
   * e em Fazer pedido se não houver". A forma do endereço distingue-o do token
   * de um pedido (32 caracteres); quem decide de vez é a base. Um VIP
   * desativado não resolve, e cai no "não encontrado" de baixo.
   */
  if (vipCodeOfHandle(params.token)) {
    const vip = await resolveVipHandle(params.token)
    if (vip.ok) {
      const trips = await loadVipTrips(vip.context.vip.id)
      redirect(`/pc/${params.token}/${trips.open.length > 0 ? "passagens" : "pedido"}`)
    }
  }

  /*
   * APP-03 · "O link do email continua a funcionar, e leva ao mesmo sítio."
   * O pedido de um cliente VIP ativo abre dentro da app dele. (Desativado, o
   * pedido continua aqui, no seu `/pc/<token>`: o histórico fica.)
   */
  const vipAppPath = await vipCaseAppPath(params.token)
  if (vipAppPath) {
    const asked = Array.isArray(searchParams.view) ? searchParams.view[0] : searchParams.view
    redirect(asked ? `${vipAppPath}?view=${encodeURIComponent(asked)}` : vipAppPath)
  }

  const lookup = await loadPcState(params.token)

  if (!lookup.ok) {
    if (lookup.reason === "unavailable") {
      /* Sem service role o link não pode ser resolvido. Dizê-lo é melhor do que
         um 404, que mandaria o cliente procurar o erro no link dele.

         Em inglês e sem dicionário de propósito: não há caso, logo não há
         língua do caso — e ir buscá-la ao browser aqui seria adivinhar. */
      return (
        <main className="shell" style={{ paddingTop: 40 }}>
          <div className="card">
            <h1 style={{ fontSize: 20 }}>We can&apos;t open your request right now</h1>
            <p style={{ color: "#64748B", marginTop: 10 }}>
              Something on our side is misconfigured. Your request is not lost —
              message us on WhatsApp and we&apos;ll pick it up from there.
            </p>
          </div>
        </main>
      )
    }
    notFound()
  }

  const state = lookup.state

  const locale = pcLocale({
    token: params.token,
    stored: state.contact.locale,
    fromUrl: searchParams.lang,
  })
  localizeCities(state, locale)

  /*
   * Marca a primeira abertura da etapa que este ecrã representa, para o
   * back-office saber se o cliente já viu o que lhe foi enviado. Best-effort e
   * sem esperar: um carimbo que falha não impede ninguém de ver a página.
   */
  const stage = state.screen === "p5" || state.screen === "p4b" ? 2 : state.screen.startsWith("p7") ? 3 : 1
  void touchLink(state, stage as 1 | 2 | 3)

  const brand = await clientBrandForCase(state.caseId)

  const view = Array.isArray(searchParams.view)
    ? searchParams.view[0]
    : searchParams.view

  return (
    <I18nProvider
      locale={locale}
      dictionary={getDictionary(locale)}
      /* O português serve de rede para uma chave ainda por traduzir: melhor uma
         frase na língua errada do que o nome da chave no ecrã do cliente. */
      fallback={locale === DEFAULT_LOCALE ? undefined : getDictionary(DEFAULT_LOCALE)}
    >
      {/* TEN-02 · a marca do parceiro do caso (ou a WeeFly), e o brasão do
          ministério quando o caso tem um. */}
      <PcBrandProvider brand={toClientBrand(brand)} cssVars={brandCssVars(brand)}>
        <ToastHost>
          <PcScreenRouter state={state} forceView={view} locale={locale} />
          <PcFooter />
          <PcFab />
          {/* MIN-01 · num caso de ministério, a barra da aplicação continua lá. */}
          {state.ministry?.appPath && (
            <>
              <style>{".fab{bottom:calc(88px + env(safe-area-inset-bottom))!important}body{--pc-bottom-clear:168px}"}</style>
              <MinistryTabBar base={state.ministry.appPath} />
            </>
          )}
        </ToastHost>
      </PcBrandProvider>
    </I18nProvider>
  )
}
