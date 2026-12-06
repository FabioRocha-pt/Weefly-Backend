"use client"

/**
 * BO-08 · o cabeçalho do caso, que deixa de desaparecer.
 *
 * Entrar no compositor de propostas fazia o cabeçalho e as abas sumirem: o
 * ecrã passava a ser uma migalha de pão e três colunas de formulário, e quem lá
 * estava perdia de vista a referência, o estado, o mercado, o vendedor e a hora
 * de submissão — precisamente o que é preciso ter à frente enquanto se escreve
 * um preço.
 *
 * A causa era estrutural e não visual: o cabeçalho vivia dentro de
 * `case-view.tsx`, um componente de cliente com as abas em `useState`, e o
 * compositor é outra rota. Sair da ficha era sair do componente que desenhava o
 * cabeçalho.
 *
 * Este ficheiro é o cabeçalho sozinho, e sabe funcionar dos dois lados:
 *
 *   · na ficha do caso recebe `onSelect` e as abas são botões — trocar de aba
 *     continua a ser instantâneo, sem ida ao servidor;
 *   · no compositor não recebe `onSelect` e as abas são links para a ficha. O
 *     indicador vai para "Propostas", que é onde a pessoa está — em vez de o
 *     cabeçalho não existir.
 *
 * Traz também o que o backlog pendurou no cabeçalho por ser preciso em todo o
 * lado: o vendedor (BO-14), o botão de avisar o cliente (NT-07) e a bandeira de
 * uma entrega que falhou (NT-06).
 */

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import type { BoCaseDetail } from "@/lib/pc/bo-queue"
import { BO_STATE_CLASS } from "@/lib/pc/bo-queue"
import { elapsedSince } from "@/lib/case-status"
import {
  boArchiveCase,
  boClearNotifyFlag,
  boCloseCase,
  boNotifyClient,
  boReleaseCase,
  boReopenCase,
  boSetCaseUrgency,
} from "@/actions/bo-price-checker"
import { ARCHIVE_REASONS } from "@/lib/pc/archive"
import { BoWhatsappLink } from "@/components/bo/whatsapp-link"
import { countryName, flagOf } from "@/lib/countries"
import { useI18n } from "@/i18n/provider"
import { DirectTag, EventTag, VipTag, vipClientHref } from "@/components/channels/vip-tag"
import { LOCALE_TAGS } from "@/i18n/config"

export type BoTabId =
  | "t-pedido"
  | "t-propostas"
  | "t-pax"
  | "t-pag"
  | "t-emi"
  | "t-com"
  | "t-log"

export const BO_TABS: { id: BoTabId; label: string }[] = [
  { id: "t-pedido", label: "Pedido" },
  { id: "t-propostas", label: "Propostas" },
  { id: "t-pax", label: "Passageiros" },
  { id: "t-pag", label: "Pagamento" },
  { id: "t-emi", label: "Emissão" },
  { id: "t-com", label: "Comunicações" },
  { id: "t-log", label: "Registo" },
]

export interface BoSellerOption {
  email: string
  label: string
}

const formatDt = (tag: string, timeZone: string, iso: string | null | undefined, withTime = true): string => {
  if (!iso) return "—"
  return new Date(iso).toLocaleString(tag, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone,
  })
}

/** O mercado do caso, escrito como uma pessoa o lê. */
export const marketName = (iso: string, localeTag = "pt") =>
  iso ? `${flagOf(iso)} ${countryName(iso, localeTag)}` : "—"

export function BoCaseHeader({
  detail,
  /* T-06 · a lista continua a chegar, e continua por usar enquanto o `RBAC`
     não existir. Mantida na assinatura para o dia em que o seletor volte, sem
     obrigar as duas páginas que a passam a mudar outra vez. */
  sellers: _sellers,
  active,
  counts,
  onSelect,
}: {
  detail: BoCaseDetail
  /** BO-14 · lida de `bo_allowlist`, nunca escrita no código. */
  sellers?: BoSellerOption[]
  active: BoTabId
  counts: Partial<Record<BoTabId, number>>
  /**
   * Presente só na ficha do caso, onde trocar de aba é estado local.
   *
   * Sem ela as abas viram links — é assim que o compositor, que é outra rota,
   * mostra o mesmo cabeçalho sem ter de saber o que é uma aba.
   */
  onSelect?: (tab: BoTabId) => void
}) {
  const { t, locale, timeZone } = useI18n()
  /* E8 · no fuso da conta de quem vê (`lib/bo-timezone`). */
  const dt = (iso: string | null | undefined, withTime = true) =>
    formatDt(LOCALE_TAGS[locale], timeZone, iso, withTime)
  const router = useRouter()
  const row = detail.row
  const [pending, startTransition] = useTransition()
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [message, setMessage] = useState("")
  const [byEmail, setByEmail] = useState(true)
  const [byWhatsapp, setByWhatsapp] = useState(true)
  /* PRO-10 · o formulário de arquivo. */
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [archiveReason, setArchiveReason] = useState<string>("fechado_fora_plataforma")
  const [archiveNote, setArchiveNote] = useState("")
  /* B2G-13 · libertar, com motivo. */
  const [releaseOpen, setReleaseOpen] = useState(false)
  const [releaseReason, setReleaseReason] = useState("")

  /* NT-07 · "disponível em qualquer caso a partir da fase de proposta". Antes
     disso não há nada sobre que avisar: o cliente ainda está à espera da
     primeira resposta, e essa tem um email próprio. */
  const canNotify = row.state !== "novo" && row.state !== "cancelado"

  function sendNotice() {
    setError(null)
    setNotice(null)
    startTransition(async () => {
      const result = await boNotifyClient({
        caseId: row.caseId,
        message,
        email: byEmail,
        whatsapp: byWhatsapp,
      })
      if (result.ok) {
        setNotice(result.notice ?? null)
        setMessage("")
        setNoticeOpen(false)
        router.refresh()
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <section className="casebar">
      <div className="case-top">
        <div>
          <p className="crumb">
            <Link href="/admin/price-checker">{t("bo.caseView.header.crumbPriceChecker")}</Link> ·{" "}
            <Link href="/admin/price-checker?tab=tudo">{t("bo.caseView.header.crumbCases")}</Link>
          </p>
          <h2 className="case">
            {row.clientName} <span className="token mono">{row.reference}</span>{" "}
            <span className={`state ${BO_STATE_CLASS[row.state]}`}>
              <span className={`dot ${row.waiting === "bad" ? "bad" : row.waiting}`} />
              {t(`bo.queue.state.${row.state}`)}
            </span>
            {/* FILA-01 · a etiqueta VIP na ficha do caso, com o nome do cliente
                VIP, que abre a ficha dele. */}
            {row.channel === "vip" && (
              <>
                {" "}
                <VipTag
                  name={row.vipName}
                  href={vipClientHref({ vipClientId: row.vipClientId })}
                  title={t("bo.vipTag.open")}
                />
              </>
            )}
            {/* EVT-06 · a etiqueta EVENTO na ficha do caso. */}
            {row.eventId && (
              <>
                {" "}
                <EventTag name={row.eventName} href={`/agente/eventos/${row.eventId}`} />
              </>
            )}
            {row.directIssueId && (
              <>
                {" "}
                <DirectTag />
              </>
            )}
          </h2>
          <div className="case-meta">
            <div className="cm">
              <span className="cm-k">{t("bo.caseView.header.intake")}</span>
              {/* E6 · um pedido feito pelo link de um VIP entrou pelo canal VIP,
                  e é isso que aqui se lê. */}
              {row.channel === "vip"
                ? t("bo.vipTag.channel")
                : detail.trip.intake === "price_checker"
                  ? t("bo.caseView.header.intakeLink")
                  : detail.trip.intake === "direta"
                    ? /* EMD-04 · origem do pedido: "Emissão direta". */ t("bo.finance.origins.direta")
                    : detail.trip.intake}{" "}
              ·{" "}
              <span className="mono">
                {row.agentSlug ? `agent=${row.agentSlug}` : t("bo.caseView.header.noAgent")}
              </span>
            </div>
            <div className="cm">
              <span className="cm-k">{t("bo.caseView.header.marketCurrency")}</span>
              {marketName(row.market, LOCALE_TAGS[locale])} · <span className="mono">{row.currency}</span> ·{" "}
              <span className="mono">lang={row.locale}</span>
            </div>
            {/*
              T-06 · o vendedor é mostrado, não escolhido.

              "Ao criar uma proposta, o vendedor mostrado tem de ser o utilizador
              activo. Hoje mostra outra coisa." Mostrava — era um seletor com
              toda a lista de acessos (BO-14), e a pessoa que estava a compor
              podia pôr o caso em nome de outra sem que isso deixasse rasto onde
              alguém o fosse ver.

              A lista completa volta com o `RBAC`, que é o que decide quem pode
              atribuir casos a quem. Até lá o vendedor é quem reclamou o caso —
              gravado a partir da sessão em `boClaimCase` — e o que este campo
              faz é dizê-lo.

              A pergunta "de quem é este caso?" continua a ser respondida em
              todos os ecrãs, que é a razão de isto estar no cabeçalho.
            */}
            <div className="cm">
              <span className="cm-k">{t("bo.caseView.header.seller")}</span>
              {detail.seller.label ?? detail.seller.email ?? (
                <span style={{ color: "var(--warn)" }}>{t("bo.caseView.header.noSeller")}</span>
              )}
            </div>
            {/* B2G-13 · de quem é o caso: "reclamado por …" para todos. */}
            <div className="cm">
              <span className="cm-k">{t("bo.claim.column")}</span>
              {row.claimedByLabel ? (
                t("bo.claim.claimedBy", { name: row.claimedByLabel })
              ) : (
                <span style={{ color: "var(--warn)" }}>{t("bo.claim.unclaimed")}</span>
              )}
            </div>
            {/* B2G-11 · D-6 · a urgência do pedido do ministério, alterável
                pelo agente (fica registada). */}
            {row.channel === "ministerio" && (
              <div className="cm">
                <span className="cm-k">{t("bo.urgency.label")}</span>
                <select
                  aria-label={t("bo.urgency.label")}
                  value={row.urgency}
                  disabled={pending}
                  onChange={(event) => {
                    const urgency = Number(event.target.value)
                    setError(null)
                    setNotice(null)
                    startTransition(async () => {
                      const result = await boSetCaseUrgency({ caseId: row.caseId, urgency })
                      if (result.ok) {
                        setNotice(result.notice ?? null)
                        router.refresh()
                      } else {
                        setError(result.error)
                      }
                    })
                  }}
                  style={{ marginLeft: 4 }}
                >
                  {[0, 1, 2].map((level) => (
                    <option key={level} value={level}>
                      {t(`bo.urgency.${level}`)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="cm">
              <span className="cm-k">{t("bo.caseView.header.submitted")}</span>
              {dt(row.submittedAt)} ·{" "}
              <span style={{ color: "var(--warn)" }}>
                {t("bo.caseView.header.ago", { tempo: elapsedSince(row.submittedAt) })}
              </span>
            </div>
          </div>
        </div>
        <div className="case-actions">
          <Link className="btn btn-sm" href={`/pc/${row.token}`} target="_blank">
            {t("bo.caseView.header.viewAsClient")}
          </Link>
          <BoWhatsappLink
            phone={row.clientPhone}
            name={row.clientName}
            reference={row.reference}
          />
          {canNotify && (
            <button
              className="btn btn-sm btn-primary"
              type="button"
              onClick={() => setNoticeOpen((open) => !open)}
            >
              {t("bo.caseView.header.notifyClient")}
            </button>
          )}

          {/*
            C-04 · concluir o caso e passar ao seguinte.

            Aparece depois de emitido, que é a única altura em que fechar
            significa "acabou" — antes disso fechar seria cancelar, e é outra
            coisa. Reabrir é de administrador, e a reversão fica no registo.
          */}
          {row.state === "emitido" && (
            <button
              className="btn btn-sm"
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await boCloseCase(row.caseId)
                  if (result.ok) {
                    setNotice(result.notice ?? null)
                    router.refresh()
                  } else {
                    setError(result.error)
                  }
                })
              }
            >
              {pending ? t("bo.caseView.header.closing") : t("bo.caseView.header.closeCase")}
            </button>
          )}

          {/* B2G-13 · um administrador liberta o caso, com motivo. */}
          {detail.viewer.canRelease && row.ownerId && (
            <button
              className="btn btn-sm"
              type="button"
              disabled={pending}
              onClick={() => setReleaseOpen((open) => !open)}
            >
              {t("bo.claim.release")}
            </button>
          )}

          {/* PRO-10 · arquivar em qualquer estado, com motivo. */}
          {row.state !== "fechado" && (
            <button
              className="btn btn-sm"
              type="button"
              disabled={pending}
              onClick={() => setArchiveOpen((open) => !open)}
            >
              {t("bo.caseView.header.archiveOpen")}
            </button>
          )}

          {row.state === "fechado" && (
            <button
              className="btn btn-sm"
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await boReopenCase(row.caseId)
                  if (result.ok) {
                    setNotice(result.notice ?? null)
                    router.refresh()
                  } else {
                    setError(result.error)
                  }
                })
              }
            >
              {pending ? t("bo.caseView.header.reopening") : t("bo.caseView.header.reopenCase")}
            </button>
          )}
        </div>
      </div>

      {/*
        NT-06 · a falha de entrega, à vista de quem abre o caso.

        Uma linha no log não serve: quem abre um caso não vai ao log procurar se
        o último email chegou. Aparece aqui, e só se apaga quando alguém disser
        que tratou do assunto.
      */}
      {detail.notifyAlert.at && (
        <div
          className="note bad"
          style={{ margin: "12px 0 0", display: "flex", gap: 10, alignItems: "center" }}
        >
          <span style={{ flex: 1 }}>
            <b>{t("bo.caseView.header.notifyFailedTitle")}</b>{" "}
            {t("bo.caseView.header.notifyFailedAt", { data: dt(detail.notifyAlert.at) })}
            {detail.notifyAlert.reason ? ` — ${detail.notifyAlert.reason}` : ""}
            {t("bo.caseView.header.notifyFailedTail")}
          </span>
          <button
            className="btn btn-sm"
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await boClearNotifyFlag(row.caseId)
                router.refresh()
              })
            }
          >
            {t("bo.caseView.header.handled")}
          </button>
        </div>
      )}

      {/* NT-07 · o texto é escrito por uma pessoa. O sistema não inventa avisos
          de mudanças de horário — ver a decisão Q5 do backlog. */}
      {archiveOpen && row.state !== "fechado" && (
        <div className="panel" style={{ margin: "12px 0 0" }}>
          <div className="panel-b">
            <div className="f s6">
              <label>{t("bo.caseView.header.archiveReason")}</label>
              <select value={archiveReason} onChange={(e) => setArchiveReason(e.target.value)}>
                {ARCHIVE_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {t(`bo.queue.closedReason.${reason}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="f s12" style={{ marginTop: 10 }}>
              <label>
                {archiveReason === "outro" ? t("bo.caseView.header.noteRequired") : t("bo.caseView.header.noteOptional")}
              </label>
              <textarea
                rows={2}
                value={archiveNote}
                onChange={(e) => setArchiveNote(e.target.value)}
                placeholder={t("bo.caseView.header.notePlaceholder")}
              />
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button
                className="btn btn-sm btn-primary"
                type="button"
                disabled={pending}
                onClick={() => {
                  if (
                    !window.confirm(
                      t("bo.caseView.header.archiveConfirm", { ref: row.reference ?? t("bo.caseView.header.thisCase") })
                    )
                  ) {
                    return
                  }
                  startTransition(async () => {
                    setError(null)
                    const result = await boArchiveCase({
                      caseId: row.caseId,
                      reason: archiveReason,
                      note: archiveNote,
                    })
                    if (result.ok) {
                      setNotice(result.notice ?? null)
                      setArchiveOpen(false)
                      router.refresh()
                    } else {
                      setError(result.error)
                    }
                  })
                }}
              >
                {pending ? t("bo.caseView.header.archiving") : t("bo.caseView.header.archiveCase")}
              </button>
              <button className="btn btn-sm" type="button" onClick={() => setArchiveOpen(false)}>
                {t("bo.caseView.common.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {releaseOpen && row.ownerId && (
        <div className="panel" style={{ margin: "12px 0 0" }}>
          <div className="panel-b">
            <div className="f s12">
              <label>{t("bo.claim.releaseReason")}</label>
              <input
                value={releaseReason}
                maxLength={500}
                onChange={(e) => setReleaseReason(e.target.value)}
                placeholder={t("bo.claim.releasePlaceholder")}
              />
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button
                className="btn btn-sm btn-primary"
                type="button"
                disabled={pending || releaseReason.trim().length < 3}
                onClick={() =>
                  startTransition(async () => {
                    setError(null)
                    const result = await boReleaseCase({ caseId: row.caseId, reason: releaseReason })
                    if (result.ok) {
                      setNotice(result.notice ?? null)
                      setReleaseOpen(false)
                      setReleaseReason("")
                      router.refresh()
                    } else {
                      setError(result.error)
                    }
                  })
                }
              >
                {pending ? t("bo.claim.releasing") : t("bo.claim.releaseConfirm")}
              </button>
              <button className="btn btn-sm" type="button" onClick={() => setReleaseOpen(false)}>
                {t("bo.caseView.common.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {noticeOpen && (
        <div className="panel" style={{ margin: "12px 0 0" }}>
          <div className="panel-b">
            <div className="f s12">
              <label>{t("bo.caseView.header.messageLabel")}</label>
              <textarea
                style={{ minHeight: 72 }}
                placeholder={t("bo.caseView.header.messagePlaceholder")}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
              <span className="hint">
                {t("bo.caseView.header.messageHint")}
              </span>
            </div>
            <div style={{ display: "flex", gap: 16, marginTop: 10, flexWrap: "wrap" }}>
              <label className="chk" style={{ display: "flex", gap: 7 }}>
                <input
                  type="checkbox"
                  checked={byEmail}
                  onChange={(event) => setByEmail(event.target.checked)}
                />
                {t("bo.caseView.common.email")}
              </label>
              <label className="chk" style={{ display: "flex", gap: 7 }}>
                <input
                  type="checkbox"
                  checked={byWhatsapp}
                  onChange={(event) => setByWhatsapp(event.target.checked)}
                />
                {t("bo.caseView.common.whatsapp")}
              </label>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
              <button
                className="btn btn-sm btn-primary"
                type="button"
                disabled={pending || message.trim().length < 10 || (!byEmail && !byWhatsapp)}
                onClick={sendNotice}
              >
                {pending ? t("bo.caseView.header.sending") : t("bo.caseView.header.sendAndLog")}
              </button>
              <button
                className="btn btn-sm"
                type="button"
                onClick={() => setNoticeOpen(false)}
              >
                {t("bo.caseView.common.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="note ok" style={{ margin: "12px 0 0" }}>
          {notice}
        </div>
      )}
      {error && (
        <div className="note bad" style={{ margin: "12px 0 0" }}>
          {error}
        </div>
      )}

      <div className="tabs" role="tablist">
        {BO_TABS.map((entry) => {
          const count = counts[entry.id]
          const body = (
            <>
              {t(`bo.caseView.tabs.${entry.id.slice(2)}`)}
              {count ? <span className="n">{count}</span> : null}
            </>
          )

          /*
           * BO-08 · "o indicador da aba activa move-se para a aba certa em vez
           * de o cabeçalho ser removido". No compositor a aba certa é
           * "Propostas", e é para lá que ele aponta.
           */
          return onSelect ? (
            <button
              key={entry.id}
              className="tab"
              role="tab"
              type="button"
              aria-selected={active === entry.id}
              onClick={() => onSelect(entry.id)}
            >
              {body}
            </button>
          ) : (
            <Link
              key={entry.id}
              className="tab"
              role="tab"
              aria-selected={active === entry.id}
              href={`/admin/price-checker/${row.caseId}?aba=${entry.id}`}
            >
              {body}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
