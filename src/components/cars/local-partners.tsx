"use client"

/**
 * WeeFly Pro · CAR1-00, CAR1-01, CAR1-07 · os ecrãs dos parceiros locais: o
 * formulário do pedido (agente de país ou Admin), os documentos, a decisão do
 * Admin WeeFly e os produtos de uma empresa.
 */

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { useI18n, useT } from "@/i18n/provider"
import { LOCALE_TAGS } from "@/i18n/config"
import { CarPhone, field, phoneFull, phoneValue, useRun } from "@/components/cars/ui"
import {
  approveLocalPartnerRequest,
  createLocalPartnerRequest,
  decideLocalPartnerRequest,
  localPartnerDocumentUrl,
  resubmitLocalPartnerRequest,
  setPartnerProducts,
  setPartnerTest,
  type LocalPartnerResult,
} from "@/actions/local-partners"
import { COUNTRIES, countryName } from "@/lib/countries"
import { LOCAL_PARTNER_DOC_KINDS, PARTNER_PRODUCTS, REQUESTABLE_PRODUCTS, type LocalPartnerStatus } from "@/lib/cars/shared"

const card = "rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
const label = "block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1"
const primary = "min-h-[44px] rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
const secondary = "min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
const bad = (on: boolean) => (on ? " border-red-400 ring-1 ring-red-300" : "")

export function LocalPartnerStatusPill({ status }: { status: LocalPartnerStatus }) {
  const t = useT()
  const tone =
    status === "approved" ? "bg-emerald-100 text-emerald-800" : status === "rejected" ? "bg-red-100 text-red-800" : status === "more_data" ? "bg-sky-100 text-sky-800" : "bg-amber-100 text-amber-800"
  return <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`} data-status={status}>{t(`bo.localPartners.status.${status}`)}</span>
}

export interface LocalPartnerFormValues {
  id?: string
  country: string
  commercialName: string
  legalName: string
  nif: string
  city: string
  address: string
  contactName: string
  contactEmail: string
  contactPhone: string
  notes: string
}

const TEXT_FIELDS: { key: keyof LocalPartnerFormValues; max: number; wide?: boolean; type?: string }[] = [
  { key: "commercialName", max: 120 },
  { key: "legalName", max: 200 },
  { key: "nif", max: 40 },
  { key: "city", max: 80 },
  { key: "address", max: 300, wide: true },
  { key: "contactName", max: 120 },
  { key: "contactEmail", max: 120, type: "email" },
]

/** CAR1-00 · "Criar parceiro". `fixedCountry`: o país do agente; sem ele (Admin), escolhe-se. */
export function LocalPartnerForm({
  initial,
  fixedCountry,
  backHref,
  detailHref,
}: {
  initial: LocalPartnerFormValues
  fixedCountry: string | null
  backHref: string
  /** Para onde ir depois de criar: `<detailHref>/<id>`. */
  detailHref: string
}) {
  const { t, locale } = useI18n()
  const router = useRouter()
  const { pending, run, note } = useRun<LocalPartnerResult>()
  const [form, setForm] = useState(initial)
  const [phone, setPhone] = useState(() => phoneValue(initial.contactPhone))
  const [fields, setFields] = useState<string[]>([])
  const has = (k: string) => fields.includes(k)
  const tag = LOCALE_TAGS[locale]
  const resubmit = Boolean(initial.id)

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        data.set("contactPhone", phoneFull(phone))
        if (initial.id) data.set("id", initial.id)
        run(
          () => (resubmit ? resubmitLocalPartnerRequest(data) : createLocalPartnerRequest(data)),
          (r) => {
            setFields(r.ok ? [] : (r.fields ?? []))
            if (r.ok && r.id) router.push(`${detailHref}/${r.id}`)
          }
        )
      }}
    >
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.form.company")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {TEXT_FIELDS.slice(0, 5).map((f) => (
            <div key={f.key} className={f.wide ? "sm:col-span-2" : undefined}>
              <label className={label} htmlFor={`lp-${f.key}`}>{t(`bo.localPartners.form.${f.key}`)}</label>
              <input id={`lp-${f.key}`} name={f.key} className={field + bad(has(f.key))} value={form[f.key] ?? ""} maxLength={f.max} onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))} />
            </div>
          ))}
          <div>
            <label className={label} htmlFor="lp-country">{t("bo.localPartners.form.country")}</label>
            {fixedCountry ? (
              <>
                <input type="hidden" name="country" value={fixedCountry} />
                <p id="lp-country" className="flex min-h-[44px] items-center rounded-lg bg-slate-100 px-3 text-sm font-semibold text-slate-800" suppressHydrationWarning>{countryName(fixedCountry, tag)}</p>
              </>
            ) : (
              <select id="lp-country" name="country" className={field + bad(has("country"))} value={form.country} onChange={(e) => setForm((v) => ({ ...v, country: e.target.value }))}>
                <option value="">—</option>
                {COUNTRIES.map((c) => <option key={c.iso} value={c.iso} suppressHydrationWarning>{countryName(c.iso, tag)}</option>)}
              </select>
            )}
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.form.contact")}</h2>
        <p className="text-sm text-slate-600">{t("bo.localPartners.form.contactHint")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {TEXT_FIELDS.slice(5).map((f) => (
            <div key={f.key}>
              <label className={label} htmlFor={`lp-${f.key}`}>{t(`bo.localPartners.form.${f.key}`)}</label>
              <input id={`lp-${f.key}`} name={f.key} type={f.type ?? "text"} className={field + bad(has(f.key))} value={form[f.key] ?? ""} maxLength={f.max} onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))} />
            </div>
          ))}
          <CarPhone id="lp-contactPhone" label={t("bo.localPartners.form.contactPhone")} value={phone} onChange={setPhone} error={has("contactPhone")} />
        </div>
      </section>

      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.form.product")}</h2>
        <p className="text-sm text-slate-600">{t("bo.localPartners.form.productHint")}</p>
        <div className="flex flex-wrap gap-3">
          {REQUESTABLE_PRODUCTS.map((p) => (
            <label key={p} className="flex min-h-[44px] items-center gap-2 rounded-lg border border-orange-500 bg-orange-50 px-4 text-sm font-semibold text-orange-800">
              <input type="checkbox" name="products" value={p} defaultChecked className="h-4 w-4" />
              {t(`bo.localPartners.product.${p}`)}
            </label>
          ))}
        </div>
      </section>

      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.form.documents")}</h2>
        <p className="text-sm text-slate-600">{t("bo.localPartners.form.documentsHint")}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {LOCAL_PARTNER_DOC_KINDS.map((kind) => (
            <div key={kind}>
              <label className={label} htmlFor={`lp-doc-${kind}`}>{t(`bo.localPartners.doc.${kind}`)}</label>
              <input id={`lp-doc-${kind}`} name={`doc_${kind}`} type="file" accept="application/pdf,image/png,image/jpeg" className="block w-full text-sm" />
            </div>
          ))}
        </div>
        <div>
          <label className={label} htmlFor="lp-notes">{t("bo.localPartners.form.notes")}</label>
          <textarea id="lp-notes" name="notes" className={`${field} min-h-[88px]`} maxLength={1000} value={form.notes} onChange={(e) => setForm((v) => ({ ...v, notes: e.target.value }))} />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={primary} disabled={pending}>{resubmit ? t("bo.localPartners.form.resubmit") : t("bo.localPartners.form.submit")}</button>
        <Link href={backHref} className={`${secondary} inline-flex items-center`}>{t("bo.cars.common.back")}</Link>
        {note}
      </div>
    </form>
  )
}

export function LocalPartnerDocs({ documents }: { documents: { id: string; kind: string; fileName: string }[] }) {
  const t = useT()
  const { pending, run, note } = useRun<LocalPartnerResult>()
  if (documents.length === 0) return <p className="text-sm text-slate-500">{t("bo.localPartners.doc.none")}</p>
  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {documents.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="min-w-0 break-all"><span className="font-semibold text-slate-900">{t(`bo.localPartners.doc.${d.kind}`)}</span> · {d.fileName}</span>
            <button
              type="button"
              className={secondary}
              disabled={pending}
              onClick={() => run(() => localPartnerDocumentUrl(d.id), (r) => { if (r.ok && r.url) window.open(r.url, "_blank", "noopener") })}
            >
              {t("bo.localPartners.doc.open")}
            </button>
          </li>
        ))}
      </ul>
      {note}
    </div>
  )
}

/** CAR1-00 · Aprovar (escolhendo os produtos), Recusar com motivo, Pedir mais dados. */
export function LocalPartnerDecision({ requestId, proposedSlug, hostSuffix, requested }: { requestId: string; proposedSlug: string; hostSuffix: string; requested: string[] }) {
  const t = useT()
  const { pending, run, note } = useRun<LocalPartnerResult>()
  const [products, setProducts] = useState<string[]>(requested)
  const [slug, setSlug] = useState(proposedSlug)
  const [text, setText] = useState("")
  const [fields, setFields] = useState<string[]>([])
  const toggle = (p: string) => setProducts((list) => (list.includes(p) ? list.filter((x) => x !== p) : [...list, p]))
  const after = (r: LocalPartnerResult) => setFields(r.ok ? [] : (r.fields ?? []))

  return (
    <section className={card}>
      <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.decision.title")}</h2>

      <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
        <p className="text-sm font-semibold text-slate-900">{t("bo.localPartners.decision.approveTitle")}</p>
        <fieldset className={`flex flex-wrap gap-2 rounded-lg ${fields.includes("products") ? "ring-1 ring-red-300 p-2" : ""}`}>
          <legend className={label}>{t("bo.localPartners.decision.products")}</legend>
          {PARTNER_PRODUCTS.map((p) => (
            <label key={p} className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-3 text-sm ${products.includes(p) ? "border-orange-500 bg-orange-50 text-orange-800" : "border-slate-300 bg-white"}`}>
              <input type="checkbox" className="h-4 w-4" checked={products.includes(p)} onChange={() => toggle(p)} />
              {t(`bo.localPartners.product.${p}`)}
            </label>
          ))}
        </fieldset>
        <div>
          <label className={label} htmlFor="lp-slug">{t("bo.localPartners.decision.slug")}</label>
          <div className="flex flex-wrap items-center gap-2">
            <input id="lp-slug" className={`${field} max-w-xs font-mono${bad(fields.includes("slug"))}`} value={slug} maxLength={30} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} />
            <span className="font-mono text-sm text-slate-600">{hostSuffix}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">{t("bo.localPartners.decision.slugHint")}</p>
        </div>
        <button type="button" className={primary} disabled={pending} onClick={() => run(() => approveLocalPartnerRequest({ id: requestId, products, slug }), after)}>
          {t("bo.localPartners.decision.approve")}
        </button>
      </div>

      <div className="space-y-3 rounded-lg border border-slate-200 p-4">
        <label className={label} htmlFor="lp-note">{t("bo.localPartners.decision.note")}</label>
        <textarea id="lp-note" className={`${field} min-h-[88px]${bad(fields.includes("note"))}`} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} disabled={pending} onClick={() => run(() => decideLocalPartnerRequest({ id: requestId, decision: "more_data", note: text }), after)}>
            {t("bo.localPartners.decision.moreData")}
          </button>
          <button type="button" className="min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50" disabled={pending} onClick={() => run(() => decideLocalPartnerRequest({ id: requestId, decision: "rejected", note: text }), after)}>
            {t("bo.localPartners.decision.reject")}
          </button>
        </div>
      </div>
      {note}
    </section>
  )
}

/** CAR1-01, CAR1-07 · os produtos de uma empresa e a marca "empresa de teste". Só o Admin WeeFly. */
export function PartnerProducts({ partnerId, products, isTest, locked }: { partnerId: string; products: string[]; isTest: boolean; locked: boolean }) {
  const t = useT()
  const { pending, run, note } = useRun<LocalPartnerResult>()
  const [list, setList] = useState<string[]>(products)
  const toggle = (p: string) => setList((l) => (l.includes(p) ? l.filter((x) => x !== p) : [...l, p]))
  return (
    <section className={card}>
      <h2 className="text-base font-semibold text-slate-900">{t("bo.localPartners.products.title")}</h2>
      <p className="text-sm text-slate-600">{locked ? t("bo.localPartners.products.locked") : t("bo.localPartners.products.hint")}</p>
      <div className="flex flex-wrap gap-2">
        {PARTNER_PRODUCTS.map((p) => (
          <label key={p} className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-3 text-sm ${list.includes(p) ? "border-orange-500 bg-orange-50 text-orange-800" : "border-slate-300 bg-white"}`}>
            <input type="checkbox" className="h-4 w-4" checked={list.includes(p)} disabled={locked || pending} onChange={() => toggle(p)} />
            {t(`bo.localPartners.product.${p}`)}
          </label>
        ))}
      </div>
      {!locked && (
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" className={primary} disabled={pending} onClick={() => run(() => setPartnerProducts({ partnerId, products: list }))}>
            {t("bo.localPartners.products.save")}
          </button>
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-800">
            <input type="checkbox" className="h-4 w-4" checked={isTest} disabled={pending} onChange={(e) => run(() => setPartnerTest({ partnerId, isTest: e.target.checked }))} />
            {t("bo.localPartners.test.label")}
          </label>
        </div>
      )}
      {note}
    </section>
  )
}
