"use client"

/**
 * WeeFly Pro Cars · Fase 1 · CAR1-02 a CAR1-05 · o módulo Carros do agente:
 * Frota · Lojas · Montra.
 */

import { useMemo, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"

import { useI18n, useT } from "@/i18n/provider"
import { LOCALE_TAGS } from "@/i18n/config"
import { CarPhone, field, phoneFull, phoneValue, useRun } from "@/components/cars/ui"
import {
  removeCarPhoto,
  removeCarShop,
  removeCarVehicle,
  saveCarDocument,
  saveCarShop,
  saveCarStorefront,
  saveCarVehicle,
  setCarCover,
  setCarVehicleFlags,
  uploadCarPhoto,
  uploadCarStorefrontImage,
  type CarResult,
  type CarShopInput,
  type CarStorefrontInput,
} from "@/actions/cars"
import {
  CAR_CATEGORIES,
  CAR_CURRENCIES,
  CAR_DOC_KINDS,
  CAR_FUELS,
  CAR_PHOTOS_MAX,
  CAR_PHOTOS_MIN,
  CAR_STATUSES,
  CAR_TRANSMISSIONS,
  EMPTY_VEHICLE,
  docState,
  documentOf,
  formatMoney,
  publicGaps,
  vehicleName,
  vehicleToInput,
  type CarShop,
  type CarVehicle,
  type CarVehicleInput,
} from "@/lib/cars/shared"

const card = "rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
const label = "block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1"
const primary =
  "min-h-[44px] rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
const secondary =
  "min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
const bad = (on: boolean) => (on ? " border-red-400 ring-1 ring-red-300" : "")

export function CarsTabs() {
  const t = useT()
  const pathname = usePathname()
  const tabs = [
    { href: "/agente/carros/frota", key: "fleet" },
    { href: "/agente/carros/lojas", key: "shops" },
    { href: "/agente/carros/montra", key: "storefront" },
  ]
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-slate-200" aria-label={t("bo.cars.title")}>
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`)
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`min-h-[44px] whitespace-nowrap px-4 py-3 text-sm font-semibold border-b-2 -mb-px ${
              active ? "border-orange-600 text-orange-700" : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            {t(`bo.cars.tabs.${tab.key}`)}
          </Link>
        )
      })}
    </nav>
  )
}

// ── CAR1-03 · lojas ──────────────────────────────────────────────────────────

const EMPTY_SHOP: CarShopInput = { name: "", address: "", region: "", phone: "", openingHours: "", isAirport: false }

export function CarShops({ shops }: { shops: CarShop[] }) {
  const t = useT()
  const { pending, run, note } = useRun<CarResult>()
  const [editing, setEditing] = useState<CarShopInput | null>(null)
  const [fields, setFields] = useState<string[]>([])
  const set = <K extends keyof CarShopInput>(k: K, v: CarShopInput[K]) => setEditing((e) => (e ? { ...e, [k]: v } : e))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">{t("bo.cars.shops.intro")}</p>
        {!editing && (
          <button type="button" className={primary} onClick={() => { setFields([]); setEditing({ ...EMPTY_SHOP }) }}>
            {t("bo.cars.shops.add")}
          </button>
        )}
      </div>
      {note}

      {editing && (
        <form
          className={card}
          onSubmit={(e) => {
            e.preventDefault()
            run(
              () => saveCarShop(editing),
              (r) => {
                setFields(r.ok ? [] : (r.fields ?? []))
                if (r.ok) setEditing(null)
              }
            )
          }}
        >
          <h2 className="text-base font-semibold text-slate-900">{editing.id ? t("bo.cars.shops.edit") : t("bo.cars.shops.add")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="shop-name">{t("bo.cars.shops.name")}</label>
              <input id="shop-name" className={field + bad(fields.includes("name"))} value={editing.name} maxLength={80} onChange={(e) => set("name", e.target.value)} />
            </div>
            <div>
              <label className={label} htmlFor="shop-region">{t("bo.cars.shops.region")}</label>
              <input id="shop-region" className={field + bad(fields.includes("region"))} value={editing.region} maxLength={80} onChange={(e) => set("region", e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className={label} htmlFor="shop-address">{t("bo.cars.shops.address")}</label>
              <input id="shop-address" className={field} value={editing.address} maxLength={200} onChange={(e) => set("address", e.target.value)} />
            </div>
            <div>
              <label className={label} htmlFor="shop-phone">{t("bo.cars.shops.phone")}</label>
              <input id="shop-phone" className={field} value={editing.phone} maxLength={40} inputMode="tel" onChange={(e) => set("phone", e.target.value)} />
            </div>
            <div>
              <label className={label} htmlFor="shop-hours">{t("bo.cars.shops.hours")}</label>
              <input id="shop-hours" className={field} value={editing.openingHours} maxLength={200} placeholder={t("bo.cars.shops.hoursHint")} onChange={(e) => set("openingHours", e.target.value)} />
            </div>
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-800">
              <input id="shop-airport" type="checkbox" className="h-4 w-4" checked={editing.isAirport} onChange={(e) => set("isAirport", e.target.checked)} />
              {t("bo.cars.shops.airport")}
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primary} disabled={pending}>{t("bo.cars.common.save")}</button>
            <button type="button" className={secondary} onClick={() => setEditing(null)}>{t("bo.cars.common.cancel")}</button>
          </div>
        </form>
      )}

      {shops.length === 0 && !editing ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{t("bo.cars.shops.empty")}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shops.map((s) => (
            <li key={s.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 break-words">{s.name}</p>
                  <p className="text-sm text-slate-600">{s.region}{s.isAirport ? ` · ${t("bo.cars.shops.airportTag")}` : ""}</p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{t("bo.cars.shops.cars", { n: s.cars })}</span>
              </div>
              {(s.address || s.phone || s.openingHours) && (
                <p className="text-sm text-slate-600 break-words">{[s.address, s.phone, s.openingHours].filter(Boolean).join(" · ")}</p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  className={secondary}
                  onClick={() => {
                    setFields([])
                    setEditing({ id: s.id, name: s.name, address: s.address ?? "", region: s.region, phone: s.phone ?? "", openingHours: s.openingHours ?? "", isAirport: s.isAirport })
                  }}
                >
                  {t("bo.cars.common.edit")}
                </button>
                {s.cars === 0 && (
                  <button type="button" className={secondary} disabled={pending} onClick={() => { if (window.confirm(t("bo.cars.shops.removeConfirm", { name: s.name }))) run(() => removeCarShop(s.id)) }}>
                    {t("bo.cars.common.remove")}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ── CAR1-04 · frota ──────────────────────────────────────────────────────────

function StatusPill({ status }: { status: CarVehicle["status"] }) {
  const t = useT()
  const tone = status === "available" ? "bg-emerald-100 text-emerald-800" : status === "maintenance" ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-700"
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{t(`bo.cars.status.${status}`)}</span>
}

/** O que impede o carro de aparecer, e os alertas de 30 dias dos documentos. */
function VehicleWarnings({ vehicle }: { vehicle: CarVehicle }) {
  const t = useT()
  const gaps = publicGaps(vehicle).filter((g) => g !== "status")
  const expiring = CAR_DOC_KINDS.filter((k) => docState(documentOf(vehicle, k)) === "expiring")
  if (gaps.length === 0 && expiring.length === 0) return null
  return (
    <ul className="space-y-1 text-xs">
      {gaps.length > 0 && (
        <li className="font-semibold text-red-700">
          {t("bo.cars.fleet.notPublic")}: {gaps.map((g) => t(`bo.cars.fleet.gap.${g}`)).join(", ")}
        </li>
      )}
      {expiring.map((k) => (
        <li key={k} className="font-semibold text-amber-700">
          {t("bo.cars.fleet.expiring", { doc: t(`bo.cars.docs.${k}`), date: (documentOf(vehicle, k) ?? "").split("-").reverse().join("/") })}
        </li>
      ))}
    </ul>
  )
}

function Toggle({ id, checked, disabled, onChange, text }: { id: string; checked: boolean; disabled: boolean; onChange: (v: boolean) => void; text: string }) {
  return (
    <label htmlFor={id} className="flex min-h-[44px] items-center gap-2 text-sm text-slate-800">
      <input id={id} type="checkbox" className="h-4 w-4" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {text}
    </label>
  )
}

export function CarFleet({ vehicles, shops }: { vehicles: CarVehicle[]; shops: CarShop[] }) {
  const { t, locale } = useI18n()
  const { pending, run, note } = useRun<CarResult>()
  const [shop, setShop] = useState("")
  const [category, setCategory] = useState("")
  const [status, setStatus] = useState("")
  const shown = useMemo(
    () => vehicles.filter((v) => (!shop || v.shopId === shop) && (!category || v.category === category) && (!status || v.status === status)),
    [vehicles, shop, category, status]
  )

  if (shops.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600 space-y-3">
        <p>{t("bo.cars.fleet.needShop")}</p>
        <Link href="/agente/carros/lojas" className={`${primary} inline-flex items-center`}>{t("bo.cars.shops.add")}</Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid w-full gap-3 sm:w-auto sm:grid-cols-3">
          <div>
            <label className={label} htmlFor="fleet-shop">{t("bo.cars.fleet.filter.shop")}</label>
            <select id="fleet-shop" className={field} value={shop} onChange={(e) => setShop(e.target.value)}>
              <option value="">{t("bo.cars.common.all")}</option>
              {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="fleet-category">{t("bo.cars.fleet.filter.category")}</label>
            <select id="fleet-category" className={field} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">{t("bo.cars.common.all")}</option>
              {CAR_CATEGORIES.map((c) => <option key={c} value={c}>{t(`bo.cars.category.${c}`)}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="fleet-status">{t("bo.cars.fleet.filter.status")}</label>
            <select id="fleet-status" className={field} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t("bo.cars.common.all")}</option>
              {CAR_STATUSES.map((s) => <option key={s} value={s}>{t(`bo.cars.status.${s}`)}</option>)}
            </select>
          </div>
        </div>
        <Link href="/agente/carros/frota/novo" className={`${primary} inline-flex items-center`}>{t("bo.cars.fleet.add")}</Link>
      </div>
      {note}
      <p className="text-sm text-slate-500">{t("bo.cars.fleet.count", { shown: shown.length, total: vehicles.length })}</p>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          {vehicles.length === 0 ? t("bo.cars.fleet.empty") : t("bo.cars.fleet.noMatch")}
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((v) => (
            <li key={v.id} className="rounded-xl border border-slate-200 bg-white p-4" data-plate={v.plate}>
              <div className="flex flex-col gap-4 sm:flex-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {v.photos[0] ? <img src={v.photos[0].url} alt="" className="h-28 w-full rounded-lg object-cover sm:w-40" /> : (
                  <div className="flex h-28 w-full items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500 sm:w-40">{t("bo.cars.fleet.noPhoto")}</div>
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/agente/carros/frota/${v.id}`} className="font-semibold text-slate-900 hover:underline break-words">
                      {vehicleName(v)} · {v.year}
                    </Link>
                    <StatusPill status={v.status} />
                  </div>
                  <p className="text-sm text-slate-600 break-words">
                    <span className="font-mono">{v.plate}</span> · {t(`bo.cars.category.${v.category}`)} · {v.shopName}
                    {v.priceDay ? ` · ${t("bo.cars.fleet.perDay", { price: formatMoney(v.priceDay, v.currency, LOCALE_TAGS[locale]) })}` : ""}
                  </p>
                  <VehicleWarnings vehicle={v} />
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                    <Toggle id={`sf-${v.id}`} checked={v.onStorefront} disabled={pending} text={t("bo.cars.fleet.onStorefront")} onChange={(on) => run(() => setCarVehicleFlags(v.id, { onStorefront: on }))} />
                    <Toggle id={`wf-${v.id}`} checked={v.onWeefly} disabled={pending} text={t("bo.cars.fleet.onWeefly")} onChange={(on) => run(() => setCarVehicleFlags(v.id, { onWeefly: on }))} />
                    <label className="flex items-center gap-2 text-sm text-slate-800" htmlFor={`st-${v.id}`}>
                      <span className="sr-only">{t("bo.cars.fleet.status")}</span>
                      <select id={`st-${v.id}`} className={`${field} w-auto`} value={v.status} disabled={pending} onChange={(e) => run(() => setCarVehicleFlags(v.id, { status: e.target.value }))}>
                        {CAR_STATUSES.map((s) => <option key={s} value={s}>{t(`bo.cars.status.${s}`)}</option>)}
                      </select>
                    </label>
                    <Link href={`/agente/carros/frota/${v.id}`} className={`${secondary} inline-flex items-center`}>{t("bo.cars.common.edit")}</Link>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function CarVehicleForm({ vehicle, shops }: { vehicle: CarVehicle | null; shops: CarShop[] }) {
  const t = useT()
  const router = useRouter()
  const { pending, run, note } = useRun<CarResult>()
  const [form, setForm] = useState<CarVehicleInput>(() => (vehicle ? vehicleToInput(vehicle) : { ...EMPTY_VEHICLE, shopId: shops.length === 1 ? shops[0].id : "" }))
  const [fields, setFields] = useState<string[]>([])
  const set = <K extends keyof CarVehicleInput>(k: K, v: CarVehicleInput[K]) => setForm((f) => ({ ...f, [k]: v }))
  const has = (k: string) => fields.includes(k)

  const text = (k: keyof CarVehicleInput, opts: { mode?: "numeric" | "decimal"; max?: number; mono?: boolean; placeholder?: string } = {}) => (
    <div>
      <label className={label} htmlFor={`car-${k}`}>{t(`bo.cars.fleet.field.${k}`)}</label>
      <input
        id={`car-${k}`}
        className={`${field}${opts.mono ? " font-mono uppercase" : ""}${bad(has(k))}`}
        value={form[k] as string}
        inputMode={opts.mode}
        maxLength={opts.max ?? 60}
        placeholder={opts.placeholder}
        onChange={(e) => set(k, e.target.value as never)}
      />
      {has(k) && <p className="mt-1 text-xs text-red-600">{t(`bo.cars.fleet.errors.${k}`)}</p>}
    </div>
  )
  const select = (k: keyof CarVehicleInput, options: readonly string[], group: string) => (
    <div>
      <label className={label} htmlFor={`car-${k}`}>{t(`bo.cars.fleet.field.${k}`)}</label>
      <select id={`car-${k}`} className={field + bad(has(k))} value={form[k] as string} onChange={(e) => set(k, e.target.value as never)}>
        {options.map((o) => <option key={o} value={o}>{group ? t(`bo.cars.${group}.${o}`) : o}</option>)}
      </select>
    </div>
  )

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        run(
          () => saveCarVehicle(vehicle?.id ?? null, form),
          (r) => {
            setFields(r.ok ? [] : (r.fields ?? []))
            if (r.ok && !vehicle && r.id) router.push(`/agente/carros/frota/${r.id}`)
          }
        )
      }}
    >
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.cars.fleet.section.car")}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className={label} htmlFor="car-shopId">{t("bo.cars.fleet.field.shopId")}</label>
            <select id="car-shopId" className={field + bad(has("shopId"))} value={form.shopId} onChange={(e) => set("shopId", e.target.value)}>
              <option value="">—</option>
              {shops.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.region}</option>)}
            </select>
            {has("shopId") && <p className="mt-1 text-xs text-red-600">{t("bo.cars.fleet.errors.shopId")}</p>}
          </div>
          {text("brand", { placeholder: "Toyota" })}
          {text("model", { placeholder: "Yaris" })}
          {text("year", { mode: "numeric", max: 4 })}
          {text("plate", { max: 14, mono: true })}
          {text("color", { max: 40 })}
          {select("category", CAR_CATEGORIES, "category")}
          {select("transmission", CAR_TRANSMISSIONS, "transmission")}
          {select("fuel", CAR_FUELS, "fuel")}
          {text("seats", { mode: "numeric", max: 2 })}
          {text("doors", { mode: "numeric", max: 1 })}
          {text("bags", { mode: "numeric", max: 2 })}
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-800 sm:mt-5" htmlFor="car-airConditioning">
            <input id="car-airConditioning" type="checkbox" className="h-4 w-4" checked={form.airConditioning} onChange={(e) => set("airConditioning", e.target.checked)} />
            {t("bo.cars.fleet.field.airConditioning")}
          </label>
        </div>
      </section>

      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.cars.fleet.section.price")}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {select("currency", CAR_CURRENCIES, "")}
          {text("priceDay", { mode: "decimal", max: 12 })}
          {text("minDays", { mode: "numeric", max: 3 })}
          {text("deposit", { mode: "decimal", max: 12 })}
          {text("minDriverAge", { mode: "numeric", max: 2 })}
          <div className="space-y-2">
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-800" htmlFor="car-kmUnlimited">
              <input id="car-kmUnlimited" type="checkbox" className="h-4 w-4" checked={form.kmUnlimited} onChange={(e) => set("kmUnlimited", e.target.checked)} />
              {t("bo.cars.fleet.field.kmUnlimited")}
            </label>
            {!form.kmUnlimited && text("kmPerDay", { mode: "numeric", max: 5 })}
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.cars.fleet.section.visibility")}</h2>
        <p className="text-sm text-slate-600">{t("bo.cars.fleet.publicRule", { min: CAR_PHOTOS_MIN })}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {select("status", CAR_STATUSES, "status")}
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-800 sm:mt-5" htmlFor="car-onStorefront">
            <input id="car-onStorefront" type="checkbox" className="h-4 w-4" checked={form.onStorefront} onChange={(e) => set("onStorefront", e.target.checked)} />
            {t("bo.cars.fleet.onStorefront")}
          </label>
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-800 sm:mt-5" htmlFor="car-onWeefly">
            <input id="car-onWeefly" type="checkbox" className="h-4 w-4" checked={form.onWeefly} onChange={(e) => set("onWeefly", e.target.checked)} />
            {t("bo.cars.fleet.onWeefly")}
          </label>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={primary} disabled={pending}>{vehicle ? t("bo.cars.common.save") : t("bo.cars.fleet.create")}</button>
        <Link href="/agente/carros/frota" className={`${secondary} inline-flex items-center`}>{t("bo.cars.common.back")}</Link>
        {vehicle && (
          <button
            type="button"
            className="min-h-[44px] rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50"
            disabled={pending}
            onClick={() => {
              if (window.confirm(t("bo.cars.fleet.removeConfirm", { name: vehicleName(vehicle) }))) {
                run(() => removeCarVehicle(vehicle.id), (r) => { if (r.ok) router.push("/agente/carros/frota") })
              }
            }}
          >
            {t("bo.cars.fleet.remove")}
          </button>
        )}
        {note}
      </div>
    </form>
  )
}

export function CarVehiclePhotos({ vehicle }: { vehicle: CarVehicle }) {
  const t = useT()
  const { pending, run, note } = useRun<CarResult>()
  const input = useRef<HTMLInputElement>(null)
  const upload = (files: FileList | null) => {
    const list = Array.from(files ?? [])
    if (list.length === 0) return
    run(async () => {
      let last: CarResult = { ok: true }
      for (const file of list) {
        const data = new FormData()
        data.set("vehicleId", vehicle.id)
        data.set("file", file)
        last = await uploadCarPhoto(data)
        if (!last.ok) break
      }
      if (input.current) input.current.value = ""
      return last
    })
  }
  return (
    <section className={card} id="fotos">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">{t("bo.cars.fleet.photos.title")}</h2>
        <p className={`text-sm ${vehicle.photos.length < CAR_PHOTOS_MIN ? "font-semibold text-red-700" : "text-slate-600"}`}>
          {t("bo.cars.fleet.photos.count", { n: vehicle.photos.length, min: CAR_PHOTOS_MIN, max: CAR_PHOTOS_MAX })}
        </p>
      </div>
      <p className="text-sm text-slate-600">{t("bo.cars.fleet.photos.hint")}</p>
      {vehicle.photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {vehicle.photos.map((p, i) => (
            <li key={p.id} className="space-y-2">
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
                {i === 0 && <span className="absolute left-2 top-2 rounded bg-slate-900/80 px-2 py-0.5 text-xs font-semibold text-white">{t("bo.cars.fleet.photos.cover")}</span>}
              </div>
              <div className="flex flex-wrap gap-2">
                {i > 0 && <button type="button" className="text-xs font-semibold text-slate-700 underline min-h-[32px]" disabled={pending} onClick={() => run(() => setCarCover(p.id))}>{t("bo.cars.fleet.photos.makeCover")}</button>}
                <button type="button" className="text-xs font-semibold text-red-700 underline min-h-[32px]" disabled={pending} onClick={() => run(() => removeCarPhoto(p.id))}>{t("bo.cars.common.remove")}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {vehicle.photos.length < CAR_PHOTOS_MAX && (
        <div>
          <label className={label} htmlFor="car-photos">{t("bo.cars.fleet.photos.add")}</label>
          <input ref={input} id="car-photos" type="file" multiple accept="image/png,image/jpeg,image/webp" className="block w-full text-sm" disabled={pending} onChange={(e) => upload(e.target.files)} />
        </div>
      )}
      {note}
    </section>
  )
}

export function CarVehicleDocuments({ vehicle }: { vehicle: CarVehicle }) {
  const t = useT()
  const { pending, run, note } = useRun<CarResult>()
  const [dates, setDates] = useState<Record<string, string>>(() => Object.fromEntries(CAR_DOC_KINDS.map((k) => [k, documentOf(vehicle, k) ?? ""])))
  return (
    <section className={card} id="documentos">
      <h2 className="text-base font-semibold text-slate-900">{t("bo.cars.docs.title")}</h2>
      <p className="text-sm text-slate-600">{t("bo.cars.docs.hint")}</p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {CAR_DOC_KINDS.map((kind) => {
          const state = docState(documentOf(vehicle, kind))
          const tone = state === "valid" ? "text-emerald-700" : state === "expiring" ? "text-amber-700" : "text-red-700"
          return (
            <li key={kind} className="space-y-2" data-doc={kind}>
              <label className={label} htmlFor={`doc-${kind}`}>{t("bo.cars.docs.validUntil", { doc: t(`bo.cars.docs.${kind}`) })}</label>
              <div className="flex gap-2">
                <input id={`doc-${kind}`} type="date" className={field} value={dates[kind]} onChange={(e) => setDates((d) => ({ ...d, [kind]: e.target.value }))} />
                <button type="button" className={secondary} disabled={pending || !dates[kind]} onClick={() => run(() => saveCarDocument(vehicle.id, kind, dates[kind]))}>
                  {t("bo.cars.common.save")}
                </button>
              </div>
              <p className={`text-xs font-semibold ${tone}`} data-state={state}>{t(`bo.cars.docs.state.${state}`)}</p>
            </li>
          )
        })}
      </ul>
      {note}
    </section>
  )
}

// ── CAR1-05 · montra ─────────────────────────────────────────────────────────

export interface StorefrontView {
  enabled: boolean
  commercialName: string
  logoUrl: string | null
  coverUrl: string | null
  colorPrimary: string
  about: string
  phone: string
  whatsapp: string
  email: string
  openingHours: string
  customDomain: string | null
}

export function CarStorefrontForm({ storefront, address, publicUrl, onStorefront }: { storefront: StorefrontView; address: string; publicUrl: string; onStorefront: number }) {
  const t = useT()
  const { pending, run, note } = useRun<CarResult>()
  const [form, setForm] = useState<CarStorefrontInput>({
    enabled: storefront.enabled,
    commercialName: storefront.commercialName,
    colorPrimary: storefront.colorPrimary,
    about: storefront.about,
    phone: storefront.phone,
    whatsapp: storefront.whatsapp,
    email: storefront.email,
    openingHours: storefront.openingHours,
  })
  /* O WhatsApp vai com indicativo do país (E9): é ele que faz o link wa.me. */
  const [whatsapp, setWhatsapp] = useState(() => phoneValue(storefront.whatsapp))
  const [fields, setFields] = useState<string[]>([])
  const set = <K extends keyof CarStorefrontInput>(k: K, v: CarStorefrontInput[K]) => setForm((f) => ({ ...f, [k]: v }))
  const has = (k: string) => fields.includes(k)
  const upload = (kind: "logo" | "cover", file: File | undefined) => {
    if (!file) return
    const data = new FormData()
    data.set("kind", kind)
    data.set("file", file)
    run(() => uploadCarStorefrontImage(data))
  }

  return (
    <div className="space-y-5">
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.cars.storefront.title")}</h2>
        <p className="text-sm text-slate-600">{t("bo.cars.storefront.intro")}</p>
        <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-slate-900" htmlFor="sf-enabled">
          <input id="sf-enabled" type="checkbox" className="h-4 w-4" checked={form.enabled} onChange={(e) => set("enabled", e.target.checked)} />
          {t("bo.cars.storefront.enabled")}
        </label>
        <div className="rounded-lg bg-slate-50 p-3 text-sm">
          <p className="text-slate-500">{t("bo.cars.storefront.address")}</p>
          {storefront.enabled ? (
            <a href={publicUrl} target="_blank" rel="noreferrer" className="font-mono font-semibold text-orange-700 break-all underline">{address}</a>
          ) : (
            <p className="font-mono font-semibold text-slate-900 break-all">{address}</p>
          )}
          {storefront.customDomain && <p className="mt-1 text-slate-600">{t("bo.cars.storefront.customDomain", { domain: storefront.customDomain })}</p>}
          <p className="mt-1 text-slate-600">{t("bo.cars.storefront.carsOn", { n: onStorefront })}</p>
        </div>
      </section>

      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault()
          run(() => saveCarStorefront({ ...form, whatsapp: phoneFull(whatsapp) }), (r) => setFields(r.ok ? [] : (r.fields ?? [])))
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="sf-name">{t("bo.cars.storefront.name")}</label>
            <input id="sf-name" className={field} value={form.commercialName} maxLength={80} onChange={(e) => set("commercialName", e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor="sf-color">{t("bo.cars.storefront.color")}</label>
            <div className="flex gap-2">
              <input type="color" aria-label={t("bo.cars.storefront.color")} className="h-11 w-14 rounded border border-slate-300" value={/^#[0-9a-fA-F]{6}$/.test(form.colorPrimary) ? form.colorPrimary : "#0F172A"} onChange={(e) => set("colorPrimary", e.target.value)} />
              <input id="sf-color" className={`${field} font-mono${bad(has("colorPrimary"))}`} value={form.colorPrimary} maxLength={7} onChange={(e) => set("colorPrimary", e.target.value)} />
            </div>
          </div>
          <div>
            <label className={label} htmlFor="sf-phone">{t("bo.cars.storefront.phone")}</label>
            <input id="sf-phone" className={field} value={form.phone} maxLength={40} inputMode="tel" onChange={(e) => set("phone", e.target.value)} />
          </div>
          <div>
            <CarPhone id="sf-whatsapp" label={t("bo.cars.storefront.whatsapp")} value={whatsapp} onChange={setWhatsapp} error={has("whatsapp")} />
            {has("whatsapp") && <p className="mt-1 text-xs text-red-600">{t("bo.cars.storefront.errors.whatsapp")}</p>}
          </div>
          <div>
            <label className={label} htmlFor="sf-email">{t("bo.cars.storefront.email")}</label>
            <input id="sf-email" type="email" className={field + bad(has("email"))} value={form.email} maxLength={120} onChange={(e) => set("email", e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor="sf-hours">{t("bo.cars.storefront.hours")}</label>
            <input id="sf-hours" className={field} value={form.openingHours} maxLength={200} onChange={(e) => set("openingHours", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="sf-about">{t("bo.cars.storefront.about")}</label>
            <textarea id="sf-about" className={`${field} min-h-[120px]`} value={form.about} maxLength={1500} onChange={(e) => set("about", e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={primary} disabled={pending}>{t("bo.cars.common.save")}</button>
          {note}
        </div>
      </form>

      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.cars.storefront.images")}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {(["logo", "cover"] as const).map((kind) => {
            const url = kind === "logo" ? storefront.logoUrl : storefront.coverUrl
            return (
              <div key={kind} className="space-y-2">
                <label className={label} htmlFor={`sf-${kind}`}>{t(`bo.cars.storefront.${kind}`)}</label>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {url ? <img src={url} alt="" className={kind === "logo" ? "h-16 w-auto rounded border border-slate-200 bg-white p-1" : "aspect-[3/1] w-full rounded-lg object-cover"} /> : (
                  <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">{t("bo.cars.storefront.noImage")}</p>
                )}
                <input id={`sf-${kind}`} type="file" accept="image/png,image/jpeg,image/webp" className="block w-full text-sm" disabled={pending} onChange={(e) => upload(kind, e.target.files?.[0])} />
              </div>
            )
          })}
        </div>
        <p className="text-xs text-slate-500">{t("bo.cars.storefront.imageHint")}</p>
      </section>
    </div>
  )
}
