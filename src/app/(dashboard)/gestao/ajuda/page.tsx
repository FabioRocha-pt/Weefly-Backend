import { notFound } from "next/navigation"

import { boIdentity } from "@/lib/bo-access"
import { listTutorials } from "@/lib/tutorial"
import { BO_LOCALES } from "@/i18n/bo"
import { LOCALE_TAGS } from "@/i18n/config"
import { getBoI18n } from "@/i18n/bo-server"
import { getBoTimeZone } from "@/lib/bo-timezone-server"
import { TutorialAdmin, type TutorialRowView } from "@/components/pro/tutorial-admin"

/**
 * P-06 (CTY-07) · Admin · o tutorial em PDF da Ajuda, um por língua. Só o
 * Admin WeeFly: a server action volta a verificar.
 */

export const dynamic = "force-dynamic"

export default async function TutorialAdminPage() {
  const identity = await boIdentity()
  if (!identity?.profile || identity.profile.manageUsers !== "all" || !identity.profile.crossPartner) notFound()

  const { t, locale } = await getBoI18n()
  const files = await listTutorials()
  const timeZone = await getBoTimeZone()
  const date = new Intl.DateTimeFormat(LOCALE_TAGS[locale], { dateStyle: "medium", timeStyle: "short", timeZone })

  const rows: TutorialRowView[] = BO_LOCALES.map((code) => {
    const file = files[code]
    return {
      locale: code,
      url: file?.url ?? null,
      updatedLabel: file?.updatedAt ? date.format(new Date(file.updatedAt)) : null,
      sizeLabel: file?.sizeBytes ? `${(file.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : null,
    }
  })

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t("bo.tutorialPdf.title")}</h1>
        <p className="text-slate-500 mt-1">{t("bo.tutorialPdf.subtitle")}</p>
      </div>
      <TutorialAdmin rows={rows} />
      <p className="text-xs text-slate-500">{t("bo.tutorialPdf.rules")}</p>
    </div>
  )
}
