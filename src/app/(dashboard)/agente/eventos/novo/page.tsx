import Link from "next/link"
import { notFound } from "next/navigation"

import { getBoAccess } from "@/lib/bo-access"
import { canManageEvents } from "@/lib/events"
import { CURRENCIES } from "@/lib/pc/catalog"
import { getBoI18n } from "@/i18n/bo-server"
import { EventForm } from "@/components/events/event-forms"

/** EVT-01 · "Novo evento". Nasce Rascunho; os tipos de entrada vêm a seguir. */

export const dynamic = "force-dynamic"

export default async function NovoEventoPage() {
  const access = await getBoAccess()
  if (!access.ok || !access.identity.tenant || !canManageEvents(access.identity)) notFound()
  const { t } = await getBoI18n()

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Link href="/agente/eventos" className="text-sm text-slate-500 hover:underline">
          ← {t("bo.events.list.title")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">{t("bo.events.list.new")}</h1>
        <p className="text-slate-500 mt-1">{t("bo.events.form.newHint")}</p>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <EventForm currencies={CURRENCIES} />
      </div>
    </div>
  )
}
