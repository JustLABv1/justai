"use client"

import { useEffect, useRef, useState } from "react"
import { MediaPlayerBar } from "./media-player-bar"
import { Button } from "./panelui/button"
import { Spinner } from "./panelui/spinner"
import { RotateCw } from "lucide-react"
import { api } from "@/lib/api"
import { waveformLevels } from "@/lib/voice-waveform"
import { useTranslations } from "./locale-provider"
import { toast } from "./ui/toast"

export function VoiceWaveform({
  id,
  scope,
  label,
  file,
}: {
  id: string
  scope: string
  label: string
  file?: File
}) {
  const { locale } = useTranslations()
  const de = locale.startsWith("de")
  const audio = useRef<HTMLAudioElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [clip, setClip] = useState<{
    url: string
    levels: number[]
    duration: number
  }>()
  const [failed, setFailed] = useState(false)
  const [retry, refresh] = useState(0)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const node = audio.current!
    const abort = new AbortController()
    let url = ""
    async function load() {
      try {
        const blob =
          file ??
          (await api.getBlob(
            "/api/v1/speaker-library/" + id + "/audio?scope=" + scope,
            { signal: abort.signal }
          ))
        const buffer = await new OfflineAudioContext(
          1,
          1,
          16000
        ).decodeAudioData(await blob.arrayBuffer())
        if (abort.signal.aborted) return
        url = URL.createObjectURL(blob)
        setClip({
          url,
          levels: waveformLevels(buffer.getChannelData(0)),
          duration: buffer.duration,
        })
      } catch {
        if (!abort.signal.aborted) setFailed(true)
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect()
          void load()
        }
      },
      { rootMargin: "160px" }
    )
    observer.observe(track.current!)
    return () => {
      observer.disconnect()
      abort.abort()
      node.pause()
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, scope, retry, file])
  return (
    <div ref={track} className="flex h-12 w-full min-w-0 items-center">
      <audio
        ref={audio}
        data-voice-preview=""
        src={clip?.url}
        onPlay={(e) => {
          document
            .querySelectorAll<HTMLAudioElement>("audio[data-voice-preview]")
            .forEach((node) => {
              if (node !== e.currentTarget) node.pause()
            })
          setPlaying(true)
        }}
        onPause={() => setPlaying(false)}
        onEnded={(e) => {
          e.currentTarget.currentTime = 0
        }}
      />
      {failed ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setFailed(false)
            refresh((n) => n + 1)
          }}
        >
          <RotateCw />
          {de ? "Erneut versuchen" : "Retry"}
        </Button>
      ) : clip ? (
        <MediaPlayerBar
          className="w-full"
          mediaRef={audio}
          playing={playing}
          durationMs={clip.duration * 1000}
          segments={[]}
          onSeek={(ms) => {
            if (audio.current) audio.current.currentTime = ms / 1000
          }}
          sample={{
            levels: clip.levels,
            label,
            onError: () =>
              toast.add({
                title: de ? "Wiedergabe fehlgeschlagen" : "Playback failed",
                type: "destructive",
              }),
          }}
        />
      ) : (
        <Spinner />
      )}
    </div>
  )
}
