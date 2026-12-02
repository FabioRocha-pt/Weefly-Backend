/**
 * WeeFly · Eventos VIP · EVT-05 · o que as páginas públicas do evento leem.
 *
 * `/eventos/<slug>` abre sem login. O evento vem pelo slug; a marca é a da
 * empresa que o vende. Num subdomínio de uma empresa só abrem os eventos
 * dessa empresa — o de outra dá "não encontrado", nunca a página dela com a
 * marca errada.
 *
 * SÓ SERVIDOR.
 */

import { cache } from "react"

import { airportByIata } from "@/lib/airports"
import { clientBrandForSlug, weeflyBrand, type Brand } from "@/lib/brand"
import { getPublicEvent, type PublicEvent } from "@/lib/events"
import {
  eventDisplayStatus,
  suggestedDates,
  type EventDisplayStatus,
  type PublicEventForRequest,
} from "@/lib/events-shared"
import { hostPartnerSlug } from "@/lib/host-partner"

export interface EventPage extends PublicEvent {
  status: EventDisplayStatus
  brand: Brand
  airportLabel: string
}

export const loadEventPage = cache(async (slug: string): Promise<EventPage | null> => {
  const found = await getPublicEvent(slug)
  if (!found) return null

  const hostSlug = hostPartnerSlug()
  if (hostSlug && hostSlug !== found.partner.slug) return null

  const brand =
    (found.partner.isOperator ? null : await clientBrandForSlug(found.partner.slug)) ?? (await weeflyBrand())
  const airport = airportByIata(found.event.airport)

  return {
    ...found,
    status: eventDisplayStatus(found.event, found.types),
    brand,
    airportLabel: airport?.city || airport?.name || found.event.city || found.event.airport || "",
  }
})

/** O que o formulário do pedido precisa de saber (EVT-06). */
export function eventForRequest(page: EventPage): PublicEventForRequest | null {
  const { event, types } = page
  if (!event.airport || !event.startsOn) return null
  const dates = suggestedDates(event.startsOn, event.endsOn)
  return {
    slug: event.slug,
    name: event.name,
    airport: event.airport,
    airportLabel: page.airportLabel,
    startsOn: event.startsOn,
    endsOn: event.endsOn ?? event.startsOn,
    currency: event.currency,
    minAge: event.minAge,
    suggestedDepart: dates.depart,
    suggestedReturn: dates.ret,
    types: types.map((type) => ({ id: type.id, name: type.name, price: type.price, available: type.available })),
  }
}
