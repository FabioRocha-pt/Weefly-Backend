"use client"

/**
 * WeeFly Pro Cars · A1/A2/A13 · os ecrãs de quem regista e de quem decide:
 * o formulário do registo, os documentos, a decisão do Admin WeeFly, a
 * permissão dos parceiros de país e a ficha de uma empresa no Admin.
 */

import { useState } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { COUNTRIES, countryName } from "@/lib/countries"
import { LOCALE_TAGS } from "@/i18n/config"
import { useI18n } from "@/i18n/provider"
import { toSubdomain } from "@/lib/subdomain"
import {
  approveCarRequest,
  carDocumentUrl,
  decideCarRequest,
  removeCarDocument,
  resetCarStaffPasswordByMaster,
  resubmitCarRequest,
  setCarRegistrar,
  submitCarRequest,
  updateCarCompanyAdmin,
  updateCarRequest,
  uploadCarDocument,
  type CarAdminResult,
  type CarCredentials,
} from "@/actions/cars-admin"
import {
  CAR_DOC_KINDS,
  CAR_DOC_REQUIRED,
  CAR_PLANS,
  EMPTY_CAR_REQUEST,
  type CarDocKind,
  type CarDocument,
  type CarRequestInput,
  type CarStaffMember,
} from "@/lib/cars/shared"
import { CarPhone, CredentialsBox, field, phoneFull, phoneValue, useRun } from "@/components/cars/ui"

/* ── A1 · o formulário do registo ─────────────────────────────────────────── */

export function CarRequestForm({
  requestId,
  initial,
  basePath,
  hostSuffix,
  disabled = false,
}: {
  requestId?: string
  initial?: CarRequestInput
  /** Para onde ir depois de criar: `<basePath>/<id>`, onde se juntam os documentos. */
  basePath: string
  /** ".weefly.africa", para mostrar o endereço enquanto se escreve. */
  hostSuffix: string
  disabled?: boolean
}) {
  const { t, locale } = useI18n()
  const router = useRouter()
  const { pending, run, note } = useRun<CarAdminResult>()
  const [v, setV] = useState<CarRequestInput>(initial ?? EMPTY_CAR_REQUEST)
  const [contactPhone, setContactPhone] = useState(phoneValue(initial?.contactPhone))
  const [publicPhone, setPublicPhone] = useState(phoneValue(initial?.publicPhone))
  const [whatsapp, setWhatsapp] = useState(phoneValue(initial?.publicWhatsapp))
  const [bad, setBad] = useState<string[]>([])
  const tag = LOCALE_TAGS[locale]

  const set = (key: keyof CarRequestInput) => (e: { target: { value: string } }) => {
    setV((prev) => ({ ...prev, [key]: e.target.value }))
    setBad((prev) => prev.filter((k) => k !== key))
  }
  const text = (key: keyof CarRequestInput, opts: { required?: boolean; type?: string; span?: boolean } = {}) => (
    <label className={`text-sm space-y-1 ${opts.span ? "md:col-span-2" : ""}`}>
      <span className="text-slate-600">
        {t(`bo.cars.form.${key}`)}
        {opts.required ? " *" : ""}
      </span>
      <input
        className={`${field} ${bad.includes(key) ? "border-red-500" : ""}`}
        type={opts.type ?? "text"}
        value={v[key]}
        disabled={disabled}
        onChange={set(key)}
      />
    </label>
  )

  const submit = () => {
    const payload: CarRequestInput = {
      ...v,
      contactPhone: phoneFull(contactPhone),
      publicPhone: phoneFull(publicPhone),
      publicWhatsapp: phoneFull(whatsapp),
    }
    run(
      () => (requestId ? updateCarRequest(requestId, payload) : submitCarRequest(payload)),
      (result) => {
        if (!result.ok) setBad(result.fields ?? [])
        else if (!requestId && result.id) router.push(`${basePath}/${result.id}`)
      }
    )
  }

  const group = "rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
  const grid = "grid grid-cols-1 md:grid-cols-2 gap-4"
  return (
    <div className="space-y-5">
      <section className={group}>
        <h2 className="font-semibold text-slate-900">{t("bo.cars.form.sectionCompany")}</h2>
        <div className={grid}>
          {text("commercialName", { required: true })}
          {text("legalName", { required: true })}
          {text("nif", { required: true })}
          {text("commercialRegistry")}
          {text("licenceNumber")}
          {text("licenceValidUntil", { type: "date" })}
          <label className="text-sm space-y-1">
            <span className="text-slate-600">{t("bo.cars.form.country")} *</span>
            <select className={field} value={v.country} disabled={disabled} onChange={set("country")}>
              {COUNTRIES.map((c) => (
                <option key={c.iso} value={c.iso}>
                  {countryName(c.iso, tag)}
                </option>
              ))}
            </select>
          </label>
          {text("region")}
          {text("city", { required: true })}
          {text("address", { required: true })}
          {text("carsCount", { type: "number" })}
          {text("shopsCount", { type: "number" })}
        </div>
      </section>

      <section className={group}>
        <h2 className="font-semibold text-slate-900">{t("bo.cars.form.sectionContact")}</h2>
        <p className="text-sm text-slate-500">{t("bo.cars.form.contactHint")}</p>
        <div className={grid}>
          {text("contactName", { required: true })}
          {text("contactRole")}
          {text("contactEmail", { required: true, type: "email" })}
          <CarPhone
            id="car-contact-phone"
            label={`${t("bo.cars.form.contactPhone")} *`}
            value={contactPhone}
            onChange={setContactPhone}
            error={bad.includes("contactPhone")}
            disabled={disabled}
          />
        </div>
      </section>

      <section className={group}>
        <h2 className="font-semibold text-slate-900">{t("bo.cars.form.sectionPublic")}</h2>
        <div className={grid}>
          {text("publicEmail", { type: "email" })}
          <CarPhone id="car-public-phone" label={t("bo.cars.form.publicPhone")} value={publicPhone} onChange={setPublicPhone} error={bad.includes("publicPhone")} disabled={disabled} />
          <CarPhone id="car-public-whatsapp" label={t("bo.cars.form.publicWhatsapp")} value={whatsapp} onChange={setWhatsapp} error={bad.includes("publicWhatsapp")} disabled={disabled} />
          <label className="text-sm space-y-1">
            <span className="text-slate-600">{t("bo.cars.form.desiredSlug")}</span>
            <input
              className={`${field} ${bad.includes("desiredSlug") ? "border-red-500" : ""}`}
              value={v.desiredSlug}
              disabled={disabled}
              placeholder={toSubdomain(v.commercialName)}
              onChange={(e) => set("desiredSlug")({ target: { value: e.target.value.toLowerCase() } })}
            />
            <span className="block text-xs text-slate-500">
              {(v.desiredSlug || toSubdomain(v.commercialName) || "…") + hostSuffix}
            </span>
          </label>
          <label className="text-sm space-y-1 md:col-span-2">
            <span className="text-slate-600">{t("bo.cars.form.notes")}</span>
            <textarea className={`${field} min-h-[88px]`} value={v.notes} disabled={disabled} maxLength={1000} onChange={set("notes")} />
          </label>
        </div>
      </section>

      {!disabled && (
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={pending} onClick={submit}>
            {t(requestId ? "bo.cars.form.save" : "bo.cars.form.submit")}
          </Button>
          {!requestId && <span className="text-sm text-slate-500">{t("bo.cars.form.docsNext")}</span>}
          {note}
        </div>
      )}
    </div>
  )
}

/* ── A1 · os documentos ───────────────────────────────────────────────────── */

export function CarDocuments({
  requestId,
  documents,
  open,
  canResubmit,
}: {
  requestId: string
  documents: CarDocument[]
  /** O registo ainda aceita documentos. */
  open: boolean
  canResubmit: boolean
}) {
  const { t } = useI18n()
  const { pending, run, note } = useRun<CarAdminResult>()
  const [kind, setKind] = useState<CarDocKind>("commercial_registry")
  const [fileKey, setFileKey] = useState(0)
  const have = new Set(documents.map((d) => d.kind))
  const missing = CAR_DOC_REQUIRED.filter((k) => !have.has(k))

  const view = (id: string) =>
    run(
      () => carDocumentUrl(id),
      (result) => {
        if (result.ok && result.url) window.open(result.url, "_blank", "noopener")
      }
    )

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <h2 className="font-semibold text-slate-900">{t("bo.cars.docs.title")}</h2>
      {missing.length > 0 && (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {t("bo.cars.docs.missing", { list: missing.map((k) => t(`bo.cars.docs.kind.${k}`)).join(", ") })}
        </p>
      )}
      {documents.length === 0 ? (
        <p className="text-sm text-slate-500">{t("bo.cars.docs.empty")}</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <span className="font-medium text-slate-900">{t(`bo.cars.docs.kind.${d.kind}`)}</span>
                <span className="text-slate-500"> · {d.fileName} · {(d.sizeBytes / 1024).toFixed(0)} KB</span>
              </span>
              <span className="flex gap-2">
                <Button size="sm" variant="outline" disabled={pending} onClick={() => view(d.id)}>
                  {t("bo.cars.docs.view")}
                </Button>
                {open && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => {
                      if (window.confirm(t("bo.cars.docs.removeConfirm"))) run(() => removeCarDocument(d.id))
                    }}
                  >
                    {t("bo.cars.docs.remove")}
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {open && (
        <form
          className="grid grid-cols-1 md:grid-cols-[1fr,2fr,auto] gap-3 items-end"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            data.set("requestId", requestId)
            data.set("kind", kind)
            run(() => uploadCarDocument(data), (result) => result.ok && setFileKey((k) => k + 1))
          }}
        >
          <label className="text-sm space-y-1">
            <span className="text-slate-600">{t("bo.cars.docs.kindLabel")}</span>
            <select className={field} value={kind} onChange={(e) => setKind(e.target.value as CarDocKind)}>
              {CAR_DOC_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`bo.cars.docs.kind.${k}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm space-y-1">
            <span className="text-slate-600">{t("bo.cars.docs.file")}</span>
            <input key={fileKey} className={field} type="file" name="file" accept="application/pdf,image/png,image/jpeg" required />
          </label>
          <Button type="submit" disabled={pending}>
            {t("bo.cars.docs.upload")}
          </Button>
        </form>
      )}
      {canResubmit && (
        <Button disabled={pending} onClick={() => run(() => resubmitCarRequest(requestId))}>
          {t("bo.cars.docs.resubmit")}
        </Button>
      )}
      {note}
    </section>
  )
}

/* ── A2 · a decisão do Admin WeeFly ───────────────────────────────────────── */

export function CarDecision({
  requestId,
  status,
  suggestedSlug,
  hostSuffix,
  missingDocs,
}: {
  requestId: string
  status: "pending" | "more_docs"
  suggestedSlug: string
  hostSuffix: string
  missingDocs: number
}) {
  const { t } = useI18n()
  const { pending, run, note } = useRun<CarAdminResult>()
  const [slug, setSlug] = useState(suggestedSlug)
  const [plan, setPlan] = useState("base")
  const [text, setText] = useState("")
  const [credentials, setCredentials] = useState<CarCredentials | null>(null)

  if (credentials) return <CredentialsBox credentials={credentials} />

  return (
    <section className="rounded-2xl border border-slate-300 bg-slate-50 p-5 space-y-5">
      <h2 className="font-semibold text-slate-900">{t("bo.cars.decision.title")}</h2>

      {status === "pending" ? (
        <div className="space-y-3">
          {missingDocs > 0 && <p className="text-sm text-amber-800">{t("bo.cars.decision.missingDocs", { count: missingDocs })}</p>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <label className="text-sm space-y-1">
              <span className="text-slate-600">{t("bo.cars.decision.slug")}</span>
              <input className={field} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
              <span className="block text-xs text-slate-500">{(slug || "…") + hostSuffix}</span>
            </label>
            <label className="text-sm space-y-1">
              <span className="text-slate-600">{t("bo.cars.decision.plan")}</span>
              <select className={field} value={plan} onChange={(e) => setPlan(e.target.value)}>
                {CAR_PLANS.map((p) => (
                  <option key={p} value={p}>
                    {t(`bo.cars.plan.${p}`)}
                  </option>
                ))}
              </select>
              <span className="block text-xs text-slate-500">{t("bo.cars.decision.planHint")}</span>
            </label>
            <Button
              disabled={pending}
              onClick={() => {
                if (!window.confirm(t("bo.cars.decision.approveConfirm", { host: slug + hostSuffix }))) return
                run(
                  () => approveCarRequest({ id: requestId, slug, plan }),
                  (result) => result.ok && result.credentials && setCredentials(result.credentials)
                )
              }}
            >
              {t("bo.cars.decision.approve")}
            </Button>
          </div>
          <p className="text-xs text-slate-500">{t("bo.cars.decision.certificateHint")}</p>
        </div>
      ) : (
        <p className="text-sm text-slate-600">{t("bo.cars.decision.waitingDocs")}</p>
      )}

      <div className="space-y-2">
        <label className="block text-sm space-y-1">
          <span className="text-slate-600">{t("bo.cars.decision.note")}</span>
          <textarea className={`${field} min-h-[72px]`} value={text} maxLength={800} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          {status === "pending" && (
            <Button variant="outline" disabled={pending} onClick={() => run(() => decideCarRequest({ id: requestId, decision: "more_docs", note: text }))}>
              {t("bo.cars.decision.moreDocs")}
            </Button>
          )}
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => {
              if (window.confirm(t("bo.cars.decision.rejectConfirm"))) run(() => decideCarRequest({ id: requestId, decision: "rejected", note: text }))
            }}
          >
            {t("bo.cars.decision.reject")}
          </Button>
        </div>
      </div>
      {note}
    </section>
  )
}

/* ── A1 · a permissão dos parceiros de país ───────────────────────────────── */

export function CarRegistrarToggles({
  partners,
}: {
  partners: { id: string; name: string; country: string | null; carsRegistrar: boolean }[]
}) {
  const { t } = useI18n()
  const { pending, run, note } = useRun<CarAdminResult>()
  if (partners.length === 0) return <p className="text-sm text-slate-500">{t("bo.cars.registrar.empty")}</p>
  return (
    <div className="space-y-2">
      <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
        {partners.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2">
            <span>
              <span className="font-medium text-slate-900">{p.name}</span>
              {p.country && <span className="text-slate-500"> · {p.country}</span>}
            </span>
            <label className="flex min-h-[44px] items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={p.carsRegistrar}
                disabled={pending}
                onChange={(e) => run(() => setCarRegistrar({ partnerId: p.id, on: e.target.checked }))}
              />
              <span className="text-slate-600">{t("bo.cars.registrar.toggle")}</span>
            </label>
          </li>
        ))}
      </ul>
      {note}
    </div>
  )
}

/* ── A2/A13 · a ficha de uma empresa no Admin ─────────────────────────────── */

export function CarCompanyAdminPanel({
  company,
  staff,
}: {
  company: { id: string; plan: string | null; status: "active" | "suspended"; suspendReason: string | null; poweredByWeefly: boolean }
  staff: CarStaffMember[]
}) {
  const { t } = useI18n()
  const { pending, run, note } = useRun<CarAdminResult>()
  const [plan, setPlan] = useState(company.plan ?? "")
  const [reason, setReason] = useState("")
  const [credentials, setCredentials] = useState<CarCredentials | null>(null)

  return (
    <section className="rounded-2xl border border-slate-300 bg-slate-50 p-5 space-y-5">
      <h2 className="font-semibold text-slate-900">{t("bo.cars.companyAdmin.title")}</h2>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
        <label className="text-sm space-y-1">
          <span className="text-slate-600">{t("bo.cars.decision.plan")}</span>
          <select className={field} value={plan} onChange={(e) => setPlan(e.target.value)}>
            <option value="">{t("bo.cars.plan.none")}</option>
            {CAR_PLANS.map((p) => (
              <option key={p} value={p}>
                {t(`bo.cars.plan.${p}`)}
              </option>
            ))}
          </select>
        </label>
        <Button variant="outline" disabled={pending} onClick={() => run(() => updateCarCompanyAdmin({ companyId: company.id, plan }))}>
          {t("bo.cars.companyAdmin.savePlan")}
        </Button>
        <label className="flex min-h-[44px] items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={company.poweredByWeefly}
            disabled={pending}
            onChange={(e) => run(() => updateCarCompanyAdmin({ companyId: company.id, poweredByWeefly: e.target.checked }))}
          />
          <span className="text-slate-600">{t("bo.cars.companyAdmin.poweredBy")}</span>
        </label>
      </div>

      {company.status === "active" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <label className="text-sm space-y-1 md:col-span-2">
            <span className="text-slate-600">{t("bo.cars.companyAdmin.suspendReason")}</span>
            <input className={field} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => {
              if (window.confirm(t("bo.cars.companyAdmin.suspendConfirm"))) run(() => updateCarCompanyAdmin({ companyId: company.id, suspend: true, reason }))
            }}
          >
            {t("bo.cars.companyAdmin.suspend")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-red-700">{t("bo.cars.companyAdmin.suspended", { reason: company.suspendReason ?? "" })}</p>
          <Button variant="outline" disabled={pending} onClick={() => run(() => updateCarCompanyAdmin({ companyId: company.id, suspend: false }))}>
            {t("bo.cars.companyAdmin.reactivate")}
          </Button>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-700">{t("bo.cars.companyAdmin.staff")}</h3>
        <ul className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
          {staff.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
              <span>
                <span className="font-medium text-slate-900">{s.name}</span>
                <span className="text-slate-500">
                  {" "}· {s.email} · {t(`bo.cars.roles.${s.role}`)}
                  {!s.active ? ` · ${t("bo.cars.team.inactive")}` : ""}
                  {s.mustChangePassword ? ` · ${t("bo.cars.team.tempPassword")}` : ""}
                </span>
              </span>
              {s.active && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => {
                    if (!window.confirm(t("bo.cars.team.resetConfirm", { name: s.name }))) return
                    run(
                      () => resetCarStaffPasswordByMaster(s.id),
                      (result) => result.ok && result.credentials && setCredentials(result.credentials)
                    )
                  }}
                >
                  {t("bo.cars.team.reset")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
      {credentials && <CredentialsBox credentials={credentials} />}
      {note}
    </section>
  )
}
