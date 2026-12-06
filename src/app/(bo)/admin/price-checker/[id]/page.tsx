import { notFound } from "next/navigation"

import { getBoAccess, listBoSellers } from "@/lib/bo-access"
import { loadBoCase } from "@/lib/pc/bo-queue"
import { caseInScope, getBoScope, liveIntervention, scopeForCase } from "@/lib/bo-scope"
import { listExternalPayments } from "@/lib/b2g"
import { formatAmount } from "@/lib/case-status"
import type { BoIdentity } from "@/lib/bo-access"
import { ExternalPaymentPanel } from "@/components/b2g/b2g-forms"
import { getPcPayment, listProofs } from "@/lib/pc/payment"
import { getPublishedProposal } from "@/lib/proposals"
import { listCaseEvents } from "@/lib/case-events"
import { listCaseNotifications } from "@/lib/notifications"
import {
  listPassengerBaggage,
  listPassengerSeats,
  listSegmentIssuance,
} from "@/lib/issuance"
import { listTicketDocuments } from "@/lib/tickets/store"
import { createAdminClient } from "@/utils/supabase/admin"
import { BoCaseView } from "@/components/bo/case-view"
import { EventCasePanel } from "@/components/events/case-panel"
import { underagePassengers } from "@/lib/events-shared"
import { getCaseEvent } from "@/lib/events"
import { getBoI18n } from "@/i18n/bo-server"
import { InterventionBanner } from "@/components/admin/intervention"
import type { CasePassenger } from "@/lib/case-status"
import { withPassengerContacts } from "@/lib/pc/passenger-contacts"

/**
 * B3 · a ficha do caso.
 *
 * Sete abas, e o que decide qual abre é o estado: um caso com comprovativo à
 * espera abre no Pagamento, porque é aí que está o trabalho. O `?aba=` da fila
 * sobrepõe-se, para quem clicou em "Validar" cair exatamente onde queria.
 */

export const dynamic = "force-dynamic"

export default async function BoCasePage({
  params,
  searchParams,
}: {
  params: { id: string }
  searchParams: Record<string, string | string[] | undefined>
}) {
  const access = await getBoAccess()
  if (!access.ok) return null

  /* TEN-03 · um caso de outro parceiro, aberto pelo endereço, não existe. */
  if (!(await caseInScope(params.id))) notFound()

  /* ADM-04 · durante uma intervenção, a ficha lê-se no parceiro do caso. */
  const detail = await loadBoCase(await scopeForCase(params.id), params.id)
  if (!detail) notFound()

  const admin = createAdminClient()

  const [
    payment,
    proposal,
    events,
    notifications,
    sellers,
    seats,
    documents,
    passengers,
    segmentIssuance,
    passengerBaggage,
  ] = await Promise.all([
    getPcPayment(params.id),
    getPublishedProposal(params.id),
    listCaseEvents(params.id),
    /* NT-06 · o registo de entrega, que a aba Comunicações mostra. */
    listCaseNotifications(params.id),
    /* BO-14 · os vendedores que existem no sistema, para o seletor. */
    listBoSellers(),
    /* EM-01 · os lugares por passageiro e por voo. */
    listPassengerSeats(params.id),
    /* EM-03 · o PDF já existe? Decide entre "gerar" e "reenviar". */
    listTicketDocuments(params.id),
    admin
      ? admin
          .from("case_passengers")
          .select(
            "id, position, passenger_type, title, first_name, last_name, gender, birth_date, nationality, passport_number, passport_expiry, issuing_country, ticket_number, seat_outbound, seat_inbound"
          )
          .eq("case_id", params.id)
          .order("position")
          .then(({ data }) => (data ?? []) as unknown as CasePassenger[])
          /* MIN-03 · o contacto de cada passageiro, quando o há. */
          .then((rows) => withPassengerContacts(admin, params.id, rows))
      : Promise.resolve([] as CasePassenger[]),
    /* T-04 · o documento de cada voo e a bagagem de cada passageiro em cada
       voo. Um bilhete de ida e volta tem um cupão por voo, e sem estas duas
       leituras o ecrã da emissão só sabia descrever o primeiro. */
    listSegmentIssuance(params.id),
    listPassengerBaggage(params.id),
  ])

  const proofs = payment ? await listProofs(payment.id) : []

  /*
   * PAR-07 · um caso de ministério paga-se fora da plataforma: o painel do
   * pagamento externo, com o saldo da bolsa ao lado. Só quando o caso tem
   * ministério — o retalho continua exactamente como estava.
   */
  const external = await loadExternalPanel(params.id, access.identity)

  const requestedTab = Array.isArray(searchParams.aba)
    ? searchParams.aba[0]
    : searchParams.aba

  /* ADM-04 · a intervenção em curso fica à vista enquanto durar. */
  const intervention = await liveIntervention(params.id)

  /* EVT-08 · um pedido de evento mostra as entradas dele, só para ler. */
  const caseEvent = await getCaseEvent(params.id, { withCodes: true })
  const eventT = caseEvent ? (await getBoI18n()).t : null

  return (
    <>
      {intervention && (
        <div className="page" style={{ paddingBottom: 0 }}>
          <InterventionBanner caseId={params.id} reason={intervention.reason} expiresAt={intervention.expiresAt} />
        </div>
      )}
      {caseEvent && eventT && (
        <div className="page" style={{ paddingBottom: 0 }}>
          <EventCasePanel event={caseEvent} t={eventT} cancelled={detail.row.stage === "cancelado"} />
        </div>
      )}
      {external && (
        <div className="page" style={{ paddingBottom: 0 }}>
          <ExternalPaymentPanel
            caseId={params.id}
            orgName={external.orgName}
            balance={formatAmount(external.balance, external.currency)}
            currency={external.currency}
            suggestedAmount={payment ? String(payment.amount / 100) : ""}
            payments={external.payments}
            canReverse={external.canReverse}
          />
        </div>
      )}
    <BoCaseView
      detail={detail}
      payment={payment}
      proofs={proofs}
      proposal={proposal}
      passengers={passengers}
      events={events}
      notifications={notifications}
      sellers={sellers}
      seats={seats}
      segmentIssuance={segmentIssuance}
      passengerBaggage={passengerBaggage}
      hasTicketDocument={documents.some((d) => d.passenger_id === null)}
      initialTab={requestedTab}
      viewer={{ label: access.identity.label, email: access.identity.email }}
      ageWarnings={underagePassengers(passengers, caseEvent)}
    />
    </>
  )
}

async function loadExternalPanel(caseId: string, identity: BoIdentity) {
  const scope = await getBoScope()
  if (!scope) return null
  const { data } = await scope.db
    .from("booking_cases")
    .select("organisation:organisations(id, name, currency)")
    .eq("id", caseId)
    .maybeSingle()
  const raw = (data as { organisation: unknown } | null)?.organisation
  const org = (Array.isArray(raw) ? raw[0] : raw) as { id: string; name: string; currency: string } | null
  if (!org) return null

  const [{ data: movements }, payments] = await Promise.all([
    scope.db.from("budget_movements").select("delta").eq("organisation_id", org.id),
    listExternalPayments(caseId),
  ])
  const balance = ((movements ?? []) as { delta: number }[]).reduce((s, m) => s + Number(m.delta), 0)

  return {
    orgName: org.name,
    currency: org.currency,
    balance,
    canReverse: Boolean(identity.profile && identity.profile.manageUsers !== "none"),
    payments: payments.map((p) => ({
      id: p.id,
      amount: formatAmount(p.amount, p.currency),
      paidOn: p.paidOn,
      method: p.method,
      reference: p.reference,
      confirmedByEmail: p.confirmedByEmail,
      confirmedAt: p.confirmedAt,
      reversedAt: p.reversedAt,
      reversedByEmail: p.reversedByEmail,
      reversalReason: p.reversalReason,
    })),
  }
}
