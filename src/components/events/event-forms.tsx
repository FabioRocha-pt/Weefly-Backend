"use client"

/**
 * WeeFly · Eventos VIP · as peças do back-office (EVT-01 a EVT-04).
 *
 * Cada peça chama uma acção de `actions/events` e mostra a frase que ela
 * devolve, já na língua do agente. Quem pode escrever decide-o o servidor;
 * `canEdit` só esconde os botões a quem ia receber um "não pode".
 */

import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n/provider"
import {
  addEventPhoto,
  deleteEventPhoto,
  deleteTicketType,
  moveEventPhoto,
  saveEvent,
  saveEventCover,
  saveEventPhoto,
  saveEventPickup,
  saveEventPoster,
  saveTicketType,
  setEventStatus,
  type EventResult,
} from "@/actions/events"
import {
  EVENT_PHOTO_CAPTION_MAX,
  EVENT_PHOTO_TITLE_MAX,
  EVENT_PHOTOS_MAX,
  slugify,
  type EventAdmin,
  type EventDisplayStatus,
  type EventPhoto,
  type EventPickup,
  type EventStatus,
  type EventTicketType,
} from "@/lib/events-shared"
import { formatMoney } from "@/lib/proposal-math"

const field =
  "w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:bg-slate-100"
const labelClass = "block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"

function useAction() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const run = (action: () => Promise<EventResult>, after?: (result: EventResult & { ok: true }) => void) =>
    start(async () => {
      setMessage(null)
      const result = await action()
      setMessage(result.ok ? { ok: true, text: result.notice ?? "✓" } : { ok: false, text: result.error })
      if (result.ok) {
        after?.(result)
        router.refresh()
      }
    })
  const note = message ? (
    <p className={message.ok ? "text-sm text-emerald-700" : "text-sm text-red-600"} role="status">
      {message.text}
    </p>
  ) : null
  return { pending, run, note }
}

// ── o aeroporto: a pesquisa que já existe (`/api/airports`) ──────────────────

interface AirportHit {
  iata: string
  city: string
  name: string
  countryName: string
}

export function AirportField({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string
  value: string
  onChange: (iata: string, city: string) => void
  disabled?: boolean
}) {
  const [text, setText] = useState(value)
  const [hits, setHits] = useState<AirportHit[]>([])
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!/^[A-Z]{3}$/.test(value)) return
    const controller = new AbortController()
    fetch(`/api/airports?iata=${value}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const hit = (json?.results as AirportHit[] | undefined)?.[0]
        if (hit) setText(`${hit.iata} — ${hit.city || hit.name}`)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [value])

  useEffect(() => {
    if (!open || text.trim().length < 2) {
      setHits([])
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetch(`/api/airports?q=${encodeURIComponent(text.trim())}&limit=8`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => setHits((json?.results as AirportHit[] | undefined) ?? []))
        .catch(() => {})
    }, 180)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [text, open])

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [])

  return (
    <div ref={box} className="relative">
      <input
        id={id}
        className={field}
        value={text}
        disabled={disabled}
        autoComplete="off"
        placeholder="RAI"
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          /* Só uma entrada escolhida vale: escrever limpa o código guardado. */
          if (value) onChange("", "")
        }}
        onFocus={() => setOpen(true)}
      />
      {open && hits.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {hits.map((hit) => (
            <li key={hit.iata}>
              <button
                type="button"
                className="flex w-full items-baseline gap-2 px-3 py-2.5 text-left text-sm hover:bg-slate-50"
                onClick={() => {
                  setText(`${hit.iata} — ${hit.city || hit.name}`)
                  setOpen(false)
                  onChange(hit.iata, hit.city || "")
                }}
              >
                <span className="font-mono font-semibold text-slate-900">{hit.iata}</span>
                <span className="min-w-0 truncate text-slate-600">
                  {hit.city || hit.name} · {hit.countryName}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ── EVT-01 · o formulário do evento ──────────────────────────────────────────

export function EventForm({
  event,
  currencies,
  canEdit = true,
}: {
  /** Com evento, edita; sem, cria. */
  event?: EventAdmin
  currencies: string[]
  canEdit?: boolean
}) {
  const { t } = useI18n()
  const router = useRouter()
  const { pending, run, note } = useAction()
  const [v, setV] = useState({
    name: event?.name ?? "",
    slug: event?.slug ?? "",
    lineup: event?.lineup ?? "",
    description: event?.description ?? "",
    programme: event?.programme ?? "",
    startsOn: event?.startsOn ?? "",
    endsOn: event?.endsOn ?? "",
    doorsTime: event?.doorsTime ?? "",
    city: event?.city ?? "",
    airport: event?.airport ?? "",
    venueName: event?.venueName ?? "",
    venueAddress: event?.venueAddress ?? "",
    venueMapUrl: event?.venueMapUrl ?? "",
    organiserName: event?.organiserName ?? "",
    organiserContact: event?.organiserContact ?? "",
    minAge: event?.minAge === null || event?.minAge === undefined ? "" : String(event.minAge),
    currency: event?.currency ?? currencies[0] ?? "EUR",
    refundPolicy: event?.refundPolicy ?? "",
  })
  /* O slug segue o nome até alguém lhe mexer (ou o evento já existir). */
  const [slugTouched, setSlugTouched] = useState(Boolean(event))
  const set = <K extends keyof typeof v>(key: K, value: (typeof v)[K]) => setV((old) => ({ ...old, [key]: value }))
  const disabled = pending || !canEdit

  const input = (key: keyof typeof v, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={labelClass} htmlFor={`evt-${key}`}>
        {label}
      </label>
      <input
        id={`evt-${key}`}
        className={field}
        value={v[key]}
        disabled={disabled}
        onChange={(e) => set(key, e.target.value)}
        {...props}
      />
    </div>
  )

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        run(
          () => saveEvent(event?.id ?? null, v),
          (result) => {
            if (!event && result.id) router.push(`/agente/eventos/${result.id}`)
          }
        )
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="evt-name">
            {t("bo.events.form.name")}
          </label>
          <input
            id="evt-name"
            className={field}
            value={v.name}
            disabled={disabled}
            required
            maxLength={160}
            onChange={(e) => {
              const name = e.target.value
              setV((old) => ({ ...old, name, slug: slugTouched ? old.slug : slugify(name) }))
            }}
          />
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="evt-slug">
            {t("bo.events.form.slug")}
          </label>
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-sm text-slate-500">/eventos/</span>
            <input
              id="evt-slug"
              className={`${field} font-mono`}
              value={v.slug}
              disabled={disabled}
              maxLength={80}
              onChange={(e) => {
                setSlugTouched(true)
                set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))
              }}
            />
          </div>
          <p className="mt-1 text-xs text-slate-500">{t("bo.events.form.slugHint")}</p>
        </div>
        {input("lineup", t("bo.events.form.lineup"), { maxLength: 240 })}
        <div>
          <label className={labelClass} htmlFor="evt-currency">
            {t("bo.events.form.currency")}
          </label>
          <select
            id="evt-currency"
            className={field}
            value={v.currency}
            disabled={disabled}
            onChange={(e) => set("currency", e.target.value)}
          >
            {currencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="evt-description">
            {t("bo.events.form.description")}
          </label>
          <textarea
            id="evt-description"
            className={field}
            rows={3}
            maxLength={1200}
            value={v.description}
            disabled={disabled}
            onChange={(e) => set("description", e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="evt-programme">
            {t("bo.events.form.programme")}
          </label>
          <textarea
            id="evt-programme"
            className={field}
            rows={3}
            maxLength={1500}
            value={v.programme}
            disabled={disabled}
            onChange={(e) => set("programme", e.target.value)}
          />
          <p className="mt-1 text-xs text-slate-500">{t("bo.events.form.programmeHint")}</p>
        </div>
        {input("startsOn", t("bo.events.form.startsOn"), { type: "date" })}
        {input("endsOn", t("bo.events.form.endsOn"), { type: "date", min: v.startsOn || undefined })}
        {input("doorsTime", t("bo.events.form.doorsTime"), { type: "time" })}
        <div>
          <label className={labelClass} htmlFor="evt-airport">
            {t("bo.events.form.airport")}
          </label>
          <AirportField
            id="evt-airport"
            value={v.airport}
            disabled={disabled}
            onChange={(iata, city) => setV((old) => ({ ...old, airport: iata, city: old.city || city }))}
          />
        </div>
        {input("city", t("bo.events.form.city"), { maxLength: 120 })}
        {input("venueName", t("bo.events.form.venueName"), { maxLength: 160 })}
        {input("venueAddress", t("bo.events.form.venueAddress"), { maxLength: 240 })}
        {input("venueMapUrl", t("bo.events.form.venueMapUrl"), { type: "url", placeholder: "https://maps.app.goo.gl/…" })}
        {input("organiserName", t("bo.events.form.organiserName"), { maxLength: 160 })}
        {input("organiserContact", t("bo.events.form.organiserContact"), { maxLength: 240 })}
        {input("minAge", t("bo.events.form.minAge"), { type: "number", min: 0, max: 99, inputMode: "numeric" })}
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="evt-refund">
            {t("bo.events.form.refundPolicy")}
          </label>
          <textarea
            id="evt-refund"
            className={field}
            rows={2}
            maxLength={1500}
            value={v.refundPolicy}
            disabled={disabled}
            onChange={(e) => set("refundPolicy", e.target.value)}
          />
          <p className="mt-1 text-xs text-slate-500">{t("bo.events.form.organiserHint")}</p>
        </div>
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {event ? t("bo.events.form.save") : t("bo.events.form.create")}
          </Button>
          {note}
        </div>
      )}
    </form>
  )
}

// ── EVT-03 · o estado ────────────────────────────────────────────────────────

const STATUS_STYLE: Record<EventDisplayStatus, string> = {
  draft: "bg-slate-100 text-slate-700",
  published: "bg-emerald-100 text-emerald-800",
  sold_out: "bg-amber-100 text-amber-800",
  paused: "bg-orange-100 text-orange-800",
  closed: "bg-slate-200 text-slate-600",
}

export function EventStatusBadge({ status, label }: { status: EventDisplayStatus; label: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide ${STATUS_STYLE[status]}`}>
      {label}
    </span>
  )
}

export function EventStatusActions({ id, status, closed }: { id: string; status: EventStatus; closed: boolean }) {
  const { t } = useI18n()
  const { pending, run, note } = useAction()
  const go = (next: EventStatus) => run(() => setEventStatus(id, next))
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {status !== "published" && !closed && (
          <Button disabled={pending} onClick={() => go("published")}>
            {status === "paused" ? t("bo.events.status.resume") : t("bo.events.status.publish")}
          </Button>
        )}
        {status === "published" && !closed && (
          <Button variant="outline" disabled={pending} onClick={() => go("paused")}>
            {t("bo.events.status.pause")}
          </Button>
        )}
        {status !== "draft" && (
          <Button variant="outline" disabled={pending} onClick={() => go("draft")}>
            {t("bo.events.status.toDraft")}
          </Button>
        )}
      </div>
      {note}
    </div>
  )
}

// ── EVT-02 · os tipos de entrada ─────────────────────────────────────────────

function TypeRow({
  eventId,
  type,
  currency,
  canEdit,
  onDone,
}: {
  eventId: string
  type?: EventTicketType
  currency: string
  canEdit: boolean
  onDone?: () => void
}) {
  const { t } = useI18n()
  const { pending, run, note } = useAction()
  const [editing, setEditing] = useState(!type)
  const [v, setV] = useState({
    name: type?.name ?? "",
    description: type?.description ?? "",
    price: type ? (type.price / 100).toFixed(2).replace(".", ",") : "",
    capacity: type ? String(type.capacity) : "",
    active: type?.active ?? true,
  })
  const taken = type ? type.held + type.issued : 0

  if (type && !editing) {
    return (
      <li className={`rounded-xl border border-slate-200 p-4 ${type.active ? "bg-white" : "bg-slate-50 text-slate-500"}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-semibold text-slate-900 break-words">
              {type.name}
              {!type.active && (
                <span className="ml-2 text-xs font-bold uppercase text-slate-500">{t("bo.events.types.inactive")}</span>
              )}
            </div>
            {type.description && <div className="text-sm text-slate-500 break-words">{type.description}</div>}
            <div className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(type.price, currency)}</div>
          </div>
          {canEdit && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              {t("bo.events.types.edit")}
            </Button>
          )}
        </div>
        {/* EVT-02 · "ao lado de cada tipo: capacidade, retidas, emitidas, disponíveis". */}
        <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
          {(
            [
              ["capacity", type.capacity],
              ["held", type.held],
              ["issued", type.issued],
              ["available", type.available],
            ] as const
          ).map(([key, value]) => (
            <div key={key} className="rounded-lg bg-slate-50 px-1 py-2">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {t(`bo.events.types.${key}`)}
              </dt>
              <dd className={`text-lg font-bold ${key === "available" && value === 0 ? "text-red-600" : "text-slate-900"}`}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </li>
    )
  }

  return (
    <li className="rounded-xl border border-orange-200 bg-orange-50/40 p-4">
      <form
        className="grid gap-3 sm:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault()
          run(
            () => saveTicketType(eventId, { id: type?.id ?? null, ...v }),
            () => {
              setEditing(false)
              onDone?.()
            }
          )
        }}
      >
        <div className="sm:col-span-2">
          <label className={labelClass}>{t("bo.events.types.name")}</label>
          <input className={field} value={v.name} required maxLength={80} disabled={pending} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </div>
        <div>
          <label className={labelClass}>{t("bo.events.types.price", { currency })}</label>
          <input className={field} value={v.price} required inputMode="decimal" disabled={pending} onChange={(e) => setV({ ...v, price: e.target.value })} />
        </div>
        <div>
          <label className={labelClass}>{t("bo.events.types.capacity")}</label>
          <input
            className={field}
            type="number"
            min={taken}
            value={v.capacity}
            required
            inputMode="numeric"
            disabled={pending}
            onChange={(e) => setV({ ...v, capacity: e.target.value })}
          />
        </div>
        <div className="sm:col-span-4">
          <label className={labelClass}>{t("bo.events.types.description")}</label>
          <input className={field} value={v.description} maxLength={240} disabled={pending} onChange={(e) => setV({ ...v, description: e.target.value })} />
        </div>
        {type && (
          <p className="sm:col-span-4 text-xs text-slate-600">
            {t("bo.events.types.takenHint", { held: type.held, issued: type.issued, min: taken })}
          </p>
        )}
        <div className="sm:col-span-4 flex flex-wrap items-center gap-3">
          {type && (
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className="h-5 w-5" checked={v.active} disabled={pending} onChange={(e) => setV({ ...v, active: e.target.checked })} />
              {t("bo.events.types.active")}
            </label>
          )}
          <Button type="submit" disabled={pending}>
            {t("bo.events.types.save")}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setEditing(false)
              onDone?.()
            }}
          >
            {t("bo.events.types.cancel")}
          </Button>
          {type && taken === 0 && (
            <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => deleteTicketType(eventId, type.id))}>
              {t("bo.events.types.delete")}
            </Button>
          )}
        </div>
        <div className="sm:col-span-4">{note}</div>
      </form>
    </li>
  )
}

export function TicketTypes({
  eventId,
  types,
  currency,
  canEdit,
}: {
  eventId: string
  types: EventTicketType[]
  currency: string
  canEdit: boolean
}) {
  const { t } = useI18n()
  const [adding, setAdding] = useState(false)
  return (
    <div className="space-y-3">
      {types.length === 0 && !adding && (
        <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
          {t("bo.events.types.empty")}
        </p>
      )}
      <ul className="space-y-3">
        {types.map((type) => (
          <TypeRow key={type.id} eventId={eventId} type={type} currency={currency} canEdit={canEdit} />
        ))}
        {adding && <TypeRow eventId={eventId} currency={currency} canEdit onDone={() => setAdding(false)} />}
      </ul>
      {canEdit && !adding && (
        <Button variant="outline" onClick={() => setAdding(true)}>
          {t("bo.events.types.add")}
        </Button>
      )}
    </div>
  )
}

// ── EVT-04 · como levantar a pulseira ────────────────────────────────────────

export function PickupForm({ eventId, pickup, canEdit }: { eventId: string; pickup: EventPickup; canEdit: boolean }) {
  const { t } = useI18n()
  const { pending, run, note } = useAction()
  const [v, setV] = useState({
    place: pickup.place,
    address: pickup.address,
    mapUrl: pickup.mapUrl,
    zone: pickup.zone,
    instructions: pickup.instructions,
    phones: pickup.phones.join(", "),
    hours: pickup.hours.length ? pickup.hours : [],
  })
  const disabled = pending || !canEdit
  const setHour = (index: number, patch: Partial<EventPickup["hours"][number]>) =>
    setV((old) => ({ ...old, hours: old.hours.map((slot, i) => (i === index ? { ...slot, ...patch } : slot)) }))

  const line = (key: "place" | "address" | "mapUrl" | "zone" | "phones", props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={labelClass} htmlFor={`pk-${key}`}>
        {t(`bo.events.pickup.${key}`)}
      </label>
      <input id={`pk-${key}`} className={field} value={v[key]} disabled={disabled} onChange={(e) => setV({ ...v, [key]: e.target.value })} {...props} />
    </div>
  )

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        run(() =>
          saveEventPickup(eventId, {
            ...v,
            phones: v.phones
              .split(/[,;\n]+/)
              .map((p) => p.trim())
              .filter(Boolean),
          })
        )
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {line("place", { maxLength: 160 })}
        {line("address", { maxLength: 240 })}
        {line("mapUrl", { type: "url", placeholder: "https://maps.app.goo.gl/…" })}
        {line("phones", { placeholder: "+238 …, +238 …" })}
        <div className="sm:col-span-2">{line("zone", { maxLength: 240 })}</div>
      </div>

      <div>
        <div className={labelClass}>{t("bo.events.pickup.hours")}</div>
        <ul className="space-y-2">
          {v.hours.map((slot, index) => (
            <li key={index} className="flex flex-wrap items-center gap-2">
              <input type="date" className={`${field} w-auto flex-1 min-w-[9rem]`} value={slot.day} disabled={disabled} onChange={(e) => setHour(index, { day: e.target.value })} />
              <input type="time" className={`${field} w-auto`} value={slot.from} disabled={disabled} onChange={(e) => setHour(index, { from: e.target.value })} />
              <span className="text-slate-400">–</span>
              <input type="time" className={`${field} w-auto`} value={slot.to} disabled={disabled} onChange={(e) => setHour(index, { to: e.target.value })} />
              {canEdit && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => setV((old) => ({ ...old, hours: old.hours.filter((_, i) => i !== index) }))}
                >
                  {t("bo.events.pickup.removeHour")}
                </Button>
              )}
            </li>
          ))}
        </ul>
        {canEdit && v.hours.length < 14 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            disabled={pending}
            onClick={() => setV((old) => ({ ...old, hours: [...old.hours, { day: "", from: "10:00", to: "" }] }))}
          >
            {t("bo.events.pickup.addHour")}
          </Button>
        )}
        <p className="mt-1 text-xs text-slate-500">{t("bo.events.pickup.hoursHint")}</p>
      </div>

      <div>
        <label className={labelClass} htmlFor="pk-instructions">
          {t("bo.events.pickup.instructions")}
        </label>
        <textarea
          id="pk-instructions"
          className={field}
          rows={3}
          maxLength={1500}
          value={v.instructions}
          disabled={disabled}
          onChange={(e) => setV({ ...v, instructions: e.target.value })}
        />
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {t("bo.events.pickup.save")}
          </Button>
          {note}
        </div>
      )}
    </form>
  )
}

// ── EVT-01 · a imagem de capa ────────────────────────────────────────────────

export function CoverForm({ eventId, cover, canEdit }: { eventId: string; cover: string | null; canEdit: boolean }) {
  const { t } = useI18n()
  const { pending, run, note } = useAction()
  const input = useRef<HTMLInputElement>(null)
  const send = (remove: boolean) => {
    const data = new FormData()
    data.set("eventId", eventId)
    if (remove) data.set("remove", "1")
    else {
      const file = input.current?.files?.[0]
      if (!file) return
      data.set("image", file)
    }
    run(
      () => saveEventCover(data),
      () => {
        if (input.current) input.current.value = ""
      }
    )
  }
  return (
    <div className="space-y-3">
      {cover ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={cover} alt="" className="aspect-[1200/630] w-full max-w-md rounded-xl border border-slate-200 object-cover" />
      ) : (
        <div className="flex aspect-[1200/630] w-full max-w-md items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-400">
          {t("bo.events.cover.none")}
        </div>
      )}
      {canEdit && (
        <>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={pending}
            className="block w-full text-sm text-slate-600 file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:font-semibold"
            onChange={() => send(false)}
          />
          <p className="text-xs text-slate-500">{t("bo.events.cover.hint")}</p>
          {cover && (
            <Button variant="outline" size="sm" disabled={pending} onClick={() => send(true)}>
              {t("bo.events.cover.remove")}
            </Button>
          )}
          {pending && <p className="text-sm text-slate-500">{t("bo.events.cover.uploading")}</p>}
          {note}
        </>
      )}
    </div>
  )
}

// ── o cartaz (0050) ──────────────────────────────────────────────────────────

const fileInput =
  "block w-full text-sm text-slate-600 file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:font-semibold"

export function PosterForm({ eventId, poster, canEdit }: { eventId: string; poster: string | null; canEdit: boolean }) {
  const { t } = useI18n()
  const { pending, run, note } = useAction()
  const input = useRef<HTMLInputElement>(null)
  const send = (remove: boolean) => {
    const data = new FormData()
    data.set("eventId", eventId)
    if (remove) data.set("remove", "1")
    else {
      const file = input.current?.files?.[0]
      if (!file) return
      data.set("image", file)
    }
    run(
      () => saveEventPoster(data),
      () => {
        if (input.current) input.current.value = ""
      }
    )
  }
  return (
    <div className="space-y-3">
      {poster ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={poster} alt="" className="max-h-80 w-auto max-w-full rounded-xl border border-slate-200 object-contain" />
      ) : (
        <div className="flex h-40 w-full max-w-[200px] items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-400">
          {t("bo.events.poster.none")}
        </div>
      )}
      {canEdit && (
        <>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label={t("bo.events.poster.title")}
            disabled={pending}
            className={fileInput}
            onChange={() => send(false)}
          />
          <p className="text-xs text-slate-500">{t("bo.events.poster.hint")}</p>
          {poster && (
            <Button variant="outline" size="sm" disabled={pending} onClick={() => send(true)}>
              {t("bo.events.poster.remove")}
            </Button>
          )}
          {pending && <p className="text-sm text-slate-500">{t("bo.events.cover.uploading")}</p>}
          {note}
        </>
      )}
    </div>
  )
}

// ── a galeria (0050) ─────────────────────────────────────────────────────────

function PhotoRow({
  eventId,
  photo,
  index,
  total,
  canEdit,
}: {
  eventId: string
  photo: EventPhoto
  index: number
  total: number
  canEdit: boolean
}) {
  const { t } = useI18n()
  const { pending, run, note } = useAction()
  const [title, setTitle] = useState(photo.title ?? "")
  const [caption, setCaption] = useState(photo.caption ?? "")
  const dirty = title !== (photo.title ?? "") || caption !== (photo.caption ?? "")
  const n = index + 1
  return (
    <li className="rounded-xl border border-slate-200 p-3" data-photo={photo.id}>
      <div className="grid gap-3 sm:grid-cols-[96px_1fr_1.2fr]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.thumbUrl} alt="" className="aspect-[4/3] w-24 rounded-lg bg-slate-100 object-cover" />
        <div>
          <label className={labelClass} htmlFor={`photo-title-${photo.id}`}>
            {t("bo.events.gallery.photoTitle")}
          </label>
          <input
            id={`photo-title-${photo.id}`}
            className={field}
            maxLength={EVENT_PHOTO_TITLE_MAX}
            value={title}
            disabled={pending || !canEdit}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor={`photo-caption-${photo.id}`}>
            {t("bo.events.gallery.photoCaption")}
          </label>
          <input
            id={`photo-caption-${photo.id}`}
            className={field}
            maxLength={EVENT_PHOTO_CAPTION_MAX}
            value={caption}
            disabled={pending || !canEdit}
            onChange={(e) => setCaption(e.target.value)}
          />
        </div>
      </div>
      {canEdit && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={pending || !dirty} onClick={() => run(() => saveEventPhoto(eventId, photo.id, { title, caption }))}>
            {t("bo.events.gallery.save")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending || index === 0}
            aria-label={t("bo.events.gallery.moveUp", { n })}
            onClick={() => run(() => moveEventPhoto(eventId, photo.id, -1))}
          >
            ↑
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending || index === total - 1}
            aria-label={t("bo.events.gallery.moveDown", { n })}
            onClick={() => run(() => moveEventPhoto(eventId, photo.id, 1))}
          >
            ↓
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            aria-label={t("bo.events.gallery.removeN", { n })}
            onClick={() => {
              if (window.confirm(t("bo.events.gallery.removeConfirm"))) run(() => deleteEventPhoto(eventId, photo.id))
            }}
          >
            {t("bo.events.gallery.remove")}
          </Button>
          {note}
        </div>
      )}
    </li>
  )
}

export function GalleryForm({ eventId, photos, canEdit }: { eventId: string; photos: EventPhoto[]; canEdit: boolean }) {
  const { t } = useI18n()
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [pending, start] = useTransition()
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const room = EVENT_PHOTOS_MAX - photos.length

  /* Uma fotografia por pedido: várias juntas passavam o limite do servidor. */
  const upload = () => {
    const files = Array.from(input.current?.files ?? [])
    if (files.length === 0) return
    start(async () => {
      setStatus(null)
      let added = 0
      let failure: string | null = null
      for (const file of files.slice(0, room)) {
        const data = new FormData()
        data.set("eventId", eventId)
        data.set("image", file)
        const result = await addEventPhoto(data)
        if (result.ok) added += 1
        else failure = `${file.name}: ${result.error}`
      }
      const skipped = files.length - Math.min(files.length, room)
      const parts = [t("bo.events.gallery.added", { n: added })]
      if (skipped > 0) parts.push(t("bo.events.gallery.skipped", { n: skipped, max: EVENT_PHOTOS_MAX }))
      if (failure) parts.push(failure)
      setStatus({ ok: !failure && skipped === 0, text: parts.join(" ") })
      if (input.current) input.current.value = ""
      router.refresh()
    })
  }

  return (
    <div className="space-y-3">
      {photos.length === 0 ? (
        <p className="text-sm text-slate-500">{t("bo.events.gallery.empty")}</p>
      ) : (
        <ul className="space-y-2">
          {photos.map((photo, index) => (
            <PhotoRow key={photo.id} eventId={eventId} photo={photo} index={index} total={photos.length} canEdit={canEdit} />
          ))}
        </ul>
      )}
      {canEdit && (
        <>
          <input
            ref={input}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            aria-label={t("bo.events.gallery.add")}
            disabled={pending || room <= 0}
            className={fileInput}
            onChange={upload}
          />
          <p className="text-xs text-slate-500">{t("bo.events.gallery.hint", { max: EVENT_PHOTOS_MAX })}</p>
          {pending && <p className="text-sm text-slate-500">{t("bo.events.cover.uploading")}</p>}
          {status && (
            <p className={status.ok ? "text-sm text-emerald-700" : "text-sm text-red-600"} role="status">
              {status.text}
            </p>
          )}
        </>
      )}
    </div>
  )
}
