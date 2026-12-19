/** Normalized speech energy for the glass core. Silence should stay still. */
export function speechLevel(samples: Float32Array) {
  let total = 0
  for (const sample of samples) total += sample * sample
  return Math.min(1, Math.sqrt(total / Math.max(1, samples.length)) * 3.2)
}

/** A meter per chat runtime. Only the small talking avatar subscribes. */
export function createSpeechMeter() {
  let value = 0
  const listeners = new Set<() => void>()
  function publish(next: number) {
    if (value === next) return
    value = next
    listeners.forEach((listener) => listener())
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    read: () => value,
    watch(audio: HTMLAudioElement) {
      // Attaching a MediaElementSource redirects playback. Only attach to
      // a running context, and connect the output before tapping the signal.
      if (!listeners.size || !window.AudioContext) return
      let context: AudioContext
      try {
        context = new AudioContext()
      } catch {
        return
      }
      let frame = 0
      let stopped = false
      const stop = () => {
        if (stopped) return
        stopped = true
        cancelAnimationFrame(frame)
        void context.close().catch(() => undefined)
        publish(0)
      }
      const attach = () => {
        if (stopped) return
        if (context.state !== "running" || audio.ended || !listeners.size) {
          stop()
          return
        }
        try {
          const analyser = context.createAnalyser()
          analyser.fftSize = 1024
          const samples = new Float32Array(analyser.fftSize)
          const source = context.createMediaElementSource(audio)
          source.connect(context.destination)
          source.connect(analyser)
          const update = () => {
            if (listeners.size) {
              analyser.getFloatTimeDomainData(samples)
              publish(speechLevel(samples))
            }
            frame = requestAnimationFrame(update)
          }
          update()
        } catch {
          stop()
        }
      }
      if (context.state === "running") attach()
      else void context.resume().then(attach, stop)
      return stop
    },
  }
}
