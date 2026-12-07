"use client"

/**
 * WeeFly Pro Cars · as peças pequenas que os ecrãs partilham: o estado de uma
 * ação, o telefone (componente E9) e a caixa que mostra uma password
 * temporária uma única vez.
 */

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { PhoneField, type PhoneValue } from "@/components/ui/phone-field"
import { COUNTRY_BY_ISO, DEFAULT_COUNTRY, splitPhone, toE164 } from "@/lib/countries"
import { LOCALE_TAGS } from "@/i18n/config"
import { useI18n } from "@/i18n/provider"

export const field =
  "w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:bg-slate-100 disabled:text-slate-500"

type Result = { ok: true; notice?: string } | { ok: false; error: string }

export function useRun<R extends Result = Result>() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const run = (action: () => Promise<R>, after?: (result: R) => void) =>
    start(async () => {
      setMessage(null)
      const result = await action()
      setMessage(result.ok ? { ok: true, text: result.notice ?? "✓" } : { ok: false, text: result.error })
      after?.(result)
      if (result.ok) router.refresh()
    })
  const note = message ? (
    <p className={message.ok ? "text-sm text-emerald-700" : "text-sm text-red-600"} role="status">
      {message.text}
    </p>
  ) : null
  return { pending, run, note, clear: () => setMessage(null) }
}

export function phoneValue(e164: string | null | undefined): PhoneValue {
  return splitPhone(e164 ?? "", DEFAULT_COUNTRY)
}

/** O número completo; vazio se o campo está vazio; `?` se não é um número (o servidor recusa). */
export function phoneFull(value: PhoneValue): string {
  if (!value.national.trim()) return ""
  return toE164(COUNTRY_BY_ISO[value.iso]?.dial ?? "", value.national) ?? "?"
}

export function CarPhone({
  id,
  label,
  value,
  onChange,
  error = false,
  disabled = false,
}: {
  id: string
  label: string
  value: PhoneValue
  onChange: (next: PhoneValue) => void
  error?: boolean
  disabled?: boolean
}) {
  const { t, locale } = useI18n()
  return (
    <div className="text-sm space-y-1">
      <label htmlFor={id} className="block text-slate-600">
        {label}
      </label>
      <PhoneField
        id={id}
        value={value}
        onChange={onChange}
        countryLabel={t("bo.cars.common.phoneCountry")}
        invalidText={t("bo.cars.errors.phone")}
        forceError={error}
        disabled={disabled}
        localeTag={LOCALE_TAGS[locale]}
      />
    </div>
  )
}

export interface ShownCredentials {
  email: string
  password: string | null
  expiresAt: string | null
  url?: string
}

/** A password temporária aparece aqui uma vez: quem convidou entrega-a por outro canal. */
export function CredentialsBox({ credentials }: { credentials: ShownCredentials }) {
  const { t, locale, timeZone } = useI18n()
  const [copied, setCopied] = useState(false)
  if (!credentials.password) {
    return (
      <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900" role="status">
        {t("bo.cars.credentials.existing", { email: credentials.email })}
      </div>
    )
  }
  const until = credentials.expiresAt
    ? new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeStyle: "short", timeZone }).format(
        new Date(credentials.expiresAt)
      )
    : ""
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm space-y-2" role="status">
      <p className="font-semibold text-amber-900">{t("bo.cars.credentials.title")}</p>
      <p className="text-amber-900">{t("bo.cars.credentials.body", { until })}</p>
      <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-slate-900">
        {credentials.url && (
          <>
            <dt className="text-slate-500">{t("bo.cars.credentials.url")}</dt>
            <dd className="break-all">{credentials.url}</dd>
          </>
        )}
        <dt className="text-slate-500">{t("bo.cars.credentials.email")}</dt>
        <dd className="break-all">{credentials.email}</dd>
        <dt className="text-slate-500">{t("bo.cars.credentials.password")}</dt>
        <dd className="font-mono text-base tracking-wide select-all">{credentials.password}</dd>
      </dl>
      <button
        type="button"
        className="min-h-[44px] rounded-lg border border-amber-400 bg-white px-3 text-sm font-semibold text-amber-900"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(credentials.password ?? "")
            setCopied(true)
          } catch {
            setCopied(false)
          }
        }}
      >
        {copied ? t("bo.cars.credentials.copied") : t("bo.cars.credentials.copy")}
      </button>
    </div>
  )
}
