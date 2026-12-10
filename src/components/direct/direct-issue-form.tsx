"use client"

/**
 * WeeFly · EMD-02 · EMD-03 · o formulário da emissão direta.
 *
 * Pela ordem do documento: cliente, passageiros, viagem, valores, pagamento.
 * Guarda o rascunho sozinho uns segundos depois de cada alteração. "Pré-
 * visualizar" confere tudo no servidor (a mesma função que decide se pode
 * emitir) e, se nada faltar, mostra o PDF tal como o cliente o vai receber,
 * com "Voltar e corrigir" e "Emitir e registar".
 */

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { PhoneField } from "@/components/ui/phone-field"
import { AirportField } from "@/components/events/event-forms"
import { useAirlineList } from "@/components/airlines-provider"
import { useI18n } from "@/i18n/provider"
import { LOCALE_TAGS } from "@/i18n/config"
import { COUNTRY_BY_ISO, toE164 } from "@/lib/countries"
import { ticketPrefix } from "@/lib/airlines-catalog"
import { formatMoney } from "@/lib/proposal-math"
import {
  checkDirectDraft,
  directIssueClientPassengers,
  emitDirectIssue,
  saveDirectDraft,
  searchDirectIssueClients,
  uploadDirectProof,
} from "@/actions/direct-issue"
import type { DirectClientHit, DirectKnownPassenger } from "@/lib/direct-issue"
import {
  CABINS,
  CONTACT_ORIGINS,
  DIRECT_CURRENCIES,
  PASSENGER_TYPES,
  PAYMENT_METHODS,
  amountOf,
  directProblems,
  emptyPassenger,
  emptySegment,
  marginOf,
  type DirectPassenger,
  type DirectPayload,
  type DirectProblem,
  type DirectSegment,
} from "@/lib/direct-issue-shared"

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:bg-slate-50"
const label = "block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"
const card = "rounded-2xl border border-slate-200 bg-white p-5 space-y-4"

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error"

export function DirectIssueForm({
  id,
  initial,
  replacesReference,
}: {
  id: string
  initial: DirectPayload
  /** EMD-06 · esta emissão corrige uma anulada. */
  replacesReference?: string | null
}) {
  const { t, locale } = useI18n()
  const tag = LOCALE_TAGS[locale as keyof typeof LOCALE_TAGS] ?? "pt-PT"
  const router = useRouter()
  const airlines = useAirlineList()

  const [form, setForm] = useState<DirectPayload>(initial)
  const [save, setSave] = useState<SaveState>("idle")
  const [step, setStep] = useState<"form" | "preview">("form")
  const [previewKey, setPreviewKey] = useState(0)
  const [problems, setProblems] = useState<DirectProblem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const [busy, start] = useTransition()

  // ── guardar sozinho ──
  const latest = useRef(form)
  latest.current = form
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setSave("saving")
    const result = await saveDirectDraft(id, latest.current)
    setSave(result.ok ? "saved" : "error")
    return result.ok
  }, [id])

  const change = useCallback(
    (next: DirectPayload | ((was: DirectPayload) => DirectPayload)) => {
      setForm(next)
      setSave("dirty")
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), 2500)
    },
    [flush]
  )

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const set = <K extends keyof DirectPayload>(key: K, value: DirectPayload[K]) =>
    change((was) => ({ ...was, [key]: value }))
  const setClient = (patch: Partial<DirectPayload["client"]>) =>
    change((was) => ({ ...was, client: { ...was.client, ...patch } }))
  const setPayment = (patch: Partial<DirectPayload["payment"]>) =>
    change((was) => ({ ...was, payment: { ...was.payment, ...patch } }))
  const setPassenger = (index: number, patch: Partial<DirectPassenger>) =>
    change((was) => ({
      ...was,
      passengers: was.passengers.map((p, i) => (i === index ? { ...p, ...patch } : p)),
    }))
  const setSegment = (index: number, patch: Partial<DirectSegment>) =>
    change((was) => ({
      ...was,
      segments: was.segments.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    }))

  // ── valores ──
  const cost = amountOf(form.costText)
  const price = amountOf(form.priceText)
  const fee = amountOf(form.feeText) ?? 0
  const margin = marginOf({ cost, price, fee })

  /* O que falta, visto do browser: a mesma função que o servidor usa. */
  const localProblems = useMemo(
    () => directProblems({ ...form, cost, price, fee }, ticketPrefix),
    [form, cost, price, fee]
  )
  const shown = tried ? (problems.length ? problems : localProblems) : []
  const has = (code: DirectProblem["code"], n?: number) =>
    shown.some((p) => p.code === code && (n === undefined || p.params?.n === n))
  const bad = (on: boolean) => (on ? " border-red-400 ring-1 ring-red-300" : "")

  // ── pesquisa de cliente ──
  const [query, setQuery] = useState("")
  const [hits, setHits] = useState<DirectClientHit[]>([])
  const [searching, setSearching] = useState(false)
  const [known, setKnown] = useState<DirectKnownPassenger[]>([])

  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([])
      return
    }
    let alive = true
    setSearching(true)
    const wait = setTimeout(async () => {
      const found = await searchDirectIssueClients(query)
      if (alive) {
        setHits(found)
        setSearching(false)
      }
    }, 300)
    return () => {
      alive = false
      clearTimeout(wait)
    }
  }, [query])

  const pick = (hit: DirectClientHit) => {
    const iso = hit.country || form.client.country
    const dial = hit.dialCode || COUNTRY_BY_ISO[iso]?.dial || form.client.dialCode
    setClient({
      name: hit.name,
      email: hit.email,
      country: iso,
      dialCode: dial,
      phone: hit.phone,
      phoneE164: toE164(dial, hit.phone) ?? "",
      vipClientId: hit.kind === "vip" ? hit.id : null,
      leadId: hit.kind === "lead" ? hit.id : null,
      locale: hit.locale || "pt",
    })
    setQuery("")
    setHits([])
    void directIssueClientPassengers(hit.kind, hit.id).then(setKnown)
  }

  const fillKnown = (k: DirectKnownPassenger) =>
    change((was) => {
      const filled = { ...emptyPassenger(), ...k }
      /* Preenche a primeira linha ainda vazia; senão acrescenta uma. */
      const empty = was.passengers.findIndex((p) => !p.firstName && !p.lastName)
      return {
        ...was,
        passengers:
          empty >= 0
            ? was.passengers.map((p, i) => (i === empty ? { ...filled, ticketNumber: p.ticketNumber } : p))
            : [...was.passengers, filled],
      }
    })

  // ── comprovativo ──
  const [uploading, setUploading] = useState(false)
  const upload = async (file: File | null) => {
    if (!file) return
    setUploading(true)
    setError(null)
    const data = new FormData()
    data.set("id", id)
    data.set("file", file)
    const result = await uploadDirectProof(data)
    setUploading(false)
    if (result.ok) setPayment({ proofPath: result.path, proofName: result.name })
    else setError(result.error)
  }

  // ── pré-visualizar e emitir ──
  const preview = () =>
    start(async () => {
      setTried(true)
      setError(null)
      if (timer.current) clearTimeout(timer.current)
      const result = await checkDirectDraft(id, latest.current)
      setSave(result.ok || result.problems ? "saved" : "error")
      if (!result.ok) {
        setProblems(result.problems ?? [])
        setError(result.error)
        window.scrollTo({ top: 0, behavior: "smooth" })
        return
      }
      setProblems([])
      setPreviewKey(Date.now())
      setStep("preview")
      window.scrollTo({ top: 0 })
    })

  const emit = () =>
    start(async () => {
      setError(null)
      const result = await emitDirectIssue(id)
      if (!result.ok) {
        setProblems(result.problems ?? [])
        setError(result.error)
        if (result.problems?.length) setStep("form")
        return
      }
      router.replace(`/agente/emissao-direta/${id}`)
      router.refresh()
    })

  const money = (minor: number | null) => (minor == null ? "—" : formatMoney(minor, form.currency))
  const problemText = (p: DirectProblem) => t(`bo.direct.problems.${p.code}`, p.params ?? {})

  // ── a pré-visualização (EMD-03) ──
  if (step === "preview") {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.preview.title")}</h2>
              <p className="text-sm text-slate-500">{t("bo.direct.preview.subtitle")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={busy} onClick={() => setStep("form")}>
                {t("bo.direct.preview.back")}
              </Button>
              {/* DS-06 · a emitir: roda, a mesma largura, cliques ignorados. */}
              <Button loading={busy} loadingLabel={t("bo.direct.preview.emitting")} onClick={emit}>
                {t("bo.direct.preview.emit")}
              </Button>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-slate-500">{t("bo.direct.form.cost")}</dt>
              <dd className="font-mono">{money(cost)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">{t("bo.direct.form.price")}</dt>
              <dd className="font-mono">{money(price)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">{t("bo.direct.form.fee")}</dt>
              <dd className="font-mono">{money(fee)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">{t("bo.direct.form.margin")}</dt>
              <dd className={`font-mono font-semibold ${margin != null && margin < 0 ? "text-red-600" : "text-slate-900"}`}>
                {money(margin)}
              </dd>
            </div>
          </dl>
          {margin != null && margin < 0 && (
            <p className="text-sm font-medium text-red-600" role="alert">
              {t("bo.direct.form.marginNegative")}
            </p>
          )}
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
        </div>
        <iframe
          key={previewKey}
          title={t("bo.direct.preview.title")}
          src={`/api/bo/emissao-direta/${id}/pdf?v=${previewKey}`}
          className="h-[80vh] w-full rounded-2xl border border-slate-200 bg-white"
        />
      </div>
    )
  }

  // ── o formulário (EMD-02) ──
  return (
    <div className="space-y-5">
      {replacesReference && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {t("bo.direct.form.replaces", { reference: replacesReference })}
        </p>
      )}

      {tried && (error || shown.length > 0) && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          {error && <p className="font-semibold">{error}</p>}
          {shown.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {shown.map((p, i) => (
                <li key={`${p.code}-${i}`}>{problemText(p)}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* ── Cliente ── */}
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.form.client")}</h2>
        <div className="relative">
          <label className={label} htmlFor="emd-search">
            {t("bo.direct.form.clientSearch")}
          </label>
          <input
            id="emd-search"
            className={field}
            value={query}
            autoComplete="off"
            placeholder={t("bo.direct.form.clientSearchPlaceholder")}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query.trim().length >= 2 && (
            <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
              {hits.map((hit) => (
                <li key={`${hit.kind}-${hit.id}`}>
                  <button
                    type="button"
                    className="flex w-full flex-wrap items-baseline gap-x-2 px-3 py-2.5 text-left text-sm hover:bg-slate-50"
                    onClick={() => pick(hit)}
                  >
                    <span className="font-medium text-slate-900">{hit.name}</span>
                    {hit.kind === "vip" && (
                      <span className="rounded bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800">VIP</span>
                    )}
                    <span className="text-slate-500">
                      {[hit.email, `${hit.dialCode} ${hit.phone}`.trim()].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
              {hits.length === 0 && (
                <li className="px-3 py-2.5 text-sm text-slate-500">
                  {searching ? t("bo.direct.form.searching") : t("bo.direct.form.clientNone")}
                </li>
              )}
            </ul>
          )}
        </div>
        {(form.client.vipClientId || form.client.leadId) && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            {t(form.client.vipClientId ? "bo.direct.form.clientIsVip" : "bo.direct.form.clientExisting")}
            <button
              type="button"
              className="text-orange-700 hover:underline"
              onClick={() => {
                setClient({ vipClientId: null, leadId: null })
                setKnown([])
              }}
            >
              {t("bo.direct.form.clientUnlink")}
            </button>
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="emd-name">
              {t("bo.direct.form.name")}
            </label>
            <input
              id="emd-name"
              className={field + bad(has("clientName"))}
              value={form.client.name}
              maxLength={120}
              onChange={(e) => setClient({ name: e.target.value })}
            />
          </div>
          <div>
            <label className={label} htmlFor="emd-email">
              {t("bo.direct.form.email")}
            </label>
            <input
              id="emd-email"
              type="email"
              className={field + bad(has("clientEmail"))}
              value={form.client.email}
              maxLength={160}
              onChange={(e) => setClient({ email: e.target.value })}
            />
          </div>
          <div>
            <label className={label} htmlFor="emd-phone">
              {t("bo.direct.form.phone")}
            </label>
            <PhoneField
              id="emd-phone"
              value={{ iso: form.client.country, national: form.client.phone }}
              onChange={(next) => {
                const dial = COUNTRY_BY_ISO[next.iso]?.dial ?? form.client.dialCode
                const national = next.national.replace(/\D/g, "")
                setClient({
                  country: next.iso,
                  dialCode: dial,
                  phone: national,
                  phoneE164: toE164(dial, national) ?? "",
                })
              }}
              countryLabel={t("bo.direct.form.phoneCountry")}
              invalidText={t("bo.direct.form.phoneInvalid")}
              forceError={has("clientPhone")}
              required
              localeTag={tag}
            />
          </div>
          <div>
            <label className={label} htmlFor="emd-origin">
              {t("bo.direct.form.contactOrigin")}
            </label>
            <select
              id="emd-origin"
              className={field}
              value={form.client.contactOrigin}
              onChange={(e) => setClient({ contactOrigin: e.target.value as DirectPayload["client"]["contactOrigin"] })}
            >
              {CONTACT_ORIGINS.map((o) => (
                <option key={o} value={o}>
                  {t(`bo.direct.contactOrigins.${o}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* ── Passageiros ── */}
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.form.passengers")}</h2>
          <p className="text-xs text-slate-500">{t("bo.direct.form.passengersHint")}</p>
        </div>
        {known.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-500">{t("bo.direct.form.knownPassengers")}</span>
            {known.map((k) => (
              <button
                key={`${k.lastName}/${k.firstName}`}
                type="button"
                className="rounded-full border border-slate-300 px-3 py-1 hover:border-orange-400 hover:text-orange-700"
                onClick={() => fillKnown(k)}
              >
                + {k.firstName} {k.lastName}
              </button>
            ))}
          </div>
        )}
        <div className="space-y-3">
          {form.passengers.map((p, i) => {
            const n = i + 1
            const digits = p.ticketNumber.length
            const ticketBad =
              has("ticketMissing", n) || has("ticketLength", n) || has("ticketPrefix", n) || has("ticketRepeated", n)
            return (
              <div key={i} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <label className={label} htmlFor={`emd-p${i}-last`}>
                    P{n} · {t("bo.direct.form.lastName")}
                  </label>
                  <input
                    id={`emd-p${i}-last`}
                    className={field + bad(has("passengerName", n) && !p.lastName)}
                    value={p.lastName}
                    maxLength={80}
                    onChange={(e) => setPassenger(i, { lastName: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={label} htmlFor={`emd-p${i}-first`}>
                    {t("bo.direct.form.firstName")}
                  </label>
                  <input
                    id={`emd-p${i}-first`}
                    className={field + bad(has("passengerName", n) && !p.firstName)}
                    value={p.firstName}
                    maxLength={80}
                    onChange={(e) => setPassenger(i, { firstName: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={label} htmlFor={`emd-p${i}-birth`}>
                    {t("bo.direct.form.birthDate")}
                  </label>
                  <input
                    id={`emd-p${i}-birth`}
                    type="date"
                    className={field + bad(has("passengerBirth", n))}
                    value={p.birthDate}
                    onChange={(e) => setPassenger(i, { birthDate: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={label} htmlFor={`emd-p${i}-type`}>
                    {t("bo.direct.form.category")}
                  </label>
                  <select
                    id={`emd-p${i}-type`}
                    className={field}
                    value={p.type}
                    onChange={(e) => setPassenger(i, { type: e.target.value as DirectPassenger["type"] })}
                  >
                    {PASSENGER_TYPES.map((x) => (
                      <option key={x} value={x}>
                        {t(`bo.direct.passengerTypes.${x}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className={label} htmlFor={`emd-p${i}-ticket`}>
                    {t("bo.direct.form.ticketNumber")}
                  </label>
                  <input
                    id={`emd-p${i}-ticket`}
                    inputMode="numeric"
                    className={`${field} font-mono${bad(ticketBad)}`}
                    value={p.ticketNumber}
                    maxLength={13}
                    placeholder="0000000000000"
                    onChange={(e) => setPassenger(i, { ticketNumber: e.target.value.replace(/\D/g, "").slice(0, 13) })}
                  />
                  <p className={`mt-1 text-xs ${digits === 13 ? "text-emerald-700" : "text-slate-500"}`}>
                    {t("bo.direct.form.ticketDigits", { digits })}
                  </p>
                </div>
                {form.passengers.length > 1 && (
                  <div className="sm:col-span-12">
                    <button
                      type="button"
                      className="text-xs text-red-600 hover:underline"
                      onClick={() => set("passengers", form.passengers.filter((_, x) => x !== i))}
                    >
                      {t("bo.direct.form.removePassenger")}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <Button variant="outline" onClick={() => set("passengers", [...form.passengers, emptyPassenger()])}>
          {t("bo.direct.form.addPassenger")}
        </Button>
      </section>

      {/* ── Viagem ── */}
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.form.trip")}</h2>
        <div className="max-w-xs">
          <label className={label} htmlFor="emd-pnr">
            {t("bo.direct.form.pnr")}
          </label>
          <input
            id="emd-pnr"
            className={`${field} font-mono uppercase tracking-widest${bad(has("pnr"))}`}
            value={form.pnr}
            maxLength={6}
            placeholder="ABC123"
            onChange={(e) => set("pnr", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
          />
          <p className="mt-1 text-xs text-slate-500">{t("bo.direct.form.pnrHint")}</p>
        </div>

        {has("noSegments") && <p className="text-sm text-red-600">{t("bo.direct.problems.noSegments")}</p>}
        <div className="space-y-3">
          {form.segments.map((s, i) => {
            const n = i + 1
            const incomplete = has("segmentIncomplete", n)
            const prefix = ticketPrefix(s.carrier)
            return (
              <div key={i} className={`space-y-3 rounded-xl border p-3 ${incomplete ? "border-red-300" : "border-slate-200"}`}>
                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-2">
                    <label className={label} htmlFor={`emd-s${i}-dir`}>
                      {t("bo.direct.form.direction")}
                    </label>
                    <select
                      id={`emd-s${i}-dir`}
                      className={field}
                      value={s.direction}
                      onChange={(e) => setSegment(i, { direction: e.target.value as DirectSegment["direction"] })}
                    >
                      <option value="ida">{t("bo.direct.form.outbound")}</option>
                      <option value="volta">{t("bo.direct.form.inbound")}</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className={label} htmlFor={`emd-s${i}-carrier`}>
                      {t("bo.direct.form.carrier")}
                    </label>
                    <select
                      id={`emd-s${i}-carrier`}
                      className={field + bad(incomplete && !s.carrier)}
                      value={s.carrier}
                      onChange={(e) => setSegment(i, { carrier: e.target.value })}
                    >
                      <option value="">—</option>
                      {airlines.map((a) => (
                        <option key={a.iata} value={a.iata}>
                          {a.iata} · {a.name}
                        </option>
                      ))}
                      {s.carrier && !airlines.some((a) => a.iata === s.carrier) && (
                        <option value={s.carrier}>{s.carrier}</option>
                      )}
                    </select>
                    {s.carrier && (
                      <p className="mt-1 text-xs text-slate-500">
                        {prefix
                          ? t("bo.direct.form.carrierPrefix", { prefix })
                          : t("bo.direct.form.carrierNoPrefix")}
                      </p>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className={label} htmlFor={`emd-s${i}-flight`}>
                      {t("bo.direct.form.flightNumber")}
                    </label>
                    <input
                      id={`emd-s${i}-flight`}
                      className={`${field} font-mono${bad(incomplete && !s.flightNumber)}`}
                      value={s.flightNumber}
                      maxLength={6}
                      placeholder="1544"
                      onChange={(e) =>
                        setSegment(i, { flightNumber: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={label} htmlFor={`emd-s${i}-cabin`}>
                      {t("bo.direct.form.cabin")}
                    </label>
                    <select
                      id={`emd-s${i}-cabin`}
                      className={field}
                      value={s.cabin}
                      onChange={(e) => setSegment(i, { cabin: e.target.value as DirectSegment["cabin"] })}
                    >
                      {CABINS.map((c) => (
                        <option key={c} value={c}>
                          {t(`bo.direct.cabins.${c}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={label} htmlFor={`emd-s${i}-class`}>
                      {t("bo.direct.form.bookingClass")}
                    </label>
                    <input
                      id={`emd-s${i}-class`}
                      className={`${field} font-mono uppercase`}
                      value={s.bookingClass}
                      maxLength={1}
                      placeholder="Y"
                      onChange={(e) => setSegment(i, { bookingClass: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") })}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={label} htmlFor={`emd-s${i}-from`}>
                      {t("bo.direct.form.origin")}
                    </label>
                    <AirportField id={`emd-s${i}-from`} value={s.origin} onChange={(iata) => setSegment(i, { origin: iata })} />
                  </div>
                  <div>
                    <label className={label} htmlFor={`emd-s${i}-to`}>
                      {t("bo.direct.form.destination")}
                    </label>
                    <AirportField
                      id={`emd-s${i}-to`}
                      value={s.destination}
                      onChange={(iata) => setSegment(i, { destination: iata })}
                    />
                  </div>
                  <div>
                    <label className={label} htmlFor={`emd-s${i}-dep`}>
                      {t("bo.direct.form.departAt")}
                    </label>
                    <input
                      id={`emd-s${i}-dep`}
                      type="datetime-local"
                      className={field + bad((incomplete && !s.departAt) || has("segmentTimes", n))}
                      value={s.departAt}
                      onChange={(e) => setSegment(i, { departAt: e.target.value.slice(0, 16) })}
                    />
                  </div>
                  <div>
                    <label className={label} htmlFor={`emd-s${i}-arr`}>
                      {t("bo.direct.form.arriveAt")}
                    </label>
                    <input
                      id={`emd-s${i}-arr`}
                      type="datetime-local"
                      className={field + bad(incomplete && !s.arriveAt)}
                      value={s.arriveAt}
                      onChange={(e) => setSegment(i, { arriveAt: e.target.value.slice(0, 16) })}
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-500">{t("bo.direct.form.localTimes")}</p>
                <div className="grid gap-3 sm:grid-cols-4">
                  {(
                    [
                      ["cabinPieces", "bo.direct.form.cabinPieces", 9],
                      ["cabinKg", "bo.direct.form.cabinKg", 99],
                      ["checkedPieces", "bo.direct.form.checkedPieces", 9],
                      ["checkedKg", "bo.direct.form.checkedKg", 99],
                    ] as const
                  ).map(([key, labelKey, max]) => (
                    <div key={key}>
                      <label className={label} htmlFor={`emd-s${i}-${key}`}>
                        {t(labelKey)}
                      </label>
                      <input
                        id={`emd-s${i}-${key}`}
                        type="number"
                        min={0}
                        max={max}
                        className={field}
                        value={s.baggage[key]}
                        onChange={(e) =>
                          setSegment(i, {
                            baggage: {
                              ...s.baggage,
                              [key]: key.endsWith("Kg")
                                ? e.target.value
                                : Math.min(9, Math.max(0, Math.round(Number(e.target.value) || 0))),
                            },
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
                {form.segments.length > 1 && (
                  <button
                    type="button"
                    className="text-xs text-red-600 hover:underline"
                    onClick={() => set("segments", form.segments.filter((_, x) => x !== i))}
                  >
                    {t("bo.direct.form.removeSegment")}
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              /* O voo novo da ida entra antes da volta: é a ordem do bilhete. */
              const firstBack = form.segments.findIndex((s) => s.direction === "volta")
              const next = [...form.segments]
              next.splice(firstBack < 0 ? next.length : firstBack, 0, emptySegment("ida"))
              set("segments", next)
            }}
          >
            {t("bo.direct.form.addOutbound")}
          </Button>
          <Button variant="outline" onClick={() => set("segments", [...form.segments, emptySegment("volta")])}>
            {t("bo.direct.form.addInbound")}
          </Button>
        </div>
      </section>

      {/* ── Valores ── */}
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.form.amounts")}</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className={label} htmlFor="emd-currency">
              {t("bo.direct.form.currency")}
            </label>
            <select id="emd-currency" className={field} value={form.currency} onChange={(e) => set("currency", e.target.value)}>
              {DIRECT_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          {(
            [
              ["costText", "bo.direct.form.cost", "bo.direct.form.costHint", has("cost")],
              ["priceText", "bo.direct.form.price", "bo.direct.form.priceHint", has("price")],
              ["feeText", "bo.direct.form.fee", "bo.direct.form.feeHint", false],
            ] as const
          ).map(([key, labelKey, hintKey, wrong]) => (
            <div key={key}>
              <label className={label} htmlFor={`emd-${key}`}>
                {t(labelKey)}
              </label>
              <input
                id={`emd-${key}`}
                inputMode="decimal"
                className={`${field} font-mono text-right${bad(wrong)}`}
                value={form[key]}
                maxLength={20}
                placeholder="0,00"
                onChange={(e) => set(key, e.target.value)}
              />
              <p className="mt-1 text-xs text-slate-500">{t(hintKey)}</p>
            </div>
          ))}
        </div>
        <div
          className={`rounded-xl border p-3 text-sm ${
            margin != null && margin < 0 ? "border-red-300 bg-red-50 text-red-700" : "border-slate-200 bg-slate-50 text-slate-700"
          }`}
          role={margin != null && margin < 0 ? "alert" : undefined}
        >
          <span className="font-semibold">{t("bo.direct.form.margin")}:</span>{" "}
          <span className="font-mono font-semibold">{money(margin)}</span>
          <span className="ml-2 text-xs">{t("bo.direct.form.marginFormula")}</span>
          {margin != null && margin < 0 && <p className="mt-1 font-medium">{t("bo.direct.form.marginNegative")}</p>}
        </div>
      </section>

      {/* ── Pagamento ── */}
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.form.payment")}</h2>
        <div className={`flex flex-wrap gap-3${has("paymentStatus") ? " rounded-lg ring-1 ring-red-300 p-2" : ""}`}>
          {(["paid", "receivable"] as const).map((status) => (
            <label
              key={status}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm ${
                form.payment.status === status ? "border-orange-500 bg-orange-50 text-orange-800" : "border-slate-300"
              }`}
            >
              <input
                type="radio"
                name="emd-payment"
                checked={form.payment.status === status}
                onChange={() => setPayment({ status })}
              />
              {t(`bo.direct.paymentStatus.${status}`)}
            </label>
          ))}
        </div>
        {form.payment.status === "paid" && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={label} htmlFor="emd-method">
                {t("bo.direct.form.method")}
              </label>
              <select
                id="emd-method"
                className={field + bad(has("paymentMethod"))}
                value={form.payment.method}
                onChange={(e) => setPayment({ method: e.target.value as DirectPayload["payment"]["method"] })}
              >
                <option value="">—</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`bo.direct.methods.${m}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="emd-paydate">
                {t("bo.direct.form.paymentDate")}
              </label>
              <input
                id="emd-paydate"
                type="date"
                className={field + bad(has("paymentDate"))}
                value={form.payment.date}
                onChange={(e) => setPayment({ date: e.target.value })}
              />
            </div>
            <div>
              <label className={label} htmlFor="emd-payref">
                {t("bo.direct.form.paymentReference")}
              </label>
              <input
                id="emd-payref"
                className={field}
                value={form.payment.reference}
                maxLength={80}
                onChange={(e) => setPayment({ reference: e.target.value })}
              />
            </div>
            <div className="sm:col-span-3">
              <label className={label} htmlFor="emd-proof">
                {t("bo.direct.form.proof")}
              </label>
              {form.payment.proofPath ? (
                <p className="flex flex-wrap items-center gap-3 text-sm">
                  <a
                    className="text-orange-700 hover:underline"
                    href={`/api/bo/emissao-direta/${id}/comprovativo`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {form.payment.proofName || t("bo.direct.form.proof")}
                  </a>
                  <button
                    type="button"
                    className="text-xs text-red-600 hover:underline"
                    onClick={() => setPayment({ proofPath: "", proofName: "" })}
                  >
                    {t("bo.direct.form.proofRemove")}
                  </button>
                </p>
              ) : (
                <input
                  id="emd-proof"
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  disabled={uploading}
                  className="block text-sm"
                  onChange={(e) => void upload(e.target.files?.[0] ?? null)}
                />
              )}
              <p className="mt-1 text-xs text-slate-500">
                {uploading ? t("bo.direct.form.proofUploading") : t("bo.direct.form.proofHint")}
              </p>
            </div>
          </div>
        )}
        {form.payment.status === "receivable" && (
          <div className="max-w-xs">
            <label className={label} htmlFor="emd-expected">
              {t("bo.direct.form.expectedDate")}
            </label>
            <input
              id="emd-expected"
              type="date"
              className={field + bad(has("expectedDate"))}
              value={form.payment.expectedDate}
              onChange={(e) => setPayment({ expectedDate: e.target.value })}
            />
            <p className="mt-1 text-xs text-slate-500">{t("bo.direct.form.receivableHint")}</p>
          </div>
        )}
      </section>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-4 backdrop-blur">
        <p className="text-sm text-slate-500" role="status">
          {t(`bo.direct.form.save.${save}`)}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy || save === "saving"} onClick={() => void flush()}>
            {t("bo.direct.form.saveNow")}
          </Button>
          <Button disabled={busy} onClick={preview}>
            {busy ? t("bo.direct.form.checking") : t("bo.direct.form.preview")}
          </Button>
        </div>
      </div>
    </div>
  )
}
