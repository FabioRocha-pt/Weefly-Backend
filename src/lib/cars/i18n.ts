/**
 * WeeFly Pro Cars · a língua do backoffice e da montra de uma empresa.
 *
 * PT, EN ou FR. Quem escolhe é a pessoa, no seletor (fica no cookie do
 * endereço dessa empresa); sem escolha, a língua da empresa. Os textos vivem
 * no dicionário do back-office, debaixo de `bo.cars`.
 *
 * SÓ SERVIDOR.
 */

import { cookies } from "next/headers"

import { LOCALE_COOKIE } from "@/i18n/config"
import { BO_DEFAULT_LOCALE, isBoLocale, type BoLocale } from "@/i18n/bo"
import { getBoScreenDictionary } from "@/i18n/bo-server"
import { createTranslator, type Dictionary, type Translator } from "@/i18n/translate"

export function getCarI18n(company: { defaultLocale: string } | null): {
  locale: BoLocale
  t: Translator
  dictionary: Dictionary
  fallback: Dictionary | undefined
} {
  const fromCookie = cookies().get(LOCALE_COOKIE)?.value
  const locale: BoLocale = isBoLocale(fromCookie)
    ? fromCookie
    : isBoLocale(company?.defaultLocale)
      ? company.defaultLocale
      : BO_DEFAULT_LOCALE
  const dictionary = getBoScreenDictionary(locale)
  const fallback = locale === BO_DEFAULT_LOCALE ? undefined : getBoScreenDictionary(BO_DEFAULT_LOCALE)
  return { locale, t: createTranslator(dictionary, fallback, locale), dictionary, fallback }
}
