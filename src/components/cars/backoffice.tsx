"use client"

/**
 * WeeFly Pro Cars · A4 a A6 · os ecrãs do backoffice da empresa: entrar,
 * trocar a password, o menu, as lojas e a equipa. A marca e o perfil estão em
 * `backoffice-brand.tsx`.
 *
 * As cores vêm da marca da empresa (`--car-primary`, `--car-on-primary`,
 * postas no layout). Tudo cabe em 360 px: uma coluna, alvos de 44 px.
 */

import { useState } from "react"
import { useFormState, useFormStatus } from "react-dom"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"

import { useI18n } from "@/i18n/provider"
import { LOCALE_TAGS } from "@/i18n/config"
import {
  carSignIn,
  carSignOut,
  changeCarPassword,
  inviteCarStaff,
  resetCarStaffPassword,
  saveCarShop,
  setCarLocale,
  setCarShopActive,
  setCarStaffActive,
  updateCarStaff,
  type CarResult,
  type CarStaffCredentials,
} from "@/actions/cars-backoffice"
import {
  CAR_AREA_PATH,
  CAR_ROLES,
  type CarArea,
  type CarAuditEntry,
  type CarRole,
  type CarShop,
  type CarStaffMember,
} from "@/lib/cars/shared"
import { CarPhone, CredentialsBox, field, phoneFull, phoneValue, useRun } from "@/components/cars/ui"

export const primaryButton =
  "inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-sm font-semibold disabled:opacity-60 bg-[var(--car-primary)] text-[var(--car-on-primary)]"
export const plainButton =
  "inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 disabled:opacity-60"
export const card = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" className={`${primaryButton} w-full`} disabled={pending}>
      {label}
    </button>
  )
}

export function CarLocaleSwitch() {
  const { locale } = useI18n()
  const router = useRouter()
  return (
    <div className="flex gap-1" role="group" aria-label="Language">
      {(["pt", "en", "fr"] as const).map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={locale === code}
          className={`min-h-[44px] min-w-[40px] rounded-lg text-xs font-semibold uppercase ${
            locale === code ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
          }`}
          onClick={async () => {
            await setCarLocale(code)
            router.refresh()
          }}
        >
          {code}
        </button>
      ))}
    </div>
  )
}

/* ── A4 · entrar ──────────────────────────────────────────────────────────── */

export function CarLoginForm() {
  const { t } = useI18n()
  const [state, action] = useFormState(carSignIn, undefined)
  return (
    <form action={action} className="space-y-4">
      <label className="block text-sm space-y-1">
        <span className="text-slate-600">{t("bo.cars.login.email")}</span>
        <input className={field} type="email" name="email" autoComplete="username" required />
      </label>
      <label className="block text-sm space-y-1">
        <span className="text-slate-600">{t("bo.cars.login.password")}</span>
        <input className={field} type="password" name="password" autoComplete="current-password" required />
      </label>
      {state?.error && (
        <p className="text-sm text-red-600" role="alert">
          {t(state.error)}
        </p>
      )}
      <Submit label={t("bo.cars.login.submit")} />
      <p className="text-xs text-slate-500">{t("bo.cars.login.forgot")}</p>
    </form>
  )
}

export function CarPasswordForm({ forced }: { forced: boolean }) {
  const { t } = useI18n()
  const [state, action] = useFormState(changeCarPassword, undefined)
  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-slate-600">{t(forced ? "bo.cars.password.forced" : "bo.cars.password.intro")}</p>
      <label className="block text-sm space-y-1">
        <span className="text-slate-600">{t("bo.cars.password.new")}</span>
        <input className={field} type="password" name="password" autoComplete="new-password" minLength={10} required />
      </label>
      <label className="block text-sm space-y-1">
        <span className="text-slate-600">{t("bo.cars.password.confirm")}</span>
        <input className={field} type="password" name="confirm" autoComplete="new-password" minLength={10} required />
      </label>
      {state?.error && (
        <p className="text-sm text-red-600" role="alert">
          {t(state.error)}
        </p>
      )}
      <Submit label={t("bo.cars.password.submit")} />
    </form>
  )
}

export function CarSignOutButton() {
  const { t } = useI18n()
  return (
    <form action={carSignOut}>
      <button type="submit" className={`${plainButton} w-full`}>
        {t("bo.cars.nav.signOut")}
      </button>
    </form>
  )
}

/* ── A4 · o menu ──────────────────────────────────────────────────────────── */

export function CarBoHeader({
  companyName,
  logoUrl,
  userName,
  roleLabel,
  areas,
}: {
  companyName: string
  logoUrl: string | null
  userName: string
  roleLabel: string
  areas: CarArea[]
}) {
  const { t } = useI18n()
  const pathname = usePathname()
  const link = "inline-flex min-h-[44px] shrink-0 items-center rounded-lg px-3 text-sm font-semibold"
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {logoUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={logoUrl} alt="" className="h-9 w-auto max-w-[110px] object-contain" />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold bg-[var(--car-primary)] text-[var(--car-on-primary)]">
              {companyName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-slate-900">{companyName}</span>
            <span className="block truncate text-xs text-slate-500">
              {userName} · {roleLabel}
            </span>
          </span>
        </div>
        <CarLocaleSwitch />
      </div>
      <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 pb-2" aria-label={t("bo.cars.nav.label")}>
        {areas.map((area) => {
          const href = CAR_AREA_PATH[area]
          const active = pathname === href || pathname.startsWith(`${href}/`)
          return (
            <Link
              key={area}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`${link} ${active ? "bg-[var(--car-primary)] text-[var(--car-on-primary)]" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {t(`bo.cars.nav.${area}`)}
            </Link>
          )
        })}
        <Link href="/backoffice/password" className={`${link} text-slate-600 hover:bg-slate-100`}>
          {t("bo.cars.nav.password")}
        </Link>
        <form action={carSignOut} className="shrink-0">
          <button type="submit" className={`${link} text-slate-600 hover:bg-slate-100`}>
            {t("bo.cars.nav.signOut")}
          </button>
        </form>
      </nav>
    </header>
  )
}

/* ── A6 · as lojas ────────────────────────────────────────────────────────── */

function ShopEditor({ shop, onDone }: { shop: CarShop | null; onDone: () => void }) {
  const { t } = useI18n()
  const { pending, run, note } = useRun<CarResult>()
  const [name, setName] = useState(shop?.name ?? "")
  const [address, setAddress] = useState(shop?.address ?? "")
  const [region, setRegion] = useState(shop?.region ?? "")
  const [phone, setPhone] = useState(phoneValue(shop?.phone))
  const [hours, setHours] = useState(shop?.openingHours ?? "")
  const [airport, setAirport] = useState(shop?.isAirport ?? false)
  const id = shop?.id ?? "new"
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-sm space-y-1">
          <span className="text-slate-600">{t("bo.cars.shops.name")} *</span>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="text-sm space-y-1">
          <span className="text-slate-600">{t("bo.cars.shops.region")}</span>
          <input className={field} value={region} onChange={(e) => setRegion(e.target.value)} />
        </label>
        <label className="text-sm space-y-1 sm:col-span-2">
          <span className="text-slate-600">{t("bo.cars.shops.address")}</span>
          <input className={field} value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <CarPhone id={`shop-phone-${id}`} label={t("bo.cars.shops.phone")} value={phone} onChange={setPhone} />
        <label className="text-sm space-y-1">
          <span className="text-slate-600">{t("bo.cars.shops.hours")}</span>
          <textarea className={`${field} min-h-[72px]`} value={hours} maxLength={400} onChange={(e) => setHours(e.target.value)} />
        </label>
        <label className="flex min-h-[44px] items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5" checked={airport} onChange={(e) => setAirport(e.target.checked)} />
          <span>{t("bo.cars.shops.airport")}</span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={primaryButton}
          disabled={pending}
          onClick={() =>
            run(
              () => saveCarShop({ id: shop?.id, name, address, region, phone: phoneFull(phone), openingHours: hours, isAirport: airport }),
              (result) => result.ok && onDone()
            )
          }
        >
          {t("bo.cars.common.save")}
        </button>
        <button type="button" className={plainButton} onClick={onDone}>
          {t("bo.cars.common.cancel")}
        </button>
        {note}
      </div>
    </div>
  )
}

export function CarShops({
  shops,
  canEdit,
  canCreate,
  ownShopIds,
}: {
  shops: CarShop[]
  canEdit: boolean
  /** Quem está limitado a algumas lojas não cria lojas novas. */
  canCreate: boolean
  ownShopIds: string[]
}) {
  const { t } = useI18n()
  const { pending, run, note } = useRun<CarResult>()
  const [editing, setEditing] = useState<string | null>(null)
  const mine = (id: string) => canEdit && (ownShopIds.length === 0 || ownShopIds.includes(id))
  return (
    <div className="space-y-4">
      {canEdit && canCreate && editing !== "new" && (
        <button type="button" className={primaryButton} onClick={() => setEditing("new")}>
          {t("bo.cars.shops.add")}
        </button>
      )}
      {editing === "new" && <ShopEditor shop={null} onDone={() => setEditing(null)} />}
      {shops.length === 0 && editing !== "new" && <p className="text-sm text-slate-500">{t("bo.cars.shops.empty")}</p>}
      <ul className="space-y-3">
        {shops.map((shop) => (
          <li key={shop.id} className={card}>
            {editing === shop.id ? (
              <ShopEditor shop={shop} onDone={() => setEditing(null)} />
            ) : (
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-slate-900">
                    {shop.name}
                    {shop.isAirport && (
                      <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">{t("bo.cars.shops.airportTag")}</span>
                    )}
                    {!shop.active && (
                      <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">{t("bo.cars.shops.inactive")}</span>
                    )}
                  </p>
                  <p className="text-slate-600">{[shop.address, shop.region].filter(Boolean).join(" · ") || "—"}</p>
                  {shop.phone && <p className="text-slate-600">{shop.phone}</p>}
                  {shop.openingHours && <p className="text-slate-500 whitespace-pre-line">{shop.openingHours}</p>}
                </div>
                {mine(shop.id) && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={plainButton} onClick={() => setEditing(shop.id)}>
                      {t("bo.cars.common.edit")}
                    </button>
                    <button
                      type="button"
                      className={plainButton}
                      disabled={pending}
                      onClick={() => run(() => setCarShopActive({ id: shop.id, active: !shop.active }))}
                    >
                      {t(shop.active ? "bo.cars.common.deactivate" : "bo.cars.common.reactivate")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {note}
    </div>
  )
}

/* ── A5 · a equipa ────────────────────────────────────────────────────────── */

function StaffEditor({
  member,
  shops,
  onDone,
  onCredentials,
}: {
  member: CarStaffMember | null
  shops: CarShop[]
  onDone: () => void
  onCredentials: (c: CarStaffCredentials) => void
}) {
  const { t } = useI18n()
  const { pending, run, note } = useRun<CarResult>()
  const [name, setName] = useState(member?.name ?? "")
  const [email, setEmail] = useState(member?.email ?? "")
  const [role, setRole] = useState<CarRole>(member?.role ?? "desk")
  const [shopIds, setShopIds] = useState<string[]>(member?.shopIds ?? [])
  const toggle = (id: string) => setShopIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-sm space-y-1">
          <span className="text-slate-600">{t("bo.cars.team.name")} *</span>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="text-sm space-y-1">
          <span className="text-slate-600">{t("bo.cars.team.email")} *</span>
          <input className={field} type="email" value={email} disabled={Boolean(member)} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="text-sm space-y-1 sm:col-span-2">
          <span className="text-slate-600">{t("bo.cars.team.role")}</span>
          <select className={field} value={role} onChange={(e) => setRole(e.target.value as CarRole)}>
            {CAR_ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`bo.cars.roles.${r}`)} · {t(`bo.cars.roleCan.${r}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {role !== "admin" && shops.length > 0 && (
        <fieldset className="text-sm space-y-1">
          <legend className="text-slate-600">{t("bo.cars.team.shops")}</legend>
          <p className="text-xs text-slate-500">{t("bo.cars.team.shopsHint")}</p>
          <div className="flex flex-wrap gap-x-4">
            {shops
              .filter((s) => s.active || shopIds.includes(s.id))
              .map((s) => (
                <label key={s.id} className="flex min-h-[44px] items-center gap-2">
                  <input type="checkbox" className="h-5 w-5" checked={shopIds.includes(s.id)} onChange={() => toggle(s.id)} />
                  <span>{s.name}</span>
                </label>
              ))}
          </div>
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={primaryButton}
          disabled={pending}
          onClick={() =>
            run(
              () => (member ? updateCarStaff({ id: member.id, name, role, shopIds }) : inviteCarStaff({ name, email, role, shopIds })),
              (result) => {
                if (!result.ok) return
                if (result.credentials) onCredentials(result.credentials)
                onDone()
              }
            )
          }
        >
          {t(member ? "bo.cars.common.save" : "bo.cars.team.invite")}
        </button>
        <button type="button" className={plainButton} onClick={onDone}>
          {t("bo.cars.common.cancel")}
        </button>
        {note}
      </div>
    </div>
  )
}

export function CarTeam({
  staff,
  shops,
  canEdit,
  selfId,
  audit,
}: {
  staff: CarStaffMember[]
  shops: CarShop[]
  canEdit: boolean
  selfId: string
  audit: CarAuditEntry[]
}) {
  const { t, locale, timeZone } = useI18n()
  const { pending, run, note } = useRun<CarResult>()
  const [editing, setEditing] = useState<string | null>(null)
  const [credentials, setCredentials] = useState<CarStaffCredentials | null>(null)
  const date = new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeStyle: "short", timeZone })
  const shopName = (id: string) => shops.find((s) => s.id === id)?.name ?? "?"
  return (
    <div className="space-y-4">
      {credentials && <CredentialsBox credentials={credentials} />}
      {canEdit && editing !== "new" && (
        <button type="button" className={primaryButton} onClick={() => setEditing("new")}>
          {t("bo.cars.team.add")}
        </button>
      )}
      {editing === "new" && <StaffEditor member={null} shops={shops} onDone={() => setEditing(null)} onCredentials={setCredentials} />}
      <ul className="space-y-3">
        {staff.map((m) => (
          <li key={m.id} className={card}>
            {editing === m.id ? (
              <StaffEditor member={m} shops={shops} onDone={() => setEditing(null)} onCredentials={setCredentials} />
            ) : (
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-slate-900">
                    {m.name}
                    {!m.active && (
                      <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">{t("bo.cars.team.inactive")}</span>
                    )}
                    {m.active && m.mustChangePassword && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{t("bo.cars.team.tempPassword")}</span>
                    )}
                  </p>
                  <p className="break-all text-slate-600">{m.email}</p>
                  <p className="text-slate-600">
                    {t(`bo.cars.roles.${m.role}`)} ·{" "}
                    {m.role === "admin" || m.shopIds.length === 0 ? t("bo.cars.team.allShops") : m.shopIds.map(shopName).join(", ")}
                  </p>
                  <p className="text-xs text-slate-500">
                    {m.lastLoginAt ? t("bo.cars.team.lastLogin", { date: date.format(new Date(m.lastLoginAt)) }) : t("bo.cars.team.neverLogged")}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={plainButton} onClick={() => setEditing(m.id)}>
                      {t("bo.cars.common.edit")}
                    </button>
                    {m.id !== selfId && m.active && (
                      <button
                        type="button"
                        className={plainButton}
                        disabled={pending}
                        onClick={() => {
                          if (!window.confirm(t("bo.cars.team.resetConfirm", { name: m.name }))) return
                          run(
                            () => resetCarStaffPassword(m.id),
                            (result) => result.ok && result.credentials && setCredentials(result.credentials)
                          )
                        }}
                      >
                        {t("bo.cars.team.reset")}
                      </button>
                    )}
                    {m.id !== selfId && (
                      <button
                        type="button"
                        className={plainButton}
                        disabled={pending}
                        onClick={() => run(() => setCarStaffActive({ id: m.id, active: !m.active }))}
                      >
                        {t(m.active ? "bo.cars.common.deactivate" : "bo.cars.common.reactivate")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {note}

      {audit.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">{t("bo.cars.team.audit")}</h2>
          <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 text-sm">
            {audit.map((a) => (
              <li key={a.id} className="px-4 py-2">
                <span className="font-medium text-slate-900">{t(`bo.cars.audit.${a.action}`)}</span>
                {a.target && <span className="text-slate-700"> · {a.target}</span>}
                <span className="text-slate-500">
                  {" "}· {a.actorEmail} · {date.format(new Date(a.createdAt))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
