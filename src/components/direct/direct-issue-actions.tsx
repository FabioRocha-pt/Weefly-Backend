"use client"

/**
 * WeeFly · EMD-05 · EMD-06 · EMD-07 · o que se faz a uma emissão já registada.
 *
 * Enviar por email, descarregar o PDF e copiar o link (cada envio fica
 * registado); anular com motivo; marcar como pago. Valores, passageiros e
 * voos não têm aqui campo nenhum: depois de emitido não se edita.
 */

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n/provider"
import {
  createDirectDraft,
  logDirectLinkCopied,
  markDirectIssuePaid,
  sendDirectIssueEmail,
  setDirectIssuePermission,
  voidDirectIssue,
  type DirectResult,
} from "@/actions/direct-issue"
import { PAYMENT_METHODS } from "@/lib/direct-issue-shared"

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
const label = "block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1"

function useRun() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const run = (action: () => Promise<DirectResult>, after?: () => void) =>
    start(async () => {
      setMessage(null)
      const result = await action()
      setMessage(result.ok ? (result.notice ? { ok: true, text: result.notice } : null) : { ok: false, text: result.error })
      if (result.ok) {
        after?.()
        router.refresh()
      }
    })
  const note = message ? (
    <p className={message.ok ? "text-sm text-emerald-700" : "text-sm text-red-600"} role="status">
      {message.text}
    </p>
  ) : null
  return { pending, run, note, setMessage }
}

/** "Nova emissão direta": cria o rascunho e abre-o. */
export function NewDirectIssueButton({ replacesId, labelKey = "bo.direct.new" }: { replacesId?: string; labelKey?: string }) {
  const { t } = useI18n()
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null)
            const result = await createDirectDraft(replacesId)
            if (result.ok) router.push(`/agente/emissao-direta/${result.id}`)
            else setError(result.error)
          })
        }
      >
        {t(labelKey)}
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </span>
  )
}

/** EMD-05 · enviar por email, descarregar, copiar link. */
export function DirectIssueSend({ id, link, email }: { id: string; link: string; email: string | null }) {
  const { t } = useI18n()
  const { pending, run, note, setMessage } = useRun()
  const router = useRouter()

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
    } catch {
      setMessage({ ok: false, text: t("bo.direct.detail.copyFailed") })
      return
    }
    run(async () => {
      const result = await logDirectLinkCopied(id)
      return result.ok ? { ok: true, notice: t("bo.direct.detail.copied") } : result
    })
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pending || !email}
          onClick={() => {
            if (window.confirm(t("bo.direct.detail.sendConfirm", { email: email ?? "" }))) run(() => sendDirectIssueEmail(id))
          }}
        >
          {t("bo.direct.detail.sendEmail")}
        </Button>
        <a
          className="inline-flex items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
          href={`/api/bo/emissao-direta/${id}/pdf?download=1`}
          /* O registo do descarregamento é escrito pela rota; a página volta a
             ler o histórico um instante depois. */
          onClick={() => setTimeout(() => router.refresh(), 1500)}
        >
          {t("bo.direct.detail.download")}
        </a>
        <Button variant="outline" disabled={pending || !link} onClick={() => void copy()}>
          {t("bo.direct.detail.copyLink")}
        </Button>
      </div>
      {link && <p className="break-all font-mono text-xs text-slate-500">{link}</p>}
      {note}
    </div>
  )
}

/** EMD-06 · anular, com motivo obrigatório. */
export function DirectIssueVoid({ id }: { id: string }) {
  const { t } = useI18n()
  const { pending, run, note } = useRun()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t("bo.direct.detail.void")}
      </Button>
    )
  }
  return (
    <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/50 p-4">
      <p className="text-sm text-slate-700">{t("bo.direct.detail.voidExplain")}</p>
      <div>
        <label className={label} htmlFor="emd-void-reason">
          {t("bo.direct.detail.voidReason")}
        </label>
        <textarea
          id="emd-void-reason"
          className={`${field} min-h-[80px]`}
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="destructive" disabled={pending || reason.trim().length < 3} onClick={() => run(() => voidDirectIssue(id, reason))}>
          {t("bo.direct.detail.voidConfirm")}
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
          {t("bo.direct.detail.cancel")}
        </Button>
        {note}
      </div>
    </div>
  )
}

/** EMD-07 · "Marcar como pago": método, data, referência e comprovativo. */
export function DirectIssueMarkPaid({ id, today, compact = false }: { id: string; today: string; compact?: boolean }) {
  const { t } = useI18n()
  const { pending, run, note } = useRun()
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <Button variant={compact ? "outline" : "default"} size={compact ? "sm" : "default"} onClick={() => setOpen(true)}>
        {t("bo.direct.detail.markPaid")}
      </Button>
    )
  }
  return (
    <form
      className="grid gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-left sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        data.set("id", id)
        run(() => markDirectIssuePaid(data), () => setOpen(false))
      }}
    >
      <div>
        <label className={label} htmlFor={`emd-paid-method-${id}`}>
          {t("bo.direct.form.method")}
        </label>
        <select id={`emd-paid-method-${id}`} name="method" required className={field} defaultValue="">
          <option value="" disabled>
            —
          </option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {t(`bo.direct.methods.${m}`)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={label} htmlFor={`emd-paid-date-${id}`}>
          {t("bo.direct.form.paymentDate")}
        </label>
        <input id={`emd-paid-date-${id}`} name="date" type="date" required defaultValue={today} max={today} className={field} />
      </div>
      <div>
        <label className={label} htmlFor={`emd-paid-ref-${id}`}>
          {t("bo.direct.form.paymentReference")}
        </label>
        <input id={`emd-paid-ref-${id}`} name="reference" maxLength={80} className={field} />
      </div>
      <div>
        <label className={label} htmlFor={`emd-paid-file-${id}`}>
          {t("bo.direct.form.proof")}
        </label>
        <input id={`emd-paid-file-${id}`} name="file" type="file" accept="application/pdf,image/png,image/jpeg" className="block text-sm" />
        <p className="mt-1 text-xs text-slate-500">{t("bo.direct.form.proofHint")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {t("bo.direct.detail.markPaidConfirm")}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
          {t("bo.direct.detail.cancel")}
        </Button>
        {note}
      </div>
    </form>
  )
}

/** EMD-01 · o Admin liga e desliga a permissão, por pessoa. */
export function DirectIssuePermissions({ users }: { users: { email: string; label: string; enabled: boolean }[] }) {
  const { t } = useI18n()
  const { pending, run, note } = useRun()
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{t("bo.direct.permission.title")}</h2>
        <p className="text-sm text-slate-500">{t("bo.direct.permission.subtitle")}</p>
      </div>
      <ul className="divide-y divide-slate-100 text-sm">
        {users.map((u) => (
          <li key={u.email} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span>
              <span className="font-medium text-slate-900">{u.label}</span> <span className="text-slate-500">{u.email}</span>
            </span>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={u.enabled}
                disabled={pending}
                onChange={(e) => run(() => setDirectIssuePermission(u.email, e.target.checked))}
              />
              {t("bo.direct.permission.label")}
            </label>
          </li>
        ))}
      </ul>
      {note}
    </section>
  )
}
