import { requirePartnerChannel } from "@/lib/channel-gate"

/**
 * EVT-14 · sem o canal Eventos VIP ligado, nada daqui existe: 404 em todas as
 * páginas de `/agente/eventos`, e não só a entrada escondida no menu.
 */
export default async function EventosLayout({ children }: { children: React.ReactNode }) {
  await requirePartnerChannel("EVT")
  return <>{children}</>
}
