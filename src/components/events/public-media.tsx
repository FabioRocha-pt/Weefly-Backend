"use client"

/**
 * WeeFly · Eventos · o cartaz e a galeria da página pública (0050).
 *
 * Duas peças com janela própria (`<dialog>`, que já traz o Esc, o foco preso e
 * o fundo escurecido): o botão "Ver cartaz" e a grelha da galeria, que abre
 * cada fotografia com o título, a legenda e as setas.
 *
 * Os textos chegam já traduzidos do servidor.
 */

import { useRef, useState } from "react"

import type { EventPhoto } from "@/lib/events-shared"

const modal =
  "m-auto w-[min(850px,calc(100%-24px))] max-h-[92dvh] overflow-auto rounded-[17px] border border-[#dce3eb] bg-white p-0 text-[#141924] backdrop:bg-[#121019bc]"
const modalHead = "sticky top-0 z-[1] flex items-center justify-between gap-2 border-b border-[#dce3eb] bg-white px-4 py-3"
const modalTitle = "m-0 text-[21px] font-extrabold leading-tight tracking-[-0.03em]"
const plainButton =
  "inline-flex min-h-[40px] items-center justify-center rounded-[11px] border border-[#dce3eb] bg-white px-3 text-sm font-extrabold text-[#141924] hover:brightness-95 disabled:opacity-40"

export function EventPosterButton({
  poster,
  className,
  labels,
}: {
  poster: string
  className: string
  labels: { open: string; title: string; alt: string; close: string }
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button type="button" className={className} onClick={() => dialog.current?.showModal()}>
        {labels.open}
      </button>
      <dialog ref={dialog} className={modal} aria-labelledby="evt-poster-title">
        <header className={modalHead}>
          <h2 id="evt-poster-title" className={modalTitle}>
            {labels.title}
          </h2>
          <button type="button" className={plainButton} onClick={() => dialog.current?.close()}>
            {labels.close}
          </button>
        </header>
        <div className="bg-[#f2edf2] p-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={poster} alt={labels.alt} className="mx-auto block max-h-[76dvh] max-w-full object-contain" loading="lazy" />
        </div>
      </dialog>
    </>
  )
}

export function EventGallery({
  photos,
  labels,
}: {
  photos: EventPhoto[]
  /** `photoN` e `open` levam `{n}` e `{title}`. */
  labels: { title: string; close: string; prev: string; next: string; photoN: string; open: string }
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(0)
  const total = photos.length
  const nameOf = (i: number) => photos[i]?.title || labels.photoN.replace("{n}", String(i + 1))
  const show = (next: number) => setIndex((next + total) % total)
  const photo = photos[index]

  return (
    <>
      <ul className="m-0 grid list-none grid-cols-3 gap-1.5 p-0 sm:gap-[9px]">
        {photos.map((item, i) => (
          <li key={item.id} className="min-w-0">
            <button
              type="button"
              aria-label={labels.open.replace("{title}", nameOf(i))}
              className="group block w-full min-w-0 overflow-hidden rounded-[11px] border border-[#dce3eb] bg-white p-0 text-left"
              onClick={() => {
                setIndex(i)
                dialog.current?.showModal()
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.thumbUrl}
                alt=""
                loading="lazy"
                decoding="async"
                className="block aspect-[4/3] w-full bg-[#eee6ee] object-cover group-hover:brightness-90"
              />
              <span className="block px-1.5 py-1.5 text-[11px] font-extrabold text-[#141924] sm:px-[9px] sm:text-xs" style={{ overflowWrap: "anywhere" }}>
                {nameOf(i)}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        className={modal}
        aria-labelledby="evt-photo-title"
        onKeyDown={(event) => {
          if (total < 2) return
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault()
            show(index + (event.key === "ArrowLeft" ? -1 : 1))
          }
        }}
      >
        <header className={modalHead}>
          <h2 id="evt-photo-title" className={modalTitle}>
            {labels.title}
          </h2>
          <button type="button" className={plainButton} onClick={() => dialog.current?.close()}>
            {labels.close}
          </button>
        </header>
        {photo && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt={nameOf(index)} className="block max-h-[63dvh] w-full bg-[#1a1421] object-contain" />
            <div className="px-4 py-3" style={{ overflowWrap: "anywhere" }}>
              <h3 className="m-0 text-[17px] font-extrabold leading-snug">{nameOf(index)}</h3>
              {photo.caption && <p className="m-0 mt-1 whitespace-pre-line text-[15px] text-[#526177]">{photo.caption}</p>}
            </div>
          </>
        )}
        {total > 1 && (
          <div className="flex items-center justify-between gap-2 border-t border-[#dce3eb] px-4 py-2.5">
            <button type="button" className={plainButton} onClick={() => show(index - 1)}>
              {labels.prev}
            </button>
            <span role="status" className="text-sm font-semibold text-[#526177]">
              {index + 1} / {total}
            </span>
            <button type="button" className={plainButton} onClick={() => show(index + 1)}>
              {labels.next}
            </button>
          </div>
        )}
      </dialog>
    </>
  )
}
