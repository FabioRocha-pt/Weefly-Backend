"use server"

/**
 * WeeFly · P-06 (CTY-07) · carregar e substituir o tutorial em PDF.
 *
 * Só o Admin WeeFly (master). O ficheiro tem de ser mesmo um PDF (o tipo e a
 * assinatura `%PDF-`) e caber no corpo de uma server action (8 MB; ver
 * `next.config.js`).
 */

import { revalidatePath } from "next/cache"

import { createAdminClient } from "@/utils/supabase/admin"
import { boIdentity } from "@/lib/bo-access"
import { isBoLocale } from "@/i18n/bo"
import { getBoI18n } from "@/i18n/bo-server"
import { TUTORIAL_FILE, TUTORIAL_FOLDER } from "@/lib/tutorial"

export type TutorialResult = { ok: true; notice: string } | { ok: false; error: string }

const MAX_BYTES = 8 * 1024 * 1024

async function master() {
  const identity = await boIdentity()
  if (!identity?.profile || identity.profile.manageUsers !== "all" || !identity.profile.crossPartner) return null
  return identity
}

async function removeLocale(admin: NonNullable<ReturnType<typeof createAdminClient>>, locale: string, keep?: string) {
  const bucket = admin.storage.from("brand")
  const { data } = await bucket.list(TUTORIAL_FOLDER, { limit: 100 })
  const old = (data ?? [])
    .filter((f) => TUTORIAL_FILE.exec(f.name)?.[1] === locale && f.name !== keep)
    .map((f) => `${TUTORIAL_FOLDER}/${f.name}`)
  if (old.length) await bucket.remove(old)
}

export async function uploadTutorial(formData: FormData): Promise<TutorialResult> {
  const { t } = await getBoI18n()
  const actor = await master()
  if (!actor) return { ok: false, error: t("bo.tutorialPdf.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.tutorialPdf.errors.unavailable") }

  const locale = String(formData.get("locale") ?? "")
  if (!isBoLocale(locale)) return { ok: false, error: t("bo.tutorialPdf.errors.locale") }

  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: t("bo.tutorialPdf.errors.fileMissing") }
  if (file.size > MAX_BYTES) return { ok: false, error: t("bo.tutorialPdf.errors.fileSize") }
  const body = Buffer.from(await file.arrayBuffer())
  if (file.type !== "application/pdf" || body.subarray(0, 5).toString("latin1") !== "%PDF-") {
    return { ok: false, error: t("bo.tutorialPdf.errors.fileType") }
  }

  const name = `${locale}-${Date.now()}.pdf`
  const { error } = await admin.storage.from("brand").upload(`${TUTORIAL_FOLDER}/${name}`, body, {
    contentType: "application/pdf",
    cacheControl: "3600",
    upsert: false,
  })
  if (error) {
    console.error("[tutorial] upload falhou:", locale, error.message)
    return { ok: false, error: t("bo.tutorialPdf.errors.uploadFailed") }
  }
  /* O anterior da mesma língua sai só depois de o novo estar lá. */
  await removeLocale(admin, locale, name)
  console.info("[tutorial] carregado:", locale, name, "por", actor.email)

  revalidatePath("/", "layout")
  return { ok: true, notice: t("bo.tutorialPdf.notice.uploaded") }
}

export async function removeTutorial(locale: string): Promise<TutorialResult> {
  const { t } = await getBoI18n()
  const actor = await master()
  if (!actor) return { ok: false, error: t("bo.tutorialPdf.errors.notAllowed") }
  const admin = createAdminClient()
  if (!admin) return { ok: false, error: t("bo.tutorialPdf.errors.unavailable") }
  if (!isBoLocale(locale)) return { ok: false, error: t("bo.tutorialPdf.errors.locale") }

  await removeLocale(admin, locale)
  console.info("[tutorial] retirado:", locale, "por", actor.email)
  revalidatePath("/", "layout")
  return { ok: true, notice: t("bo.tutorialPdf.notice.removed") }
}
