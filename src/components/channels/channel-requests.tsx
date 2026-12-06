"use client"

/**
 * WeeFly · P-05 (CTY-04) · pedir o canal Ministérios (empresa) e decidir (master).
 */

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n/provider"
import {
  approveChannelRequest,
  rejectChannelRequest,
  requestMinistriesChannel,
  type ChannelRequestResult,
} from "@/actions/channel-requests"
import type { ChannelRequest } from "@/lib/channel-requests"

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"

function useRun() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const run = (action: () => Promise<ChannelRequestResult>) =>
    start(async () => {
      setMessage(null)
      const result = await action()
      setMessage(result.ok ? { ok: true, text: result.notice ?? "✓" } : { ok: false, text: result.error })
      if (result.ok) router.refresh()
    })
  const note = message ? (
    <p className={message.ok ? "text-sm text-emerald-700" : "text-sm text-red-600"} role="status">
      {message.text}
    </p>
  ) : null
  return { pending, run, note }
}

/** A empresa pede o canal: uma nota opcional e um botão. */
export function RequestMinistriesChannel() {
  const { t } = useI18n()
  const { pending, run, note } = useRun()
  const [text, setText] = useState("")
  return (
    <div className="rounded-2xl border border-orange-200 bg-orange-50/40 p-5 space-y-3">
      <label className="block text-sm space-y-1">
        <span className="text-slate-600">{t("bo.channelRequests.note")}</span>
        <textarea
          className={`${field} min-h-[88px]`}
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("bo.channelRequests.notePlaceholder")}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={pending} onClick={() => run(() => requestMinistriesChannel({ note: text }))}>
          {t("bo.channelRequests.submit")}
        </Button>
        {note}
      </div>
    </div>
  )
}

/** O master decide: aprovar, ou recusar com motivo. */
export function PendingChannelRequestRow({ request }: { request: ChannelRequest }) {
  const { t } = useI18n()
  const { pending, run, note } = useRun()
  const [reason, setReason] = useState("")
  return (
    <li className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">{request.partnerName ?? "—"}</p>
          <p className="text-xs text-slate-500">{request.requestedByEmail}</p>
          {request.note && <p className="mt-1 text-sm text-slate-600 whitespace-pre-line">{request.note}</p>}
        </div>
        <Button
          size="sm"
          disabled={pending}
          onClick={() => {
            if (window.confirm(t("bo.channelRequests.approveConfirm", { partner: request.partnerName ?? "" })))
              run(() => approveChannelRequest(request.id))
          }}
        >
          {t("bo.channelRequests.approve")}
        </Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <input
          className={`${field} md:col-span-2`}
          value={reason}
          placeholder={t("bo.channelRequests.reason")}
          onChange={(e) => setReason(e.target.value)}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(() => rejectChannelRequest({ requestId: request.id, reason }))}
        >
          {t("bo.channelRequests.reject")}
        </Button>
      </div>
      {note}
    </li>
  )
}
