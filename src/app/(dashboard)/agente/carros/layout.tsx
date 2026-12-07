import { CarsTabs } from "@/components/cars/module"
import { carsContext } from "@/lib/cars/access"
import { getBoI18n } from "@/i18n/bo-server"

/**
 * CAR1-02 · o módulo Carros do agente: Frota · Lojas · Montra.
 *
 * Só abre a quem tem o produto Carros ligado. Para os outros, a página
 * `/agente/carros` continua a mostrar "Brevemente" (ou não existe).
 */
export default async function CarsModuleLayout({ children }: { children: React.ReactNode }) {
  const me = await carsContext()
  if (!me) return <>{children}</>
  const { t } = await getBoI18n()
  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{t("bo.cars.title")}</h1>
        <p className="text-sm text-slate-600">{t("bo.cars.subtitle", { company: me.partnerName })}</p>
      </header>
      <CarsTabs />
      {children}
    </div>
  )
}
