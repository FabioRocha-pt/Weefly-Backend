"use client"

/**
 * VIP-E9 · o campo de telefone, um só para o back-office, o registo e a app.
 *
 * O campo do `E7` tinha o seletor do país com `w-full` e a caixa do número com
 * `flex-1` (base 0): o seletor ficava com a linha toda e o número com zero
 * píxeis por dentro. Aqui o seletor ocupa só o que precisa — a bandeira e o
 * indicativo — e o número fica com o resto; o nome completo do país só aparece
 * na lista que abre. Abaixo de 480 px empilham-se (`.wf-phone` no globals.css,
 * em CSS simples para valer igual dentro do back-office e da app do cliente).
 *
 * O seletor é um `<select>` nativo transparente por cima do rótulo curto: no
 * telemóvel abre a roda do sistema, e não há lista própria para manter.
 *
 * Regras do documento:
 *   · escrever com espaços e hífens é aceite; guarda-se só os algarismos
 *     (`toE164`, em quem chama);
 *   · colar um número completo (`+221 77 123 45 67`) muda o país sozinho;
 *   · o erro só aparece ao sair do campo ou ao guardar (`forceError`), nunca
 *     enquanto se escreve;
 *   · a dica mostra o número completo que vai ser guardado.
 */

import { useMemo, useState } from "react"

import {
  COUNTRIES,
  COUNTRY_BY_ISO,
  DEFAULT_COUNTRY,
  countryName,
  flagOf,
  splitPhone,
  toE164,
} from "@/lib/countries"

export interface PhoneValue {
  iso: string
  national: string
}

/** "+238 991 23 45" · o número completo, agrupado para se ler. */
export function formatPhone(dial: string, national: string): string {
  const e164 = toE164(dial, national)
  if (!e164) return ""
  const prefix = dial.replace(/\D/g, "")
  const rest = e164.slice(1 + prefix.length)
  let grouped: string
  if (rest.length === 7) grouped = rest.replace(/^(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3")
  else if (rest.length === 9) grouped = rest.replace(/^(\d{2})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3 $4")
  else grouped = rest.replace(/(\d{3})(?=\d)/g, "$1 ").trim()
  return `+${prefix} ${grouped}`
}

/**
 * Um número internacional colado ou escrito ("+221 77 123 45 67",
 * "00221771234567"): o país do indicativo e o resto tal como veio, com os
 * espaços de quem o escreveu. `null` quando não é internacional ou ainda não
 * chega para decidir.
 */
export function parseInternational(text: string): PhoneValue | null {
  const raw = text.trim().replace(/^00/, "+")
  if (!raw.startsWith("+")) return null
  const split = splitPhone(raw, "")
  if (!split.iso || split.national.length < 4) return null
  const prefixLength = (COUNTRY_BY_ISO[split.iso]?.dial ?? "").replace(/\D/g, "").length
  let seen = 0
  let index = 0
  while (index < raw.length && seen < prefixLength) {
    if (/\d/.test(raw[index])) seen += 1
    index += 1
  }
  return { iso: split.iso, national: raw.slice(index).replace(/^[\s\-()./]+/, "") }
}

export function PhoneField({
  id,
  value,
  onChange,
  countryLabel,
  invalidText,
  hint,
  forceError = false,
  required = false,
  variant = "bo",
  placeholder = "991 23 45",
  disabled = false,
  localeTag = "en",
}: {
  id: string
  value: PhoneValue
  onChange: (next: PhoneValue) => void
  /** O nome acessível do seletor ("País e indicativo"). */
  countryLabel: string
  /** A frase do erro, já traduzida. */
  invalidText: string
  /** A dica por baixo: recebe o número completo, ou `<indicativo> …`. */
  hint?: (full: string) => string
  /** Quem chama tentou guardar: mostra o erro mesmo sem sair do campo. */
  forceError?: boolean
  /** Um campo vazio também é erro. */
  required?: boolean
  /** `app`: as cores da app do cliente (`pc.css`). */
  variant?: "bo" | "app"
  placeholder?: string
  disabled?: boolean
  localeTag?: string
}) {
  const [touched, setTouched] = useState(false)
  const options = useMemo(
    () =>
      COUNTRIES.map((c) => ({ iso: c.iso, dial: c.dial, name: countryName(c.iso, localeTag) })).sort((a, b) =>
        a.iso === DEFAULT_COUNTRY ? -1 : b.iso === DEFAULT_COUNTRY ? 1 : a.name.localeCompare(b.name, localeTag)
      ),
    [localeTag]
  )
  const iso = COUNTRY_BY_ISO[value.iso] ? value.iso : DEFAULT_COUNTRY
  const dial = COUNTRY_BY_ISO[iso]?.dial ?? "+238"
  const empty = value.national.trim() === ""
  const invalid = empty ? required : toE164(dial, value.national) === null
  const showError = invalid && (touched || forceError)
  const full = formatPhone(dial, value.national)

  const take = (text: string) => {
    const international = parseInternational(text)
    onChange(international ?? { iso, national: text })
  }

  return (
    <div>
      <div className={`wf-phone${variant === "app" ? " wf-phone--app" : ""}${showError ? " wf-phone--bad" : ""}`}>
        <span className="wf-phone__cc">
          <span aria-hidden>
            {flagOf(iso)} {dial}
          </span>
          <span aria-hidden className="wf-phone__caret">
            ▾
          </span>
          <select
            className="wf-phone__select"
            aria-label={countryLabel}
            value={iso}
            disabled={disabled}
            onChange={(e) => onChange({ iso: e.target.value, national: value.national })}
          >
            {options.map((c) => (
              <option key={c.iso} value={c.iso}>
                {flagOf(c.iso)} {c.name} ({c.dial})
              </option>
            ))}
          </select>
        </span>
        <input
          id={id}
          className="wf-phone__num"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          maxLength={24}
          placeholder={placeholder}
          disabled={disabled}
          value={value.national}
          aria-invalid={showError}
          aria-describedby={`${id}-note`}
          onChange={(e) => take(e.target.value)}
          onPaste={(e) => {
            const international = parseInternational(e.clipboardData.getData("text"))
            if (!international) return
            e.preventDefault()
            onChange(international)
          }}
          onBlur={() => setTouched(true)}
        />
      </div>
      <p id={`${id}-note`} className={`wf-phone__note${showError ? " wf-phone__note--bad" : ""}`} role={showError ? "alert" : undefined}>
        {showError ? invalidText : hint ? hint(full || `${dial} …`) : ""}
      </p>
    </div>
  )
}
