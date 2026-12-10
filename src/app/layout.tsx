import type { Metadata, Viewport } from "next"
import { Plus_Jakarta_Sans } from "next/font/google"
import "./globals.css"
import { Preloader } from "@/components/Preloader"
import { LOCALE_TAGS } from "@/i18n/config"
import { getI18n } from "@/i18n/server"
import { pageMetadata, siteContext, themeColor } from "@/lib/site-meta"
import { loadAirlines } from "@/lib/airlines-server"
import { AirlinesProvider } from "@/components/airlines-provider"
import { hostCarStorefront } from "@/lib/cars/data"

/* DS · a fonte dos botões (`--btn-font`), em todos os ecrãs. */
const buttonFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-wf-btn",
})

/**
 * SEO-01 · SEO-02 · o `<head>` por defeito: ícones, manifesto, cor, título,
 * descrição e imagem de partilha da empresa do endereço (`lib/site-meta`).
 * Calculados por pedido, porque dependem do `Host` e do cookie do idioma.
 *
 * SEO-03 · por defeito nada se indexa; só a página inicial do price checker
 * o pede (`app/pc/page.tsx`).
 */
export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata(await siteContext())
}

export async function generateViewport(): Promise<Viewport> {
  return { themeColor: themeColor(await siteContext()) }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  /*
   * O `lang` do <html> tem de acompanhar o idioma escolhido: é o que diz ao
   * leitor de ecrã como pronunciar a página e ao browser que dicionário usar
   * para a correção ortográfica dos formulários.
   */
  const { locale, t } = getI18n()
  /* DOM-01 · no endereço de uma empresa com marca própria, sem o logótipo animado da WeeFly. */
  const { partnerBrand, site } = await siteContext()
  /* CAR1-05 · o mesmo no endereço de uma empresa com montra de carros. */
  const carHost = site.kind === "partner" && !partnerBrand && Boolean(await hostCarStorefront())
  /* As companhias do Admin (nome, logótipo), para todos os ecrãs. */
  const airlines = await loadAirlines()

  return (
    <html lang={LOCALE_TAGS[locale]} className={buttonFont.variable}>
      <body>
        <Preloader label={t("common.loadingApp")} disabled={partnerBrand || carHost} />
        <AirlinesProvider airlines={airlines}>{children}</AirlinesProvider>
      </body>
    </html>
  )
}
