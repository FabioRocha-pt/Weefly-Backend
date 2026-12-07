"use client"

/**
 * WeeFly Pro Cars · A3 · a secção Marca (logótipo, ícone, capa, cores, "Sobre
 * nós", contactos, horário, redes sociais, com pré-visualização e aviso de
 * contraste fraco) e o Perfil da empresa.
 */

import { useState } from "react"

import { useI18n } from "@/i18n/provider"
import {
  removeCarBrandImage,
  saveCarBrand,
  saveCarProfile,
  uploadCarBrandImage,
  type CarResult,
} from "@/actions/cars-backoffice"
import {
  CAR_SOCIAL_KEYS,
  HEX,
  brandContrastWarnings,
  readableOn,
  type CarCompany,
  type CarSocials,
} from "@/lib/cars/shared"
import { CarPhone, field, phoneFull, phoneValue, useRun } from "@/components/cars/ui"
import { card, plainButton, primaryButton } from "@/components/cars/backoffice"

function BrandImage({ slot, url, canEdit }: { slot: "logo" | "icon" | "cover"; url: string | null; canEdit: boolean }) {
  const { t } = useI18n()
  const { pending, run, note } = useRun<CarResult>()
  const [key, setKey] = useState(0)
  return (
    <div className="space-y-2 text-sm">
      <p className="font-medium text-slate-900">{t(`bo.cars.brand.${slot}`)}</p>
      <p className="text-xs text-slate-500">{t(`bo.cars.brand.${slot}Hint`)}</p>
      <div
        className={`flex items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 ${
          slot === "cover" ? "h-32" : "h-24"
        }`}
      >
        {url ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={url} alt="" className={slot === "cover" ? "h-full w-full object-cover" : "max-h-20 max-w-[80%] object-contain"} />
        ) : (
          <span className="text-xs text-slate-400">{t("bo.cars.brand.noImage")}</span>
        )}
      </div>
      {canEdit && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            data.set("slot", slot)
            run(
              () => uploadCarBrandImage(data),
              (result) => result.ok && setKey((k) => k + 1)
            )
          }}
        >
          <input
            key={key}
            className={`${field} min-w-[180px] flex-1`}
            type="file"
            name="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            required
          />
          <button type="submit" className={plainButton} disabled={pending}>
            {t("bo.cars.brand.upload")}
          </button>
          {url && (
            <button type="button" className={plainButton} disabled={pending} onClick={() => run(() => removeCarBrandImage(slot))}>
              {t("bo.cars.brand.remove")}
            </button>
          )}
        </form>
      )}
      {note}
    </div>
  )
}

export function CarBrandForm({ company, canEdit }: { company: CarCompany; canEdit: boolean }) {
  const { t } = useI18n()
  const { pending, run, note } = useRun<CarResult>()
  const [primary, setPrimary] = useState(company.colorPrimary)
  const [secondary, setSecondary] = useState(company.colorSecondary)
  const [about, setAbout] = useState(company.about ?? "")
  const [hours, setHours] = useState(company.openingHours ?? "")
  const [email, setEmail] = useState(company.publicEmail ?? "")
  const [phone, setPhone] = useState(phoneValue(company.publicPhone))
  const [whatsapp, setWhatsapp] = useState(phoneValue(company.publicWhatsapp))
  const [socials, setSocials] = useState<CarSocials>(company.socials)
  const [locale, setLocale] = useState<string>(company.defaultLocale)
  const okPrimary = HEX.test(primary) ? primary : company.colorPrimary
  const okSecondary = HEX.test(secondary) ? secondary : company.colorSecondary
  const warnings = brandContrastWarnings(okPrimary, okSecondary)

  const colour = (label: string, value: string, set: (v: string) => void) => (
    <label className="text-sm space-y-1">
      <span className="text-slate-600">{label}</span>
      <span className="flex items-center gap-2">
        <input
          type="color"
          className="h-11 w-14 shrink-0 rounded-lg border border-slate-300 bg-white p-1"
          value={HEX.test(value) ? value : "#000000"}
          disabled={!canEdit}
          onChange={(e) => set(e.target.value.toUpperCase())}
        />
        <input className={field} value={value} maxLength={7} disabled={!canEdit} onChange={(e) => set(e.target.value)} />
      </span>
    </label>
  )

  return (
    <div className="space-y-5">
      <section className={card}>
        <h2 className="font-semibold text-slate-900">{t("bo.cars.brand.images")}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <BrandImage slot="logo" url={company.logoUrl} canEdit={canEdit} />
          <BrandImage slot="icon" url={company.iconUrl} canEdit={canEdit} />
          <BrandImage slot="cover" url={company.coverUrl} canEdit={canEdit} />
        </div>
      </section>

      <section className={card}>
        <h2 className="font-semibold text-slate-900">{t("bo.cars.brand.colours")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {colour(t("bo.cars.brand.primary"), primary, setPrimary)}
          {colour(t("bo.cars.brand.secondary"), secondary, setSecondary)}
        </div>
        {warnings.map((w) => (
          <p key={w} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
            {t(`bo.cars.brand.contrast.${w}`)}
          </p>
        ))}
        {/* A pré-visualização: o cabeçalho e um cartão da montra com as cores escolhidas. */}
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t("bo.cars.brand.preview")}</p>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <div className="flex items-center gap-2 px-4 py-3" style={{ background: okPrimary, color: readableOn(okPrimary) }}>
            {company.logoUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={company.logoUrl} alt="" className="h-8 w-auto max-w-[110px] rounded bg-white/90 object-contain p-0.5" />
            ) : null}
            <span className="font-semibold">{company.commercialName}</span>
          </div>
          <div className="space-y-2 bg-white p-4">
            <p className="text-lg font-bold" style={{ color: okPrimary }}>
              {t("bo.cars.brand.previewTitle")}
            </p>
            <p className="text-sm text-slate-600">{t("bo.cars.brand.previewBody")}</p>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex min-h-[40px] items-center rounded-lg px-4 text-sm font-semibold"
                style={{ background: okPrimary, color: readableOn(okPrimary) }}
              >
                {t("bo.cars.brand.previewButton")}
              </span>
              <span
                className="inline-flex min-h-[40px] items-center rounded-lg px-4 text-sm font-semibold"
                style={{ background: okSecondary, color: readableOn(okSecondary) }}
              >
                WhatsApp
              </span>
              <span className="text-sm font-semibold underline" style={{ color: okSecondary }}>
                {t("bo.cars.brand.previewLink")}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className="font-semibold text-slate-900">{t("bo.cars.brand.texts")}</h2>
        <label className="block text-sm space-y-1">
          <span className="text-slate-600">{t("bo.cars.brand.about")}</span>
          <textarea
            className={`${field} min-h-[120px]`}
            value={about}
            maxLength={2000}
            disabled={!canEdit}
            onChange={(e) => setAbout(e.target.value)}
          />
        </label>
        <label className="block text-sm space-y-1">
          <span className="text-slate-600">{t("bo.cars.brand.hours")}</span>
          <textarea
            className={`${field} min-h-[72px]`}
            value={hours}
            maxLength={600}
            disabled={!canEdit}
            onChange={(e) => setHours(e.target.value)}
          />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-sm space-y-1">
            <span className="text-slate-600">{t("bo.cars.form.publicEmail")}</span>
            <input className={field} type="email" value={email} disabled={!canEdit} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="text-sm space-y-1">
            <span className="text-slate-600">{t("bo.cars.brand.locale")}</span>
            <select className={field} value={locale} disabled={!canEdit} onChange={(e) => setLocale(e.target.value)}>
              <option value="pt">Português</option>
              <option value="en">English</option>
              <option value="fr">Français</option>
            </select>
          </label>
          <CarPhone id="brand-phone" label={t("bo.cars.form.publicPhone")} value={phone} onChange={setPhone} disabled={!canEdit} />
          <CarPhone id="brand-whatsapp" label={t("bo.cars.form.publicWhatsapp")} value={whatsapp} onChange={setWhatsapp} disabled={!canEdit} />
          {CAR_SOCIAL_KEYS.map((key) => (
            <label key={key} className="text-sm space-y-1">
              <span className="text-slate-600">{t(`bo.cars.brand.social.${key}`)}</span>
              <input
                className={field}
                value={socials[key] ?? ""}
                placeholder="https://"
                disabled={!canEdit}
                onChange={(e) => setSocials((prev) => ({ ...prev, [key]: e.target.value }))}
              />
            </label>
          ))}
        </div>
      </section>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={primaryButton}
            disabled={pending}
            onClick={() =>
              run(() =>
                saveCarBrand({
                  colorPrimary: primary,
                  colorSecondary: secondary,
                  about,
                  openingHours: hours,
                  publicEmail: email,
                  publicPhone: phoneFull(phone),
                  publicWhatsapp: phoneFull(whatsapp),
                  socials,
                  defaultLocale: locale,
                })
              )
            }
          >
            {t("bo.cars.common.save")}
          </button>
          {note}
        </div>
      )}
    </div>
  )
}

export function CarProfileForm({
  company,
  canEdit,
  planLabel,
  hostLabel,
}: {
  company: CarCompany
  canEdit: boolean
  planLabel: string
  hostLabel: string
}) {
  const { t } = useI18n()
  const { pending, run, note } = useRun<CarResult>()
  const [v, setV] = useState({
    commercialName: company.commercialName,
    region: company.region ?? "",
    city: company.city ?? "",
    address: company.address ?? "",
    licenceNumber: company.licenceNumber ?? "",
    licenceValidUntil: company.licenceValidUntil ?? "",
    contactName: company.contactName ?? "",
    contactRole: company.contactRole ?? "",
    contactEmail: company.contactEmail ?? "",
  })
  const [phone, setPhone] = useState(phoneValue(company.contactPhone))
  const input = (key: keyof typeof v, type = "text") => (
    <label className="text-sm space-y-1">
      <span className="text-slate-600">{t(`bo.cars.form.${key}`)}</span>
      <input
        className={field}
        type={type}
        value={v[key]}
        disabled={!canEdit}
        onChange={(e) => setV((prev) => ({ ...prev, [key]: e.target.value }))}
      />
    </label>
  )
  const fixed: [string, string | null][] = [
    [t("bo.cars.profile.address"), hostLabel],
    [t("bo.cars.decision.plan"), planLabel],
    [t("bo.cars.form.legalName"), company.legalName],
    [t("bo.cars.form.nif"), company.nif],
    [t("bo.cars.form.commercialRegistry"), company.commercialRegistry],
    [t("bo.cars.form.country"), company.country],
  ]
  return (
    <div className="space-y-5">
      <section className={card}>
        <h2 className="font-semibold text-slate-900">{t("bo.cars.profile.fixed")}</h2>
        <p className="text-xs text-slate-500">{t("bo.cars.profile.fixedHint")}</p>
        <dl className="divide-y divide-slate-100 text-sm">
          {fixed.map(([label, value]) => (
            <div key={label} className="grid grid-cols-1 sm:grid-cols-[200px,1fr] gap-1 py-2">
              <dt className="text-slate-500">{label}</dt>
              <dd className="break-all text-slate-900">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className={card}>
        <h2 className="font-semibold text-slate-900">{t("bo.cars.form.sectionCompany")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {input("commercialName")}
          {input("address")}
          {input("city")}
          {input("region")}
          {input("licenceNumber")}
          {input("licenceValidUntil", "date")}
        </div>
      </section>
      <section className={card}>
        <h2 className="font-semibold text-slate-900">{t("bo.cars.form.sectionContact")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {input("contactName")}
          {input("contactRole")}
          {input("contactEmail", "email")}
          <CarPhone id="profile-phone" label={t("bo.cars.form.contactPhone")} value={phone} onChange={setPhone} disabled={!canEdit} />
        </div>
      </section>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={primaryButton}
            disabled={pending}
            onClick={() => run(() => saveCarProfile({ ...v, contactPhone: phoneFull(phone) }))}
          >
            {t("bo.cars.common.save")}
          </button>
          {note}
        </div>
      )}
    </div>
  )
}
