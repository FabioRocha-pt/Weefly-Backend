/**
 * WeeFly Pro Cars · a língua das páginas públicas de carros (a montra de uma
 * empresa e o `/carros`): PT, EN ou FR. Quem escolhe é o visitante, no seletor
 * (`?lang=`, que o middleware guarda no cookie); sem escolha, português.
 *
 * SÓ SERVIDOR.
 */

import { cookies } from "next/headers"

import { LOCALE_COOKIE } from "@/i18n/config"
import { BO_DEFAULT_LOCALE, isBoLocale, type BoLocale } from "@/i18n/bo"
import { getBoScreenDictionary } from "@/i18n/bo-server"
import { createTranslator, type Dictionary, type Translator } from "@/i18n/translate"

export function getCarPublicI18n(): { locale: BoLocale; t: Translator; dictionary: Dictionary; fallback: Dictionary | undefined } {
  const fromCookie = cookies().get(LOCALE_COOKIE)?.value
  const locale: BoLocale = isBoLocale(fromCookie) ? fromCookie : BO_DEFAULT_LOCALE
  const dictionary = getBoScreenDictionary(locale)
  const fallback = locale === BO_DEFAULT_LOCALE ? undefined : getBoScreenDictionary(BO_DEFAULT_LOCALE)
  return { locale, t: createTranslator(dictionary, fallback, locale), dictionary, fallback }
}
