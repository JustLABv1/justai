"use client"

import { ChevronLeft, ChevronRight, ImageIcon, Maximize2 } from "lucide-react"
import Image from "next/image"
import { useEffect, useState } from "react"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Dialog } from "@/components/panelui/dialog"
import { Spinner } from "@/components/panelui/spinner"
import { api } from "@/lib/api"

type Evidence = {
  sessionId: string
  runId: string
  frameIndex: number
  offsetMs: number
  caption: string
}

/**
 * The picture a speaker's name was read from, so a person can judge the name.
 * It is fetched from the recording when shown; `lazy` waits for a click.
 */
export function CaptionEvidence({
  sessionId,
  speakerId,
  name,
  lazy = false,
}: {
  sessionId: string
  speakerId: string
  name: string
  lazy?: boolean
}) {
  const { t } = useTranslations()
  const [shown, setShown] = useState(!lazy)
  const [large, setLarge] = useState(false)
  const [index, setIndex] = useState(0)
  const [images, setImages] = useState<Evidence[]>()
  const [picture, setPicture] = useState<{ of: Evidence; url?: string }>()
  const image = images?.[index]

  useEffect(() => {
    if (!shown) return
    const abort = new AbortController()
    api
      .get<{ images: Evidence[] }>(
        `/api/v1/transcription/sessions/${sessionId}/speakers/${speakerId}/caption-evidence?name=${encodeURIComponent(name)}`,
        { signal: abort.signal }
      )
      .then((value) => {
        if (abort.signal.aborted) return
        setIndex(0)
        setImages(value.images)
      })
      .catch(() => {
        if (!abort.signal.aborted) setImages([])
      })
    return () => abort.abort()
  }, [shown, sessionId, speakerId, name])

  useEffect(() => {
    if (!image) return
    const abort = new AbortController()
    let url = ""
    api
      .getBlob(
        `/api/v1/transcription/sessions/${image.sessionId}/speaker-captions/${image.runId}/frames/${image.frameIndex}?view=full`,
        { signal: abort.signal }
      )
      .then((blob) => {
        if (abort.signal.aborted) return
        url = URL.createObjectURL(blob)
        setPicture({ of: image, url })
      })
      .catch(() => {
        if (!abort.signal.aborted) setPicture({ of: image })
      })
    return () => {
      abort.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [image])

  if (!shown)
    return (
      <Button
        className="h-7 self-start px-2 text-xs"
        onClick={() => setShown(true)}
        size="sm"
        variant="secondary"
      >
        <ImageIcon data-icon="inline-start" />
        {t("View picture")}
      </Button>
    )

  const current = picture?.of === image ? picture : undefined
  const missing = images?.length === 0 || (current && !current.url)
  if (missing && !large)
    return (
      <p className="text-[11px] text-muted-foreground">
        {t("The picture is no longer available.")}
      </p>
    )
  const caption = image?.caption || name
  const alt = t("Picture with the name caption: {value0}", { value0: caption })

  return (
    <>
      <button
        aria-label={t("Enlarge picture")}
        className="group relative block aspect-video w-full overflow-hidden rounded-md bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
        disabled={!current?.url}
        onClick={() => setLarge(true)}
        type="button"
      >
        {current?.url ? (
          <>
            <Image
              alt={alt}
              className="size-full object-cover"
              height={270}
              src={current.url}
              unoptimized
              width={480}
            />
            <span className="absolute top-1.5 right-1.5 rounded-md bg-black/60 p-1 text-white">
              <Maximize2 className="size-3" />
            </span>
          </>
        ) : (
          <span className="grid size-full place-items-center">
            <Spinner />
          </span>
        )}
      </button>
      <Dialog open={large} onOpenChange={setLarge}>
        <Dialog.Content className="sm:max-w-3xl">
          <Dialog.Header
            description={
              images && images.length > 1
                ? `${caption} · ${index + 1} / ${images.length}`
                : caption
            }
            title={t("Name in the picture")}
          />
          <Dialog.Body>
            {current?.url ? (
              <Image
                alt={alt}
                className="max-h-[65dvh] w-full rounded-xl object-contain"
                height={540}
                src={current.url}
                unoptimized
                width={960}
              />
            ) : (
              <div className="grid aspect-video place-items-center text-sm text-muted-foreground">
                {missing ? (
                  t("The picture is no longer available.")
                ) : (
                  <Spinner />
                )}
              </div>
            )}
          </Dialog.Body>
          {images && images.length > 1 ? (
            <Dialog.Footer>
              <Button
                disabled={index === 0}
                onClick={() => setIndex(index - 1)}
                variant="secondary"
              >
                <ChevronLeft data-icon="inline-start" />
                {t("Previous picture")}
              </Button>
              <Button
                disabled={index === images.length - 1}
                onClick={() => setIndex(index + 1)}
                variant="secondary"
              >
                {t("Next picture")}
                <ChevronRight data-icon="inline-end" />
              </Button>
            </Dialog.Footer>
          ) : null}
        </Dialog.Content>
      </Dialog>
    </>
  )
}
