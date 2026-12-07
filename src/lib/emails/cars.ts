/**
 * WeeFly Pro Cars · os emails do registo e da equipa (A2, A5).
 *
 * Dois avisos curtos, em português como os outros avisos de administração:
 * a decisão sobre um registo, a quem o fez; e o convite para o backoffice da
 * empresa, que leva o endereço e nunca a password (essa é entregue por outro
 * canal por quem convidou).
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

/** A quem registou a empresa: aprovada, recusada, ou faltam documentos. */
export function sendCarRequestDecision(input: {
  to: string
  companyName: string
  decision: "approved" | "rejected" | "more_docs"
  note?: string | null
  url?: string | null
}): Promise<Sent> {
  const name = input.companyName
  if (input.decision === "approved") {
    return send(
      input.to,
      `Empresa aprovada: ${name}`,
      [
        `O registo da ${name} foi aprovado pela WeeFly.`,
        input.url ? `O endereço da empresa é ${input.url}. O administrador da empresa recebeu o convite para o backoffice.` : "",
      ].filter(Boolean)
    )
  }
  if (input.decision === "rejected") {
    return send(input.to, `Registo não aprovado: ${name}`, [
      `O registo da ${name} não foi aprovado.`,
      input.note ? `Motivo: ${input.note}` : "",
    ].filter(Boolean))
  }
  return send(input.to, `Faltam documentos: ${name}`, [
    `Para continuar o registo da ${name}, a WeeFly precisa de mais documentos.`,
    input.note ? `O que falta: ${input.note}` : "",
    "Abra o registo em Empresas de carros, junte os documentos e volte a enviar.",
  ].filter(Boolean))
}

/** O convite para o backoffice da empresa. Sem password. */
export function sendCarStaffInvite(input: {
  to: string
  name: string
  companyName: string
  url: string
  /** A conta foi criada agora: há uma password temporária a caminho por outro canal. */
  newAccount: boolean
}): Promise<Sent> {
  return send(
    input.to,
    `Acesso ao backoffice da ${input.companyName}`,
    [
      `Olá ${input.name},`,
      `Tem acesso ao backoffice da ${input.companyName} na WeeFly.`,
      input.newAccount
        ? "Vai receber de quem o convidou uma password temporária, válida 72 horas. No primeiro acesso é pedida uma password nova."
        : "Entre com o email e a password da sua conta WeeFly.",
    ],
    { href: `${input.url}/backoffice`, label: "Abrir o backoffice" }
  )
}
