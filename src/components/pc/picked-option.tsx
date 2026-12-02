"use client"

/**
 * A opção escolhida, confirmada em linha.
 *
 * É o P6 do mockup: um ecrã inteiro só para dizer "escolheste esta" era um beco
 * sem saída, por isso a confirmação vive no cabeçalho dos ecrãs seguintes. Com
 * ela vem o contador da janela de pagamento, que é a informação que muda o
 * comportamento de quem lê.
 */

import { useEffect, useState } from "react"
import Link from "next/link"

import type { PcState } from "@/lib/pc/state"
import { fareHeldUntil, priceNature } from "@/lib/proposal-math"
import { selectedOfferOf, offerStopsSummary } from "@/components/pc/offer-view"
import { carrierName } from "@/lib/pc/catalog"
import { useI18n, useT } from "@/i18n/provider"
import { LOCALE_TAGS } from "@/i18n/config"
import {
  cityOf,
  clockOf,
  countdown,
  fmtDate,
  fmtDateY,
  fmtRange,
  money,
  paxShort,
  pcSelfPath,
} from "@/lib/pc/format"

export function PickedOption({
  state,
  showWindow = true,
}: {
  state: PcState
  showWindow?: boolean
}) {
  const t = useT()
  const { locale } = useI18n()
  const offer = selectedOfferOf(state)
  const payment = state.payment

  /*
   * T-11 · o contador conta o prazo que o cliente leu no email.
   *
   * "O cliente vê o mesmo prazo e um contador derivado dele." São dois prazos
   * diferentes e ele só conhece um: `pay_due_at` é a promessa comercial que foi
   * escrita na mensagem — hora do envio mais uma hora — e `expires_at` é a
   * validade do link e do preço, que é nossa. Contar o segundo enquanto a
   * mensagem prometia o primeiro era mostrar-lhe um número que ele não podia
   * reconhecer.
   *
   * Sem instruções enviadas ainda não há promessa, e o que resta é a janela do
   * link — que continua a ser verdade sobre até quando o preço vale.
   */
  const deadline = payment?.pay_due_at ?? payment?.expires_at ?? null
  const clock = useClock(deadline)

  if (!offer) return null

  const dates =
    state.request.trip === "multi"
      ? state.request.legs.map((l) => fmtDate(l.date, t)).join(" · ")
      : fmtRange(
          state.request.departDate,
          state.request.trip === "round" ? state.request.returnDate : null,
          t
        )

  /* FB-04 · garantido só com retenção real da companhia. Ver `priceNature`. */
  const guaranteed =
    priceNature(offer, state.proposalPublishedAt) === "guaranteed"
  const heldUntil = fareHeldUntil(offer)
  const total = state.totals[offer.id] ?? payment?.amount ?? 0
  /* BO-13 · as mesmas duas linhas do cartão da opção: preço e serviço WeeFly.
     O que aqui aparecia era "X + Y in taxes", e as taxas deixaram de ser uma
     linha — estão dentro do preço da companhia. */
  const service = offer.service_fee
  /* EVT-08 · as entradas de um evento não são tarifa: têm a linha delas. */
  const tickets = offer.extras_total ?? 0
  const fare = Math.max(0, total - service - tickets)

  return (
    <>
      <div className="picked">
        <div>
          <span className="k">{t("pc.picked.chosenOption")}</span>
          <div className="rt">
            {cityOf(state.request.origin, state.request.cities)} →{" "}
            {cityOf(state.request.destination, state.request.cities)}
            {" · "}
            {offerStopsSummary(offer, state.request.cities, t).toLowerCase()}
          </div>
          <div className="mt">
            {offer.name || carrierName(offer.segments[0]?.carrier_code)} · {dates} ·{" "}
            {paxShort(state.request, t)}
          </div>
          {/* Trocar de opção é um direito, e por isso é um link e não uma
              conversa com a equipa — enquanto o pagamento não estiver fechado. */}
          {/* B2G-16 · no espaço do ministério o caso não tem token no browser: o
              "trocar de opção" é um link da própria página do caso. */}
          {payment?.status !== "COMPLETED" && state.token && (
            <Link className="chg" href={`${pcSelfPath(state)}?view=p5`}>
              {t("pc.picked.change")}
            </Link>
          )}
        </div>
        <div className="pr">
          {/* B2G-17 · num ministério não há pagamento na plataforma. */}
          <span className="k">{state.ministry ? t("ministry.case.total") : t("pc.picked.totalToPay")}</span>
          <div className="amt">{money(total, state.quoteCurrency)}</div>
          {/* Regra 4 · a linha era três nós de JSX com dois valores pelo meio.
              É agora uma chave com `{fare}` e `{service}` lá dentro, que é o
              que permite ao francês pôr "de service WeeFly" onde ele cai. */}
          <div className="mt">
            {t("pc.picked.priceLine", {
              fare: money(fare, state.quoteCurrency),
              service: money(service, state.quoteCurrency),
            })}
          </div>
          {tickets > 0 && (
            <div className="mt">
              {t("events.offer.breakdown", {
                flight: money(total - tickets, state.quoteCurrency),
                tickets: money(tickets, state.quoteCurrency),
              })}
            </div>
          )}
        </div>
      </div>

      {/*
        T-12 e T-13 · o contador, refeito.

        T-12 · "o contador é mais alto do que a área branca por baixo dele e
        sobrepõe-se". A causa era a caixa onde ele estava: `.banner .ic` é um
        quadrado de 32×32 pensado para um ícone, e lá dentro ia um `hh:mm:ss` em
        monospace. O texto não cabia e transbordava por cima do parágrafo. O
        bloco deixa de ser um `banner` com ícone e passa a ser o seu próprio
        componente, que cresce com o que tem dentro.

        T-13 · "nova ordem no bloco: contador, depois o título, depois a nota" —
        e o contador fica visível enquanto se percorre o ecrã. É o número que
        muda o comportamento de quem lê, e num telemóvel ele saía do ecrã ao
        primeiro deslize, precisamente quando a pessoa desce para pagar.
      */}
      {showWindow && deadline && clock && (
        <div className="paywin">
          <div className="paywin-clock">
            <span className="mono">{clock}</span>
            <span className="lb">{t("pc.picked.left")}</span>
          </div>
          {/*
            T-13 · o rótulo diz agora para que serve o número.

            Era "Complete Booking Process" por cima de um relógio a contar, e o
            cliente via um número sem saber a que horas ele chega a zero. A
            frase passa a dizer a hora — a mesma que o contador está a contar.
          */}
          <b>{t("pc.picked.keepPrice", { time: clockOf(deadline) })}</b>
          <p>
            {/* A janela de pagamento e a retenção da companhia são dois
                prazos diferentes, e o texto só fala da segunda quando ela
                existe de facto. Antes dizia "guaranteed until" com a data da
                janela de pagamento — que é nossa, não da companhia. */}
            {guaranteed && heldUntil
              ? t("pc.picked.airlineHold", {
                  date: fmtDateY(
                    new Date(heldUntil).toISOString().slice(0, 10),
                    t
                  ),
                  time: new Date(heldUntil).toISOString().slice(11, 16),
                })
              : t("pc.picked.indicative")}
          </p>
          {payment?.pay_due_at && (
            <p className="paywin-due">
              {t("pc.picked.deadline")}{" "}
              <b>
                {/* T-11 · o mesmo prazo que o email: na língua da página e em hora de
                   Cabo Verde, com o fuso escrito — e não no relógio de quem
                   abre o link noutro país. */
                new Date(payment.pay_due_at).toLocaleString(LOCALE_TAGS[locale], {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "Atlantic/Cape_Verde",
                  timeZoneName: "short",
                })}
              </b>{" "}
              {t("pc.picked.sameAsEmail")}
            </p>
          )}
        </div>
      )}
    </>
  )
}

function useClock(target: string | null): string | null {
  const [text, setText] = useState<string | null>(null)

  useEffect(() => {
    if (!target) return
    const tick = () => setText(countdown(target))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [target])

  return text
}
