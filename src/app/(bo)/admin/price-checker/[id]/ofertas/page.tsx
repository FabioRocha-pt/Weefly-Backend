import { notFound } from "next/navigation"

import { getBoAccess, listBoSellers } from "@/lib/bo-access"
import { getCase, type BookingCaseRow } from "@/lib/booking-cases"
import { loadBoCase } from "@/lib/pc/bo-queue"
import { VipTag, vipClientHref } from "@/components/channels/vip-tag"
import { caseInScope, isCrossPartner, scopeForCase } from "@/lib/bo-scope"
import { createAdminClient } from "@/utils/supabase/admin"
import {
  ensureProposalForRender,
  paxOf,
  type ProposalFailure,
} from "@/lib/proposals"
import { BoProposalComposer, type ProposalReview } from "@/components/bo/proposal-composer"
import { BoCaseHeader } from "@/components/bo/case-header"
import { EventCasePanel } from "@/components/events/case-panel"
import { getCaseEvent } from "@/lib/events"
import { BoClaimGate } from "@/components/bo/claim-gate"
import { elapsedSince } from "@/lib/case-status"
import { getBoI18n } from "@/i18n/bo-server"
import type { Translator } from "@/i18n/translate"
import { I18nProvider } from "@/i18n/provider"

/**
 * O compositor de propostas, dentro do back-office do Price Checker.
 *
 * Estava em /admin/casos/{id}/ofertas, no back-office antigo, e a ficha do caso
 * daqui limitava-se a apontar para lá — dois back-offices para o mesmo caso, e
 * o único sítio onde se compunha uma proposta era o que ia desaparecer.
 *
 * BO-08 · o cabeçalho do caso passa a estar aqui.
 *
 * Entrar neste ecrã fazia o cabeçalho e as abas desaparecerem: ficava uma
 * migalha de pão e três colunas de formulário, e quem estava a escrever um
 * preço perdia de vista a referência, o estado, o mercado, o vendedor e há
 * quanto tempo o cliente espera. A barra viva (`BoLiveUpdates`) sempre esteve
 * no layout e continua; o que faltava era o cabeçalho — e ele faltava porque
 * vivia dentro do componente da ficha, que é outra rota.
 *
 * `BoCaseHeader` é agora o mesmo componente nos dois sítios. Aqui vai sem
 * `onSelect`, o que faz as abas serem links para a ficha, com o indicador em
 * "Propostas" — que é onde a pessoa está.
 */

export const dynamic = "force-dynamic"

function formatDate(value: string | null): string {
  if (!value) return "—"
  const [y, m, d] = value.slice(0, 10).split("-")
  return y && m && d ? `${d}/${m}/${y}` : value
}

export default async function BoCaseOffersPage({
  params,
}: {
  params: { id: string }
}) {
  /* O layout já redireciona quem não tem sessão e já mostra o ecrã de "sem
     acesso". Aqui a verificação repete-se porque uma página protegida não
     protege o que ela renderiza — e este ecrã lê preços de custo. */
  const access = await getBoAccess()
  if (!access.ok) return null

  /* TEN-03 · um caso de outro parceiro, aberto pelo endereço, não existe. */
  if (!(await caseInScope(params.id))) notFound()

  /*
   * I18N-01 · a língua do ecrã é a do agente (Definições), PT ou EN. Era fixa
   * em português (C-22) enquanto o back-office não tinha seletor. O idioma do
   * **cliente** não é tocado: os emails e o /pc seguem o `lang` do lead (ver
   * `localeForClient`).
   */
  const { locale, t, dictionary, fallback } = await getBoI18n()

  const [bookingCase, detail, sellers] = await Promise.all([
    getCase(params.id),
    loadBoCase(await scopeForCase(params.id), params.id),
    listBoSellers(),
  ])
  if (!bookingCase) notFound()

  /*
   * T-01 · o caso sem dono nem chega a ter proposta.
   *
   * `ensureProposalForRender` **cria** a linha da proposta quando ela não
   * existe. Corria antes da verificação do dono, pelo que abrir este endereço
   * num caso da fila já deixava um rascunho gravado em nome de ninguém — que é
   * cotar sem reclamar, mesmo que o formulário nunca aparecesse no ecrã.
   *
   * A ordem passa a ser a inversa: primeiro o dono, e só depois é que existe
   * alguma coisa para editar.
   */
  const unclaimed = Boolean(detail) && !detail!.row.ownerId

  /* A moeda da proposta nasce da moeda em que o cliente pediu a cotação. Sem
     isto a proposta nascia sempre em CVE, e o ecrã do cliente mostrava os
     números em EUR — o mesmo valor lido em duas moedas diferentes. */
  const result = unclaimed
    ? null
    : await ensureProposalForRender(
        bookingCase.id,
        bookingCase.trip_request?.currency || "CVE"
      )

  /* B2G-15 · D-2 · a revisão da empresa num pedido de ministério. */
  const review = result?.ok
    ? await reviewFor(bookingCase.id, result.view.proposal.status, access.identity)
    : null

  /* EVT-08 · num pedido de evento, as entradas ficam por cima do compositor:
     o agente cota só o voo, e vê o que o sistema vai somar. */
  const caseEvent = await getCaseEvent(bookingCase.id)

  return (
    <I18nProvider locale={locale} dictionary={dictionary} fallback={fallback}>
      {/*
        O cabeçalho fica fora de `.page` de propósito: a `.casebar` tem o seu
        próprio fundo e a sua própria linha inferior, e desenhá-la dentro do
        contentor com margens da página cortava-a a meio.

        O contacto por WhatsApp (FB-05) vem dentro do cabeçalho, ao lado de "Ver
        como cliente" — é o mesmo botão que a ficha tem, e agora está nos dois
        ecrãs por só existir um sítio onde ele é escrito.
      */}
      {detail && (
        <BoCaseHeader
          detail={detail}
          sellers={sellers}
          active="t-propostas"
          counts={{ "t-propostas": result?.ok ? result.view.offers.length : 0 }}
        />
      )}

      <div className="page">
        {caseEvent && (
          <div style={{ marginBottom: 14 }}>
            <EventCasePanel event={caseEvent} t={t} cancelled={bookingCase.stage === "cancelado"} />
          </div>
        )}
        {/* `composer-scope`: ver o fim de styles/bo-pc.css — devolve aos campos
            do compositor os tamanhos que o CSS global deste layout lhes tirava. */}
        <div className="composer-scope">
          {/*
            C-01 · o compositor não existe enquanto o caso não tiver dono.

            A verificação é aqui, no servidor, e não numa condição dentro do
            compositor: o que não se pode compor não deve chegar ao browser.
          */}
          {/* B2G-13 · o caso é de outra pessoa: "reclamado por …" por cima. */}
          {!unclaimed && detail?.row.claimedByLabel &&
            detail.row.claimedByEmail?.toLowerCase() !== access.identity.email.toLowerCase() && (
              <BoClaimGate
                caseId={bookingCase.id}
                clientName={detail.row.clientName}
                waiting={elapsedSince(detail.row.submittedAt)}
                takenBy={detail.row.claimedByLabel}
              />
            )}
          {unclaimed && detail ? (
            <BoClaimGate
              caseId={bookingCase.id}
              clientName={detail.row.clientName}
              waiting={elapsedSince(detail.row.submittedAt)}
            />
          ) : !result || !result.ok ? (
            <div className="rounded-xl border border-adm-line bg-adm-panel p-8 text-center">
              <p className="text-[13px] text-adm-muted">
                {t(FAILURE_MESSAGE[result?.reason ?? "unknown"])}
              </p>
            </div>
          ) : (
            <BoProposalComposer
              caseId={bookingCase.id}
              token={bookingCase.token}
              proposal={result.view.proposal}
              offers={result.view.offers}
              pax={paxOf(bookingCase.trip_request)}
              /* BO-07 · o compositor mede o itinerário contra o que o cliente
                 pediu, e não deixa publicar uma oferta noutras datas: mudá-las
                 é a ação "Propor novas datas", na ficha do caso. */
              requested={{
                departDate: bookingCase.trip_request?.depart_date ?? null,
                returnDate: bookingCase.trip_request?.return_date ?? null,
              }}
              /* VIP-10 · o que o cliente pediu em malas de porão, ao lado do
                 contador da oferta. Pedidos anteriores à migração 0012 não têm
                 o campo e ficam a zero, que é o que já se via. */
              requestedBaggage={bookingCase.trip_request?.baggage_hold ?? 0}
              /* FB-01 · a rota do pedido, para marcar os campos que ainda a
                 têm. Ver o comentário na propriedade. */
              requestedRoute={{
                origin: bookingCase.trip_request?.origin ?? null,
                destination: bookingCase.trip_request?.destination ?? null,
              }}
              brief={
                <ClientBrief
                  bookingCase={bookingCase}
                  t={t}
                  /* E6 · FILA-01 · o pedido que veio pelo link de um VIP. */
                  vip={
                    detail?.row.channel === "vip"
                      ? { id: detail.row.vipClientId, name: detail.row.vipName }
                      : null
                  }
                />
              }
              review={review}
            />
          )}
        </div>
      </div>
    </I18nProvider>
  )
}

/**
 * B2G-15 · D-2 · em que ponto da revisão está a proposta, para quem a vê.
 *
 *   · o master (`cross_partner`) num pedido de ministério de outra empresa,
 *     com a proposta em rascunho → `send` ("Enviar à empresa para revisão");
 *   · com a proposta em revisão: a empresa do caso → `reviewing`; o master → `waiting`.
 *
 * Genérico: "empresa do caso ≠ empresa da sessão e a sessão é o master".
 */
async function reviewFor(
  caseId: string,
  status: string,
  identity: Parameters<typeof isCrossPartner>[0]
): Promise<ProposalReview | null> {
  const admin = createAdminClient()
  if (!admin || !identity) return null
  const { data } = await admin
    .from("booking_cases")
    .select("partner_id, channel, partner:partners(commercial_name)")
    .eq("id", caseId)
    .maybeSingle()
  const row = data as Record<string, any> | null
  if (!row || row.channel !== "ministerio") return null
  const partner = Array.isArray(row.partner) ? row.partner[0] : row.partner
  const partnerName = String(partner?.commercial_name ?? "")
  const foreignMaster = isCrossPartner(identity) && row.partner_id !== identity.tenant?.partnerId

  let requestedBy: string | null = null
  let requestedAt: string | null = null
  if (status === "revisao_parceiro") {
    const { data: p } = await admin
      .from("case_proposals")
      .select("review_requested_by_email, review_requested_at")
      .eq("case_id", caseId)
      .maybeSingle()
    const r = p as { review_requested_by_email: string | null; review_requested_at: string | null } | null
    requestedBy = r?.review_requested_by_email ?? null
    requestedAt = r?.review_requested_at ?? null
    if (requestedBy) {
      const { data: who } = await admin.from("bo_allowlist").select("label").eq("email", requestedBy).maybeSingle()
      requestedBy = (who as { label: string | null } | null)?.label || requestedBy
    }
    if (foreignMaster) return { mode: "waiting", requestedBy, requestedAt, partnerName }
    if (row.partner_id === identity.tenant?.partnerId) return { mode: "reviewing", requestedBy, requestedAt, partnerName }
    return null
  }
  if (status === "rascunho" && foreignMaster) return { mode: "send", requestedBy, requestedAt, partnerName }
  return null
}

/**
 * A mensagem certa para cada causa.
 *
 * Antes havia só uma, a culpar a migração 0005, e por isso mandava o vendedor
 * chamar quem migra a base de dados quando o problema era a sessão dele a
 * expirar a meio do carregamento — em que recarregar a página resolve.
 */
const FAILURE_MESSAGE: Record<ProposalFailure, string> = {
  no_session: "admin.composerSessionExpired",
  denied: "admin.composerNoAccess",
  schema_missing: "admin.composerSchemaMissing",
  unknown: "admin.composerProposalFailed",
}

/**
 * O que o cliente pediu, à esquerda e sempre visível.
 *
 * Renderizado no servidor e passado como filho ao compositor: é conteúdo
 * estático, não tem razão nenhuma para ir em JavaScript para o browser.
 */
function ClientBrief({
  bookingCase,
  t,
  vip = null,
}: {
  bookingCase: BookingCaseRow
  t: Translator
  /** E6 · o cliente VIP do caso, quando entrou pelo link dele. */
  vip?: { id: string | null; name: string | null } | null
}) {
  /* I18N-01 · a mesma língua do resto do ecrã: a do agente. */
  const trip = bookingCase.trip_request
  const link1 = bookingCase.links.find((l) => l.stage === 1)

  return (
    <aside className="rounded-xl border border-adm-line bg-adm-panel xl:sticky xl:top-[18px]">
      <header className="border-b border-adm-line-soft p-3.5">
        <h2 className="text-xs font-extrabold uppercase tracking-[.11em] text-adm-muted">
          {t("admin.briefTitle")}
        </h2>
      </header>

      <div className="p-3.5">
        {!trip ? (
          <p className="text-[12.5px] leading-relaxed text-adm-muted">
            {t("admin.briefNoRequest")}
          </p>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between rounded-[10px] border border-adm-line bg-adm-panel-2 p-3">
              <div>
                <div className="font-mono text-[19px] font-semibold tracking-[.04em] text-adm-txt">
                  {trip.origin}
                </div>
              </div>
              <div className="text-adm-muted">→</div>
              <div className="text-right">
                <div className="font-mono text-[19px] font-semibold tracking-[.04em] text-adm-txt">
                  {trip.destination}
                </div>
              </div>
            </div>

            <Kv
              label={t("admin.briefType")}
              value={t("tripTypes." + trip.trip_type)}
            />
            <Kv label={t("admin.briefOut")} value={formatDate(trip.depart_date)} mono />
            {trip.return_date && (
              <Kv
                label={t("admin.briefBack")}
                value={formatDate(trip.return_date)}
                mono
              />
            )}
            <Kv label={t("admin.briefAdults")} value={String(trip.adults)} mono />
            {trip.children > 0 && (
              <Kv
                label={t("admin.briefChildren")}
                value={String(trip.children)}
                mono
              />
            )}
            {trip.infants > 0 && (
              <Kv label={t("admin.briefInfants")} value={String(trip.infants)} mono />
            )}
            <Kv
              label={t("admin.briefClass")}
              value={t("cabins." + trip.cabin_class)}
            />
            {/* VIP-10 · a bagagem pedida entra no resumo do pedido, que é onde
                quem cota olha antes de escrever a oferta. */}
            <Kv
              label={t("admin.briefBaggage")}
              value={
                trip.baggage_hold > 0 ? String(trip.baggage_hold) : t("admin.briefBaggageNone")
              }
              mono={trip.baggage_hold > 0}
            />
            <Kv
              label={t("admin.briefChannel")}
              value={
                /* E6 · "Formulário online" era o canal do lead (por onde a
                   pessoa falou connosco a primeira vez). Num pedido VIP o
                   canal é o VIP, com o nome do cliente e a ficha dele. */
                vip ? (
                  <VipTag
                    name={vip.name}
                    href={vipClientHref({ vipClientId: vip.id })}
                    title={t("bo.vipTag.open")}
                  />
                ) : trip.lead?.source_channel ? (
                  t("channels." + trip.lead.source_channel)
                ) : (
                  "—"
                )
              }
            />

            {/*
              T-09 · o pedido especial do cliente, aqui.

              "O pedido especial que o cliente escreveu não é visível onde o
              agente cria a proposta — que é exactamente onde ele faz falta."
              Estava nas duas colunas da ficha do caso (FE-05) e faltava no único
              ecrã onde alguém escreve preços: o compositor. Quem cotava tinha de
              abrir outro separador para se lembrar de que a senhora viaja em
              cadeira de rodas, ou não se lembrava de todo.

              Em bloco próprio, com a marca lateral laranja e sem cortar: é a
              frase do cliente, e resumi-la é perder a parte que muda a cotação.
            */}
            {/* T-09 · sempre visível: vazio diz que está vazio, para quem cota
                não ficar a perguntar-se se o bloco falhou a carregar. */}
            <div className="mt-3 rounded-[10px] border-l-[3px] border-adm-ember bg-adm-panel-2 p-3">
              <div className="mb-1.5 text-[10.5px] font-extrabold uppercase tracking-[.1em] text-adm-ember">
                {t("admin.briefSpecial")}
              </div>
              {trip.special_requests ? (
                <>
                  <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-adm-txt">
                    {trip.special_requests}
                  </p>
                  <p className="mt-2 text-[11px] text-adm-muted">
                    {t("admin.briefSpecialNote")}
                  </p>
                </>
              ) : (
                <p className="text-[12.5px] italic text-adm-muted">
                  {t("admin.briefSpecialEmpty")}
                </p>
              )}
            </div>

            {link1?.first_opened_at && (
              <div className="mt-3 flex items-center gap-2 text-xs text-adm-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-adm-ok" />
                {t("admin.briefLinkOpened")}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  )
}

function Kv({
  label,
  value,
  mono,
}: {
  label: string
  value: React.ReactNode
  mono?: boolean
}) {
  return (
    <div className="flex justify-between gap-2.5 border-b border-adm-line-soft py-2 text-[13px] last:border-b-0">
      <span className="text-adm-muted">{label}</span>
      <span
        className={`text-right font-semibold text-adm-txt ${mono ? "font-mono" : ""}`}
      >
        {value}
      </span>
    </div>
  )
}
