/**
 * WeeFly · Eventos VIP · EVT-11 · a entrada em PDF, uma por pessoa.
 *
 * "Um QR por pessoa, com: nome do passageiro, evento, tipo de entrada, código
 * curto legível e a informação de levantamento." O QR contém **só** o código
 * aleatório (`EVT-7K2M-9QXA`), nunca dados pessoais: o nome e o tipo estão
 * escritos ao lado, para quem entrega a pulseira conferir.
 *
 * As mesmas fontes embebidas do bilhete do voo (`lib/tickets/fonts`), para
 * abrir igual em qualquer máquina e escrever os acentos.
 *
 * SÓ SERVIDOR.
 */

import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import fontkit from "@pdf-lib/fontkit"
import QRCode from "qrcode"

import type { Translator } from "@/i18n/translate"
import { MONO_TTF, SANSBOLD_TTF, SANS_TTF } from "@/lib/tickets/fonts"
import { eventDatesLabel, pickupLines, type CaseEvent, type CaseTicket } from "@/lib/events-shared"

const W = 420
const H = 595
const MARGIN = 28

const EMBER = rgb(0.937, 0.318, 0.161)
const INK = rgb(0.07, 0.1, 0.16)
const MUTED = rgb(0.4, 0.45, 0.53)
const LINE = rgb(0.87, 0.9, 0.93)
const WHITE = rgb(1, 1, 1)

interface Fonts {
  sans: PDFFont
  bold: PDFFont
  mono: PDFFont
}

/** Um glifo que a fonte não tem parte o PDF: fica um espaço no lugar dele. */
function safe(font: PDFFont, text: string): string {
  const known = new Set(font.getCharacterSet())
  return Array.from(text.replace(/\s+/g, " "))
    .map((ch) => (known.has(ch.codePointAt(0) ?? 0) ? ch : " "))
    .join("")
    .replace(/ {2,}/g, " ")
    .trim()
}

function wrap(font: PDFFont, text: string, size: number, width: number, maxLines: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split(/\r?\n/)) {
    const words = safe(font, paragraph).split(" ").filter(Boolean)
    let line = ""
    for (const word of words) {
      const next = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(next, size) <= width || !line) line = next
      else {
        lines.push(line)
        line = word
      }
    }
    if (line) lines.push(line)
  }
  if (lines.length <= maxLines) return lines
  const cut = lines.slice(0, maxLines)
  cut[maxLines - 1] = `${cut[maxLines - 1].replace(/.{0,3}$/, "")}...`
  return cut
}

function text(page: PDFPage, value: string, x: number, y: number, font: PDFFont, size: number, color = INK) {
  const clean = safe(font, value)
  if (clean) page.drawText(clean, { x, y, size, font, color })
}

async function drawTicket(
  doc: PDFDocument,
  fonts: Fonts,
  event: CaseEvent,
  ticket: CaseTicket,
  t: Translator,
  localeTag: string,
  reference: string | null
) {
  if (!ticket.code) return
  const page = doc.addPage([W, H])
  const inner = W - MARGIN * 2

  // Cabeçalho
  page.drawRectangle({ x: 0, y: H - 104, width: W, height: 104, color: EMBER })
  text(page, t("events.ticket.eyebrow"), MARGIN, H - 34, fonts.bold, 9, WHITE)
  const nameLines = wrap(fonts.bold, event.name, 19, inner, 2)
  nameLines.forEach((line, i) => text(page, line, MARGIN, H - 58 - i * 22, fonts.bold, 19, WHITE))
  const dates = eventDatesLabel(event.startsOn, event.endsOn, localeTag)
  const doors = event.doorsTime ? t("events.ticket.doors", { time: event.doorsTime }) : ""
  text(page, [dates, doors].filter(Boolean).join(" · "), MARGIN, H - 92, fonts.sans, 10, WHITE)

  // Quem, e que entrada
  let y = H - 132
  const label = (value: string, at: number) => text(page, value.toUpperCase(), MARGIN, at, fonts.bold, 7.5, MUTED)
  label(t("events.ticket.holder"), y)
  /* O nome e o tipo ficam à esquerda do QR: um nome comprido parte em duas
     linhas em vez de passar por baixo dele. */
  const beside = inner - 170
  const holder = wrap(fonts.bold, ticket.holderName || "—", 15, beside, 2)
  holder.forEach((line, i) => text(page, line, MARGIN, y - 17 - i * 18, fonts.bold, 15))
  y -= 44 + (holder.length - 1) * 18
  label(t("events.ticket.type"), y)
  const kind = wrap(fonts.bold, ticket.typeName, 13, beside, 2)
  kind.forEach((line, i) => text(page, line, MARGIN, y - 16 - i * 16, fonts.bold, 13))
  y -= 42 + (kind.length - 1) * 16
  label(t("events.ticket.venue"), y)
  const venue = [event.venueName, event.venueAddress].filter(Boolean).join(" · ")
  wrap(fonts.sans, venue || event.city || "—", 10.5, inner - 170, 3).forEach((line, i) =>
    text(page, line, MARGIN, y - 15 - i * 13.5, fonts.sans, 10.5)
  )

  // O QR: só o código.
  const qrSize = 150
  const png = await QRCode.toBuffer(ticket.code, { errorCorrectionLevel: "M", margin: 1, width: 600 })
  const image = await doc.embedPng(png)
  const qrX = W - MARGIN - qrSize
  const qrY = H - 132 - qrSize + 8
  page.drawRectangle({ x: qrX - 6, y: qrY - 6, width: qrSize + 12, height: qrSize + 12, borderColor: LINE, borderWidth: 1, color: WHITE })
  page.drawImage(image, { x: qrX, y: qrY, width: qrSize, height: qrSize })
  const codeWidth = fonts.mono.widthOfTextAtSize(ticket.code, 15)
  text(page, ticket.code, qrX + (qrSize - codeWidth) / 2, qrY - 26, fonts.mono, 15)

  // Levantamento
  y = qrY - 54
  page.drawLine({ start: { x: MARGIN, y }, end: { x: W - MARGIN, y }, thickness: 1, color: LINE })
  y -= 22
  text(page, t("events.pickup.title"), MARGIN, y, fonts.bold, 12)
  y -= 6
  const lines = pickupLines(event, t, localeTag)
  const body = lines.length ? lines : [t("events.pickup.pending")]
  for (const line of body) {
    for (const piece of wrap(fonts.sans, line, 10, inner, 6)) {
      y -= 14
      if (y < 66) break
      text(page, piece, MARGIN, y, fonts.sans, 10)
    }
    y -= 3
  }

  // Rodapé
  page.drawLine({ start: { x: MARGIN, y: 52 }, end: { x: W - MARGIN, y: 52 }, thickness: 1, color: LINE })
  wrap(fonts.sans, t("events.ticket.footer"), 8.5, inner, 2).forEach((line, i) =>
    text(page, line, MARGIN, 38 - i * 11, fonts.sans, 8.5, MUTED)
  )
  if (reference) {
    const width = fonts.mono.widthOfTextAtSize(reference, 8.5)
    text(page, reference, W - MARGIN - width, 16, fonts.mono, 8.5, MUTED)
  }
}

export interface EventTicketFile {
  fileName: string
  bytes: Buffer
  ticketId: string
}

function fileSlug(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "entrada"
  )
}

/**
 * Um PDF por entrada emitida ("PDF da entrada em anexo, um por pessoa").
 * Entradas sem código — as que ainda não foram emitidas — não saem.
 */
export async function buildEventTicketPdfs(input: {
  event: CaseEvent
  t: Translator
  localeTag: string
  reference?: string | null
}): Promise<EventTicketFile[]> {
  const files: EventTicketFile[] = []
  for (const ticket of input.event.tickets) {
    if (!ticket.code) continue
    const doc = await PDFDocument.create()
    doc.registerFontkit(fontkit)
    const fonts: Fonts = {
      sans: await doc.embedFont(SANS_TTF, { subset: false }),
      bold: await doc.embedFont(SANSBOLD_TTF, { subset: false }),
      mono: await doc.embedFont(MONO_TTF, { subset: false }),
    }
    doc.setTitle(`${input.event.name} · ${ticket.code}`)
    await drawTicket(doc, fonts, input.event, ticket, input.t, input.localeTag, input.reference ?? null)
    files.push({
      ticketId: ticket.id,
      fileName: `${fileSlug(input.event.name)}-${fileSlug(ticket.holderName || ticket.typeName)}-${ticket.code}.pdf`,
      bytes: Buffer.from(await doc.save()),
    })
  }
  return files
}

/**
 * AJ-3 · "Descarregar entrada (PDF)" e "Descarregar todas", na página do
 * pedido: um só PDF, com uma página por entrada emitida (a mesma página que
 * segue no email). Com `ticketId`, só essa entrada. `null` quando não há
 * nenhuma entrada emitida a mostrar — antes da emissão não existe PDF.
 */
export async function buildEventTicketsPdf(input: {
  event: CaseEvent
  t: Translator
  localeTag: string
  reference?: string | null
  ticketId?: string | null
}): Promise<{ fileName: string; bytes: Buffer } | null> {
  const wanted = input.event.tickets.filter(
    (ticket) => ticket.code && (!input.ticketId || ticket.id === input.ticketId)
  )
  if (wanted.length === 0) return null
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  const fonts: Fonts = {
    sans: await doc.embedFont(SANS_TTF, { subset: false }),
    bold: await doc.embedFont(SANSBOLD_TTF, { subset: false }),
    mono: await doc.embedFont(MONO_TTF, { subset: false }),
  }
  doc.setTitle(wanted.length === 1 ? `${input.event.name} · ${wanted[0].code}` : input.event.name)
  for (const ticket of wanted) {
    await drawTicket(doc, fonts, input.event, ticket, input.t, input.localeTag, input.reference ?? null)
  }
  const single = wanted.length === 1 ? wanted[0] : null
  return {
    fileName: single
      ? `${fileSlug(input.event.name)}-${fileSlug(single.holderName || single.typeName)}-${single.code}.pdf`
      : `${fileSlug(input.event.name)}-${fileSlug(input.reference || "entradas")}.pdf`,
    bytes: Buffer.from(await doc.save()),
  }
}

/** O QR de uma entrada, para o ecrã (data URL). */
export async function ticketQrDataUrl(code: string): Promise<string> {
  return QRCode.toDataURL(code, { errorCorrectionLevel: "M", margin: 1, width: 360 })
}

// ── EVT-12 · a lista para o organizador conferir à porta ─────────────────────

export interface PickupListRow {
  holderName: string | null
  typeName: string
  code: string
  reference: string | null
  status: string
}

/** A4 ao alto, uma linha por entrada, com um quadrado para o visto. */
export async function buildPickupListPdf(input: {
  eventName: string
  subtitle: string
  headers: { name: string; type: string; code: string; reference: string; status: string }
  rows: PickupListRow[]
  footer: string
}): Promise<Buffer> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  const fonts: Fonts = {
    sans: await doc.embedFont(SANS_TTF, { subset: false }),
    bold: await doc.embedFont(SANSBOLD_TTF, { subset: false }),
    mono: await doc.embedFont(MONO_TTF, { subset: false }),
  }
  doc.setTitle(input.eventName)
  const PW = 595
  const PH = 842
  const M = 36
  const cols = { box: M, name: M + 22, type: M + 232, code: M + 342, ref: M + 442 }
  const fit = (font: PDFFont, value: string, size: number, width: number) => {
    let out = safe(font, value)
    while (out.length > 1 && font.widthOfTextAtSize(out, size) > width) out = out.slice(0, -1)
    return out
  }
  let page = doc.addPage([PW, PH])
  let y = PH - M
  let pageNo = 1
  const head = () => {
    text(page, input.eventName, M, y - 14, fonts.bold, 15)
    text(page, input.subtitle, M, y - 30, fonts.sans, 9.5, MUTED)
    y -= 52
    text(page, input.headers.name.toUpperCase(), cols.name, y, fonts.bold, 7.5, MUTED)
    text(page, input.headers.type.toUpperCase(), cols.type, y, fonts.bold, 7.5, MUTED)
    text(page, input.headers.code.toUpperCase(), cols.code, y, fonts.bold, 7.5, MUTED)
    text(page, input.headers.reference.toUpperCase(), cols.ref, y, fonts.bold, 7.5, MUTED)
    y -= 6
    page.drawLine({ start: { x: M, y }, end: { x: PW - M, y }, thickness: 1, color: LINE })
    y -= 16
  }
  const foot = () => {
    text(page, `${input.footer} · ${pageNo}`, M, 20, fonts.sans, 8, MUTED)
  }
  head()
  for (const row of input.rows) {
    if (y < 48) {
      foot()
      page = doc.addPage([PW, PH])
      pageNo += 1
      y = PH - M
      head()
    }
    page.drawRectangle({ x: cols.box, y: y - 2, width: 11, height: 11, borderColor: MUTED, borderWidth: 0.8, color: WHITE })
    if (row.status === "collected") text(page, "x", cols.box + 2.6, y, fonts.bold, 9)
    text(page, fit(fonts.sans, row.holderName || "—", 10, 204), cols.name, y, fonts.sans, 10)
    text(page, fit(fonts.sans, row.typeName, 10, 104), cols.type, y, fonts.sans, 10)
    text(page, row.code, cols.code, y, fonts.mono, 9.5)
    text(page, fit(fonts.mono, row.reference ?? "", 9, 80), cols.ref, y, fonts.mono, 9, MUTED)
    y -= 6
    page.drawLine({ start: { x: M, y }, end: { x: PW - M, y }, thickness: 0.5, color: LINE })
    y -= 15
  }
  foot()
  return Buffer.from(await doc.save())
}
