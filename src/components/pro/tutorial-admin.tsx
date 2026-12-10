"use client"

/**
 * WeeFly · P-06 (CTY-07) · o master carrega e substitui o tutorial em PDF,
 * um por língua (português, inglês, francês).
 */

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n/provider"
import { removeTutorial, uploadTutorial, type TutorialResult } from "@/actions/tutorial"

export interface TutorialRowView {
  locale: "pt" | "en" | "fr"
  url: string | null
  updatedLabel: string | null
  sizeLabel: string | null
}

function Row({ row }: { row: TutorialRowView }) {
  const { t } = useI18n()
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const run = (action: () => Promise<TutorialResult>) =>
    start(async () => {
      setMessage(null)
      try {
        const result = await action()
        setMessage(result.ok ? { ok: true, text: result.notice } : { ok: false, text: result.error })
        if (result.ok) {
          if (input.current) input.current.value = ""
          router.refresh()
        }
      } catch {
        setMessage({ ok: false, text: t("bo.tutorialPdf.errors.uploadFailed") })
      }
    })

  return (
    <li className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">{t(`bo.tutorialPdf.languages.${row.locale}`)}</p>
          {row.url ? (
            <p className="text-sm text-slate-500">
              <a href={row.url} target="_blank" rel="noopener" className="font-medium text-orange-700 hover:underline">
                {t("bo.tutorialPdf.open")}
              </a>
              {row.updatedLabel ? ` · ${t("bo.tutorialPdf.updated", { date: row.updatedLabel })}` : ""}
              {row.sizeLabel ? ` · ${row.sizeLabel}` : ""}
            </p>
          ) : (
            <p className="text-sm text-slate-500">{t("bo.tutorialPdf.missing")}</p>
          )}
        </div>
        {row.url && (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => {
              if (window.confirm(t("bo.tutorialPdf.removeConfirm"))) run(() => removeTutorial(row.locale))
            }}
          >
            {t("bo.tutorialPdf.remove")}
          </Button>
        )}
      </div>
      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          data.set("locale", row.locale)
          run(() => uploadTutorial(data))
        }}
      >
        <input
          ref={input}
          type="file"
          name="file"
          accept="application/pdf"
          required
          className="text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-slate-700"
          aria-label={t("bo.tutorialPdf.file")}
        />
        {/* DS-09 · um botão por língua: secundário. DS-06 · a carregar. */}
        <Button size="sm" variant="outline" type="submit" loading={pending} loadingLabel={t("bo.tutorialPdf.uploading")}>
          {row.url ? t("bo.tutorialPdf.replace") : t("bo.tutorialPdf.upload")}
        </Button>
      </form>
      {message && (
        <p className={message.ok ? "text-sm text-emerald-700" : "text-sm text-red-600"} role="status">
          {message.text}
        </p>
      )}
    </li>
  )
}

export function TutorialAdmin({ rows }: { rows: TutorialRowView[] }) {
  return (
    <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
      {rows.map((row) => (
        <Row key={row.locale} row={row} />
      ))}
    </ul>
  )
}
