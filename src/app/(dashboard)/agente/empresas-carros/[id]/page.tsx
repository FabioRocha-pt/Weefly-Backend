import { notFound } from "next/navigation"

import { boIdentity } from "@/lib/bo-access"
import { loadCarRequest, partnerMayRegisterCars } from "@/lib/cars/requests"
import { CarRequestDetail } from "@/components/cars/request-detail"

/** Cars A1 · um registo do parceiro: só os dele (o filtro é o parceiro da sessão). */

export const dynamic = "force-dynamic"

export default async function PartnerCarRequestPage({ params }: { params: { id: string } }) {
  const identity = await boIdentity()
  if (!identity?.tenant || !(await partnerMayRegisterCars(identity))) notFound()
  const request = await loadCarRequest(params.id, identity.tenant.partnerId)
  if (!request) notFound()
  return <CarRequestDetail request={request} master={false} basePath="/agente/empresas-carros" backHref="/agente/empresas-carros" />
}
