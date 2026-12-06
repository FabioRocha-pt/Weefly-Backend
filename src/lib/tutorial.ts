/**
 * WeeFly · P-06 (CTY-07) · o tutorial em PDF da Ajuda.
 *
 * "O master carrega e substitui o PDF no Admin, sem nova versão. Na língua do
 * utilizador: português, inglês ou francês."
 *
 * Os ficheiros vivem no bucket público `brand`, pasta `tutorial/`, um por
 * língua: `<língua>-<carimbo>.pdf`. Um nome novo a cada upload (o browser
 * guarda PDF em cache pelo endereço); o anterior da mesma língua é apagado.
 * Não há tabela: a pasta é o registo.
 *
 * SÓ SERVIDOR.
 */

import { cache } from "react"

import { createAdminClient } from "@/utils/supabase/admin"
import { BO_LOCALES, type BoLocale } from "@/i18n/bo"

export const TUTORIAL_FOLDER = "tutorial"
export const TUTORIAL_FILE = /^(pt|en|fr)-(\d{10,})\.pdf$/

export interface TutorialFile {
  locale: BoLocale
  path: string
  url: string
  updatedAt: string | null
  sizeBytes: number | null
}

/** O PDF em vigor de cada língua (o mais recente da pasta). */
export const listTutorials = cache(async (): Promise<Partial<Record<BoLocale, TutorialFile>>> => {
  const admin = createAdminClient()
  if (!admin) return {}
  const bucket = admin.storage.from("brand")
  const { data, error } = await bucket.list(TUTORIAL_FOLDER, { limit: 100 })
  if (error) {
    console.error("[tutorial] pasta ilegível:", error.message)
    return {}
  }
  const out: Partial<Record<BoLocale, TutorialFile & { stamp: number }>> = {}
  for (const file of data ?? []) {
    const match = TUTORIAL_FILE.exec(file.name)
    if (!match) continue
    const locale = match[1] as BoLocale
    const stamp = Number(match[2])
    if (out[locale] && out[locale]!.stamp >= stamp) continue
    const path = `${TUTORIAL_FOLDER}/${file.name}`
    out[locale] = {
      locale,
      path,
      url: bucket.getPublicUrl(path).data.publicUrl,
      updatedAt: file.updated_at ?? file.created_at ?? null,
      sizeBytes: typeof file.metadata?.size === "number" ? file.metadata.size : null,
      stamp,
    }
  }
  return out
})

/**
 * O tutorial para esta língua: o dela, senão o português, senão o que houver.
 * `null` enquanto o master não carregar nenhum (a Ajuda fica escondida).
 */
export async function tutorialFor(locale: string | null | undefined): Promise<TutorialFile | null> {
  const all = await listTutorials()
  const order = [locale, "pt", ...BO_LOCALES].filter((l): l is BoLocale => Boolean(l) && (BO_LOCALES as readonly string[]).includes(l as string))
  for (const l of order) if (all[l]) return all[l]!
  return null
}
