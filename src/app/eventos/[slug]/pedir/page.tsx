import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"

import { RequestWizard } from "@/components/pc/request-wizard"
import { PcBrandProvider, PcFab, PcFooter, ToastHost } from "@/components/pc/chrome"
import { brandCssVars, toClientBrand } from "@/lib/brand"
import { eventForRequest, loadEventPage } from "@/lib/events-public"
import { eventAcceptsRequests } from "@/lib/events-shared"
import { pageMetadata, siteContext } from "@/lib/site-meta"
import { I18nProvider } from "@/i18n/provider"
import { getDictionary, getLocale } from "@/i18n/server"
import { DEFAULT_LOCALE } from "@/i18n/config"

/**
 * EVT-06 · o pedido de um evento: o formulário do Concierge, com o destino
 * fixo, as datas sugeridas e uma entrada por pessoa. "Não existe forma de
 * pedir só a entrada ou só o voo neste link."
 *
 * Um evento que não aceita pedidos (pausado, esgotado, encerrado) volta à
 * página dele, que diz porquê.
 */

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const page = await loadEventPage(params.slug)
  return pageMetadata(await siteContext(), {
    path: `/eventos/${params.slug}/pedir`,
    ...(page ? { title: page.event.name } : {}),
    customer: true,
  })
}

export default async function EventRequestPage({ params }: { params: { slug: string } }) {
  const page = await loadEventPage(params.slug)
  if (!page) notFound()
  const forRequest = eventForRequest(page)
  if (!forRequest || !eventAcceptsRequests(page.status)) redirect(`/eventos/${page.event.slug}`)

  const locale = getLocale()

  return (
    <I18nProvider
      locale={locale}
      dictionary={getDictionary(locale)}
      fallback={locale === DEFAULT_LOCALE ? undefined : getDictionary(DEFAULT_LOCALE)}
    >
      <PcBrandProvider brand={toClientBrand(page.brand)} cssVars={brandCssVars(page.brand)}>
        <ToastHost>
          <RequestWizard
            initialLang={locale}
            initialCurrency={forRequest.currency}
            initialCountry={null}
            agentSlug={null}
            event={forRequest}
          />
          <PcFooter />
          <PcFab />
        </ToastHost>
      </PcBrandProvider>
    </I18nProvider>
  )
}
