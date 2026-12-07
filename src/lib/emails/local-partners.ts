/**
 * WeeFly Pro · CAR1-00 · os emails dos parceiros locais.
 *
 * Dois avisos curtos, em português como os outros avisos de administração:
 * a decisão sobre um pedido, a quem o fez; e o lembrete ao Admin WeeFly
 * quando um pedido está pendente há 7 dias. O convite ao responsável da
 * empresa aprovada é o convite de sempre (`actions/access`).
 *
 * SÓ SERVIDOR.
 */

import { Resend } from "resend"

import { senderAddress } from "@/lib/notifications"
import { escapeHtml, masthead, BORDER, INK, MUTED } from "@/lib/emails/shared"

type Sent = { ok: true } | { ok: false; reason: string }

async function send(to: string, subject: string, lines: string[], link?: { href: string; label: string }): Promise<Sent> {
  if (!process.env.RESEND_API_KEY) return { ok: false, reason: "RESEND_API_KEY por configurar" }
  const button = link
    ? `<p style="margin:20px 0 0;"><a href="${escapeHtml(link.href)}" style="display:inline-block;background:${INK};color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 20px;border-radius:10px;">${escapeHtml(link.label)}</a></p>`
    : ""
  const html = `<!DOCTYPE html><html lang="pt-PT"><head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#F5F7F9;font-family:'Plus Jakarta Sans','Segoe UI',system-ui,sans-serif;color:${INK};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;"><tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid ${BORDER};">
      ${masthead(null)}
      <tr><td style="padding:32px;">
        <h1 style="margin:0 0 12px;font-size:20px;font-weight:800;">${escapeHtml(subject)}</h1>
        ${lines.map((l) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:${MUTED};">${escapeHtml(l)}</p>`).join("")}
        ${button}
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`
  const resend = new Resend(process.env.RESEND_API_KEY)
  const { error } = await resend.emails.send({
    from: senderAddress(),
    to: [to],
    subject,
    html,
    text: [...lines, link ? `${link.label}: ${link.href}` : ""].filter(Boolean).join("\n"),
  })
  if (error) return { ok: false, reason: error.message ?? "falhou" }
  return { ok: true }
}

/** A quem fez o pedido: aprovado, recusado, ou faltam dados. */
export function sendLocalPartnerDecision(input: {
  to: string
  companyName: string
  decision: "approved" | "rejected" | "more_data"
  note?: string | null
  url?: string | null
}): Promise<Sent> {
  const name = input.companyName
  const link = input.url ? { href: input.url, label: "Abrir o pedido" } : undefined
  if (input.decision === "approved") {
    return send(
      input.to,
      `Parceiro local aprovado: ${name}`,
      [`O pedido da ${name} foi aprovado pela WeeFly.`, "O responsável da empresa recebeu o convite para entrar no WeeFly Pro."],
      link
    )
  }
  if (input.decision === "rejected") {
    return send(
      input.to,
      `Pedido não aprovado: ${name}`,
      [`O pedido da ${name} não foi aprovado.`, input.note ? `Motivo: ${input.note}` : ""].filter(Boolean),
      link
    )
  }
  return send(
    input.to,
    `Faltam dados: ${name}`,
    [
      `Para continuar o pedido da ${name}, a WeeFly precisa de mais dados.`,
      input.note ? `O que falta: ${input.note}` : "",
      "Abra o pedido em Parceiros locais, complete-o e volte a enviar.",
    ].filter(Boolean),
    link
  )
}

/** Ao Admin WeeFly: pedidos pendentes há 7 dias ou mais. */
export function sendLocalPartnerReminder(input: {
  to: string
  requests: { name: string; country: string; days: number }[]
  url: string
}): Promise<Sent> {
  const n = input.requests.length
  return send(
    input.to,
    n === 1 ? "1 parceiro local à espera de decisão" : `${n} parceiros locais à espera de decisão`,
    [
      "Estes pedidos de parceiro local estão pendentes há 7 dias ou mais:",
      ...input.requests.map((r) => `${r.name} (${r.country}) · há ${r.days} dias`),
      "Um pedido nunca caduca: fica pendente até ser aprovado ou recusado.",
    ],
    { href: input.url, label: "Ver os pedidos" }
  )
}
