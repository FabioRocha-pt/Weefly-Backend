/**
 * WeeFly · P-05 (CTY-04) · "A empresa recebe aviso da decisão."
 *
 * O master aprovou ou recusou o canal Ministérios pedido por uma empresa: vai
 * um email a quem o pediu. Em português, como o aviso do ministério pedido
 * (`ministry-request-decision`).
 *
 * SÓ SERVIDOR.
 */

import { Resend } from "resend"

import { senderAddress } from "@/lib/notifications"
import { escapeHtml, masthead, BORDER, INK, MUTED } from "@/lib/emails/shared"

export async function sendChannelRequestDecision(input: {
  to: string
  partnerName: string
  approved: boolean
  reason?: string | null
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!process.env.RESEND_API_KEY) return { ok: false, reason: "RESEND_API_KEY por configurar" }

  const subject = input.approved ? "Canal Ministérios aprovado" : "Canal Ministérios não aprovado"
  const lines = input.approved
    ? [
        `O canal Ministérios foi ligado${input.partnerName ? ` na ${input.partnerName}` : ""}.`,
        "O menu Ministérios já aparece no terminal de vendas. Peça agora os ministérios com que trabalha: cada um é aprovado pela WeeFly.",
      ]
    : [
        `O pedido do canal Ministérios${input.partnerName ? ` da ${input.partnerName}` : ""} não foi aprovado.`,
        input.reason ? `Motivo: ${input.reason}` : "",
      ].filter(Boolean)

  const html = `<!DOCTYPE html><html lang="pt-PT"><head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#F5F7F9;font-family:'Plus Jakarta Sans','Segoe UI',system-ui,sans-serif;color:${INK};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;"><tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid ${BORDER};">
      ${masthead(null)}
      <tr><td style="padding:32px;">
        <h1 style="margin:0 0 12px;font-size:20px;font-weight:800;">${escapeHtml(subject)}</h1>
        ${lines.map((l) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:${MUTED};">${escapeHtml(l)}</p>`).join("")}
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`

  const resend = new Resend(process.env.RESEND_API_KEY)
  const { error } = await resend.emails.send({
    from: senderAddress(),
    to: [input.to],
    subject,
    html,
    text: lines.join("\n"),
  })
  if (error) return { ok: false, reason: error.message ?? "falhou" }
  return { ok: true }
}
