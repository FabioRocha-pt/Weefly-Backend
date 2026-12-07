import { notFound } from "next/navigation"

import { boIdentity } from "@/lib/bo-access"
import { isCarsMaster, loadCarRequest } from "@/lib/cars/requests"
import { CarRequestDetail } from "@/components/cars/request-detail"

/** Cars A2 · um registo no Admin: aprovar, recusar com motivo, ou pedir documentos. */

export const dynamic = "force-dynamic"

export default async function AdminCarRequestPage({ params }: { params: { id: string } }) {
  if (!isCarsMaster(await boIdentity())) notFound()
  const request = await loadCarRequest(params.id, null)
  if (!request) notFound()
  return <CarRequestDetail request={request} master basePath="/gestao/carros/pedidos" backHref="/gestao/carros" />
}
